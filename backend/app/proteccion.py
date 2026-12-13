"""Protección contra abuso: ráfagas de solicitudes y gente que juega con el bot.

1. Ráfagas (permitir): cuántas solicitudes manda un cliente en pocos segundos. NO hay un total
   por hora ni por día: conversar una hora seguida nunca bloquea a nadie.
2. Pausa (conversar): si alguien manda varios mensajes seguidos sin sentido, repetidos o que no
   tienen que ver con los reglamentos, Tomo deja de responderle 20 segundos. Una respuesta con
   citas pone la cuenta en cero.

Los contadores viven en la tabla de sesiones de DynamoDB (la Lambda no comparte memoria entre
instancias) y expiran solos. Si DynamoDB falla se deja pasar: protege, pero nunca tumba el bot.
Queda además el límite global por segundo de API Gateway.
"""

import hashlib
import hmac
import math
import os
import re
import time

from rag import es_seguimiento

# ------------------------------------------------------------------ ráfagas

VENTANA = 5  # segundos
# Solicitudes por cliente en cada ventana. En la web el cliente es la IP, y en el campus muchos
# estudiantes salen por la misma: por eso es más alto de lo que una persona llega a usar.
LIMITES = {
    "/preguntar": 10,
    "/voz": 15,  # al empezar una llamada se piden 7 frases seguidas
    "/feedback": 10,
    "/sugerir": 3,
    "whatsapp": 5,  # por número: alcanza para quien escribe una idea en varios mensajes
}

MUY_RAPIDO = "Estás enviando mensajes muy rápido. Espera unos segundos e intenta de nuevo."


def clave_de(*partes):
    """Identificador del cliente sin guardar su IP ni su número."""
    secreto = os.environ.get("TWILIO_AUTH_TOKEN") or os.environ.get("KB_ID") or "tomo"
    return hmac.new(secreto.encode(), "|".join(partes).encode("utf-8"), hashlib.sha256).hexdigest()


def permitir(obtener_ddb, grupo, cliente_id, log):
    """Cuenta la solicitud. Devuelve cuántas van por encima del límite (0 = puede pasar)."""
    tabla = os.environ.get("TABLA_SESIONES")
    if not tabla or not cliente_id:
        return 0
    ahora = int(time.time())
    try:
        r = obtener_ddb().update_item(  # ADD es atómico: cuenta bien aunque lleguen a la vez
            TableName=tabla,
            Key={"id": {"S": f"limite#{clave_de(grupo, cliente_id)}#{ahora // VENTANA}"}},
            UpdateExpression="ADD n :uno SET expira = :expira",
            ExpressionAttributeValues={":uno": {"N": "1"}, ":expira": {"N": str(ahora + 60)}},
            ReturnValues="UPDATED_NEW",
        )
        exceso = max(0, int(r["Attributes"]["n"]["N"]) - LIMITES[grupo])
    except Exception as error:
        log("error_limite", detalle=str(error)[:200])
        return 0
    if exceso == 1:  # una línea por ráfaga, no una por solicitud
        log("limite_superado", grupo=grupo)
    return exceso


# -------------------------------------------------------------------- pausa

SEGUNDOS_DE_PAUSA = 20
OLVIDO = 120  # segundos sin mensajes raros para empezar la cuenta de cero
# Con 12 puntos hay pausa: al 3.er mensaje sin sentido o repetido, o al 4.º que no está en los
# reglamentos (más paciencia: puede ser una duda real mal formulada).
PUNTOS = {"sin_sentido": 4, "repetido": 4, "sin_informacion": 3}
LIMITE_DE_PUNTOS = 12

NO_ENTENDI = "No entendí ese mensaje. Pregúntame algo sobre Grado, Disciplina, Becas o Admisión."
AVISO_PAUSA = (
    "Van varios mensajes seguidos que no puedo responder con los reglamentos. Haré una pausa de "
    "{s} segundos. Después, pregúntame sobre Grado, Disciplina, Becas o Admisión."
)
EN_PAUSA = "Sigo en pausa. Vuelve a escribirme en {s} segundos."

_TECLADO = re.compile(r"asdf|sdfg|dfgh|fghj|ghjk|hjkl|jklñ|qwer|wert|rtyu|uiop|zxcv|xcvb|cvbn|vbnm|fdsa|lkjh|rewq")
_RISA = re.compile(r"^a?[jh]+([aeiou])(?:[jh]+\1)+[jh]*$|^[jh]{3,}$|^lo+l$|^x+d+$")
_REPETIDO = re.compile(r"^(.)\1{3,}$|^(.{2})\2{2,}$|^(.{3})\3+$")
_CONSONANTES = re.compile(r"[bcdfghjklmnñpqrstvwxyz]{5,}")


def _palabra_sin_sentido(p):
    if p.isdigit():  # "2020", "35": puede ser un año o un artículo
        return False
    return bool(_TECLADO.search(p) or _RISA.match(p) or _REPETIDO.match(p) or _CONSONANTES.search(p))


def es_sin_sentido(texto):
    """"asdfgh", "jajaja", "????", "🤪🤪". Solo si TODO el mensaje es así: ante la duda, se busca."""
    palabras = re.findall(r"\w+", (texto or "").lower())
    return not palabras or all(_palabra_sin_sentido(p) for p in palabras)


def _huella(texto):
    return clave_de(" ".join(re.findall(r"\w+", texto.lower())) or texto.strip())[:16]


def _respuesta_fija(texto, session_id, tema, **extra):
    return {
        "respuesta": texto, "sinInformacion": False, "segmentos": [{"texto": texto, "fuentes": []}],
        "citas": [], "sessionId": session_id, "tema": tema, **extra,
    }


def conversar(texto, cliente_id, obtener_ddb, responder, log, session_id=None, tema=None):
    """Responde con responder(), salvo que el mensaje no tenga sentido o el cliente esté en pausa.

    La respuesta trae "pausa" (segundos que faltan) cuando Tomo deja de responder, y "enPausa"
    si el mensaje llegó durante una pausa ya avisada.
    """
    tabla = os.environ.get("TABLA_SESIONES")
    sin_sentido = es_sin_sentido(texto)
    no_entendi = _respuesta_fija(NO_ENTENDI, session_id, tema)
    if not tabla or not cliente_id:
        return no_entendi if sin_sentido else responder()

    id_ = f"juego#{clave_de(cliente_id)}"
    ahora = time.time()
    try:
        item = obtener_ddb().get_item(TableName=tabla, Key={"id": {"S": id_}}).get("Item") or {}
    except Exception as error:
        log("error_pausa", detalle=str(error)[:200])
        item = {}
    # DynamoDB tarda en borrar lo vencido: la fecha se revisa aquí.
    if float((item.get("expira") or {}).get("N", "0")) < ahora:
        item = {}

    falta = math.ceil(float((item.get("pausaHasta") or {}).get("N", "0")) - ahora)
    if falta > 0:
        return _respuesta_fija(EN_PAUSA.format(s=falta), session_id, tema, pausa=falta, enPausa=True)

    puntos = int((item.get("puntos") or {}).get("N", "0"))
    huella = _huella(texto)

    def guardar(total, pausa_hasta=0.0):
        nuevo = {
            "id": {"S": id_}, "puntos": {"N": str(total)}, "ultimo": {"S": huella},
            "pausaHasta": {"N": f"{pausa_hasta:.2f}"}, "expira": {"N": str(int(time.time()) + OLVIDO)},
        }
        try:
            obtener_ddb().put_item(TableName=tabla, Item=nuevo)
        except Exception as error:
            log("error_pausa", detalle=str(error)[:200])

    def pausar(motivo):
        log("pausa", motivo=motivo)
        guardar(0, time.time() + SEGUNDOS_DE_PAUSA)
        return _respuesta_fija(AVISO_PAUSA.format(s=SEGUNDOS_DE_PAUSA), session_id, tema, pausa=SEGUNDOS_DE_PAUSA)

    motivo = None
    if sin_sentido:
        motivo = "sin_sentido"
    elif (item.get("ultimo") or {}).get("S") == huella and not es_seguimiento(texto):
        motivo = "repetido"  # "sí" o "más info" varias veces es seguir la conversación
    if motivo:
        puntos += PUNTOS[motivo]
        if puntos >= LIMITE_DE_PUNTOS:
            return pausar(motivo)  # antes de consultar: no gasta Bedrock
    if sin_sentido:
        guardar(puntos)
        return no_entendi

    cuerpo = responder()  # si falla, no se cuenta nada: reintentar no es jugar
    if not motivo:
        if cuerpo.get("sinInformacion"):
            puntos += PUNTOS["sin_informacion"]
            if puntos >= LIMITE_DE_PUNTOS:
                return pausar("sin_informacion")
        elif cuerpo.get("citas"):
            puntos = 0
    guardar(puntos)
    return cuerpo
