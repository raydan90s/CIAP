"""Tomo por WhatsApp, SMS y llamada telefónica, a través de un número de Twilio.

Mismo cerebro que la web (lambda_function.consultar): solo cambia cómo entra la pregunta y
cómo sale la respuesta.

  POST /twilio/whatsapp  mensajes de WhatsApp y SMS (Twilio manda "From" = "whatsapp:+1..." o "+1...")
                         -> TwiML <Message> con la respuesta, la cita y el enlace al PDF en la página
  POST /twilio/voz       llamada al número: <Gather input="speech"> escucha, Polly.Lupe responde

Seguridad: cada petición trae X-Twilio-Signature (HMAC-SHA1 con el Auth Token de la cuenta).
Sin token configurado o con firma inválida, no se responde nada.
Privacidad: el número de teléfono nunca se guarda; la memoria de cada chat (sesión de Bedrock y
el tema de la última respuesta, para "más info") usa un HMAC del número y expira en 12 h.
"""

import base64
import hashlib
import hmac
import os
import json
import re
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import parse_qsl, quote, urlencode
from xml.sax.saxutils import escape, quoteattr

import proteccion
from rag import NO_ENCONTRE, OFRECER_MAS, PISTA_NO_ENCONTRE, texto_para_voz

MAX_MENSAJE = 1500  # Twilio corta en 1600 caracteres
MAX_TEMA_URL = 200  # el tema de la llamada viaja en la URL del <Gather>
# "Escribiendo…" en WhatsApp (beta pública de Twilio): marca el mensaje como leído y muestra los
# puntitos hasta que llega la respuesta o pasan 25 s.
URL_ESCRIBIENDO = "https://messaging.twilio.com/v3/Indicators/Typing.json"
ESPERA_ESCRIBIENDO = 3  # segundos máximos para la llamada a Twilio
HORAS_DE_MEMORIA = 12
VOZ_TELEFONO = "Polly.Lupe-Neural"
IDIOMA = "es-US"
PISTAS = "reglamento, beca, matrícula, tercera matrícula, nivelación, admisión, disciplina, falta, sanción, prácticas, materia integradora, titulación, ESPOL"

REINICIAR = re.compile(r"^\s*(nuevo|nueva|reiniciar|empezar de nuevo|borrar)\s*[.!]?\s*$", re.I)
# Solo si TODO lo dicho es una despedida: "no puedo pagar la matrícula" es una pregunta.
DESPEDIDA = re.compile(
    r"^\s*(no|nada|nada más|no,? gracias|eso es todo|ya no|ya está|chao|chau|adi[oó]s|hasta luego|gracias)"
    r"(,? (gracias|eso es todo|chao|adi[oó]s))?[\s.!¡]*$",
    re.I,
)

# El modelo a veces alarga la frase: "Si quieres, te cuento más sobre las opciones".
OFRECIO_MAS = re.compile(r"te cuento m[aá]s", re.I)
# "No" a "Si quieres, te cuento más.": sigue la llamada en vez de colgar.
NO_QUIERO_MAS = re.compile(r"^\s*(no|no,? gracias|as[ií] est[aá] bien|est[aá] bien)[\s.!]*$", re.I)

BIENVENIDA_TELEFONO = "¡Hola! Soy Tomo, ¡qué gusto saludarte! ¿En qué te puedo ayudar hoy con los reglamentos de Espol?"
OTRA_PREGUNTA = "¿Tienes otra pregunta?"
NO_TE_ESCUCHE = "Perdona, no te alcancé a escuchar. ¿Me lo repites? Puedes preguntarme sobre becas, admisión, disciplina o grado."
ADIOS_TELEFONO = "Gracias por llamar. ¡Éxitos en el semestre!"
SOLO_TEXTO = "Por ahora solo leo mensajes de texto. Escríbeme tu pregunta sobre los reglamentos de ESPOL."
REINICIADO = "Listo, empecemos de nuevo. ¿Qué quieres saber de los reglamentos?"
FALLO = "Perdón, no pude consultar los reglamentos en este momento. Intenta de nuevo en un minuto."


# ------------------------------------------------------------------ utilidades

def leer_formulario(event):
    cuerpo = event.get("body") or ""
    if event.get("isBase64Encoded"):
        cuerpo = base64.b64decode(cuerpo).decode("utf-8")
    return dict(parse_qsl(cuerpo, keep_blank_values=True))


def url_de(event):
    """La URL exacta que Twilio firmó: https://host/ruta?consulta."""
    cabeceras = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    url = f"https://{cabeceras.get('host', '')}{event.get('rawPath', '')}"
    if event.get("rawQueryString"):
        url += f"?{event['rawQueryString']}"
    return url


def firma_valida(event, parametros, token):
    cabeceras = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    recibida = cabeceras.get("x-twilio-signature", "")
    datos = url_de(event) + "".join(f"{k}{parametros[k]}" for k in sorted(parametros))
    esperada = base64.b64encode(hmac.new(token.encode(), datos.encode("utf-8"), hashlib.sha1).digest()).decode()
    return bool(recibida) and hmac.compare_digest(recibida, esperada)


def twiml(xml_interno):
    return {
        "statusCode": 200,
        "headers": {"Content-Type": "text/xml; charset=utf-8"},
        "body": f'<?xml version="1.0" encoding="UTF-8"?><Response>{xml_interno}</Response>',
    }


def rechazo(codigo):
    return {"statusCode": codigo, "headers": {"Content-Type": "text/plain"}, "body": ""}


def clave_privada(numero, token):
    """Identificador estable del chat sin guardar el número."""
    return hmac.new(token.encode(), numero.encode(), hashlib.sha256).hexdigest()


def url_publica(cita):
    base = os.environ.get("URL_PUBLICA", "https://chat-reglamentos-grupo10-git.amplify.app").rstrip("/")
    url = f"{base}/reglamentos/{quote(cita.get('archivo') or '')}"
    return f"{url}#page={cita['pagina']}" if cita.get("pagina") else url


def etiqueta_cita(cita):
    titulo = re.sub(r"\s+de la ESPOL$", "", cita.get("titulo") or cita.get("documento") or "", flags=re.I)
    partes = [titulo]
    if cita.get("articulo"):
        partes.append(f"Art. {cita['articulo']}" if re.match(r"^\d", str(cita["articulo"])) else str(cita["articulo"]))
    if cita.get("pagina"):
        partes.append(f"pág. {cita['pagina']}")
    return " · ".join(p for p in partes if p)


def mensaje_con_citas(cuerpo, whatsapp=True, max_citas=2):
    """Respuesta + citas + enlace al PDF en la página, en el formato de un chat."""
    texto = cuerpo["respuesta"].strip()
    if cuerpo.get("sinInformacion"):
        texto = f"{texto} {PISTA_NO_ENCONTRE}"
    citas = [] if cuerpo.get("sinInformacion") else (cuerpo.get("citas") or [])[:max_citas]
    lineas = []
    for c in citas:
        if whatsapp:
            lineas.append(f"📄 *{etiqueta_cita(c)}*\n{url_publica(c)}")
        else:
            lineas.append(f"{etiqueta_cita(c)}: {url_publica(c)}")
    pie = "\n\n".join(lineas)
    espacio = MAX_MENSAJE - len(pie) - 2
    if len(texto) > espacio:
        texto = texto[: espacio - 1].rsplit(" ", 1)[0] + "…"
    return f"{texto}\n\n{pie}" if pie else texto


# ------------------------------------------------------------- memoria del chat

def leer_sesion(ddb, tabla, clave):
    """(sessionId de Bedrock, tema de la última respuesta) del chat, o (None, None)."""
    if not tabla:
        return None, None
    item = ddb.get_item(TableName=tabla, Key={"id": {"S": clave}}).get("Item") or {}
    if int((item.get("expira") or {}).get("N", "0")) < time.time():
        return None, None
    return (item.get("sessionId") or {}).get("S"), (item.get("tema") or {}).get("S")


def guardar_sesion(ddb, tabla, clave, session_id, tema=None):
    """Guarda lo que haya; sin sesión (p. ej. tras un "no encontré") se borra la anterior."""
    if not tabla:
        return
    if not session_id and not tema:
        borrar_sesion(ddb, tabla, clave)
        return
    item = {"id": {"S": clave}, "expira": {"N": str(int(time.time()) + HORAS_DE_MEMORIA * 3600)}}
    if session_id:
        item["sessionId"] = {"S": session_id}
    if tema:
        item["tema"] = {"S": tema}
    ddb.put_item(TableName=tabla, Item=item)


def borrar_sesion(ddb, tabla, clave):
    if tabla:
        ddb.delete_item(TableName=tabla, Key={"id": {"S": clave}})


# ------------------------------------------------------------------ WhatsApp/SMS

def mostrar_escribiendo(cuenta, token, mensaje_sid, log, abrir=urllib.request.urlopen):
    """Pide a Twilio los puntitos de "escribiendo…". Si falla, solo se registra."""
    credenciales = base64.b64encode(f"{cuenta}:{token}".encode()).decode()
    peticion = urllib.request.Request(
        URL_ESCRIBIENDO,
        # "whatsapp" en minúsculas devolvió 400; el ejemplo de la documentación usa "WHATSAPP".
        data=json.dumps({"messageId": mensaje_sid, "channel": "WHATSAPP"}).encode(),
        headers={"Authorization": f"Basic {credenciales}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with abrir(peticion, timeout=ESPERA_ESCRIBIENDO) as respuesta:
            respuesta.read()
    except urllib.error.HTTPError as error:
        # El cuerpo trae el motivo (código y mensaje de Twilio), no solo "400 Bad Request".
        try:
            motivo = error.read().decode("utf-8", "replace")[:300]
        except Exception:
            motivo = ""
        log("error_escribiendo", detalle=str(error)[:120], respuesta=motivo)
    except Exception as error:
        log("error_escribiendo", detalle=str(error)[:200])


def _escribiendo_en_segundo_plano(parametros, token, log):
    cuenta, sid = parametros.get("AccountSid"), parametros.get("MessageSid")
    if not (cuenta and sid):
        return None
    hilo = threading.Thread(target=mostrar_escribiendo, args=(cuenta, token, sid, log), daemon=True)
    hilo.start()
    return hilo


def whatsapp(event, consultar, cliente, ErrorConsulta, log):
    token = os.environ.get("TWILIO_AUTH_TOKEN")
    if not token:
        return rechazo(503)
    parametros = leer_formulario(event)
    if not firma_valida(event, parametros, token):
        log("twilio_firma_invalida", ruta=event.get("rawPath"))
        return rechazo(403)

    origen = parametros.get("From", "")
    es_whatsapp = origen.startswith("whatsapp:")
    canal = "whatsapp" if es_whatsapp else "sms"
    texto = (parametros.get("Body") or "").strip()[:1000]
    tabla = os.environ.get("TABLA_SESIONES")
    ddb = cliente("dynamodb")
    clave = clave_privada(origen, token)

    # Ráfaga: se avisa una vez y el resto no recibe respuesta (contestar cada uno sería peor).
    exceso = proteccion.permitir(lambda: ddb, "whatsapp", origen, log)
    if exceso:
        return twiml(f"<Message>{escape(proteccion.MUY_RAPIDO)}</Message>" if exceso == 1 else "")

    if not texto:
        return twiml(f"<Message>{escape(SOLO_TEXTO)}</Message>")
    if REINICIAR.match(texto):
        borrar_sesion(ddb, tabla, clave)
        return twiml(f"<Message>{escape(REINICIADO)}</Message>")

    def consultar_avisando(*args, **kwargs):
        # Mientras Bedrock busca, el usuario ve "escribiendo…" (solo WhatsApp; SMS no tiene).
        # Va aquí y no antes: durante una pausa no hay nada que escribir.
        hilo = _escribiendo_en_segundo_plano(parametros, token, log) if es_whatsapp else None
        try:
            return consultar(*args, **kwargs)
        finally:
            # La Lambda se congela al responder: el aviso tiene que salir ANTES que la respuesta,
            # o los puntitos aparecerían después de ella.
            if hilo:
                hilo.join(ESPERA_ESCRIBIENDO)

    return _responder(texto, origen, canal, es_whatsapp, ddb, tabla, clave, consultar_avisando, ErrorConsulta, log)


def _responder(texto, origen, canal, es_whatsapp, ddb, tabla, clave, consultar, ErrorConsulta, log):
    try:
        session_id, tema = leer_sesion(ddb, tabla, clave)
    except Exception as error:  # la memoria es opcional: sin ella igual se responde
        log("error_sesion", detalle=str(error))
        session_id, tema = None, None
    try:
        cuerpo = proteccion.conversar(
            texto, origen, lambda: ddb,
            lambda: consultar(texto, session_id, None, voz=False, canal=canal, anterior=tema),
            log, session_id=session_id, tema=tema,
        )
    except ErrorConsulta:
        return twiml(f"<Message>{escape(FALLO)}</Message>")
    if cuerpo.get("enPausa"):  # la pausa ya se avisó: silencio hasta que termine
        return twiml("")
    try:
        guardar_sesion(ddb, tabla, clave, cuerpo.get("sessionId"), cuerpo.get("tema"))
    except Exception as error:
        log("error_sesion", detalle=str(error))
    return twiml(f"<Message>{escape(mensaje_con_citas(cuerpo, whatsapp=es_whatsapp))}</Message>")


# --------------------------------------------------------------- llamada telefónica

def _decir(texto):
    return f'<Say voice="{VOZ_TELEFONO}" language="{IDIOMA}">{escape(texto)}</Say>'


def _escuchar(url_base, sesion, silencios, pregunta_hablada, tema=None, ofrecio_mas=False):
    # El tema viaja en la URL (como la sesión) para que "sí, cuéntame más" siga la conversación;
    # "m=1" recuerda que Tomo acaba de ofrecer contar más (entonces "no" no es una despedida).
    datos = {"s": sesion or "", "n": silencios, "t": (tema or "")[:MAX_TEMA_URL]}
    if ofrecio_mas:
        datos["m"] = 1
    accion = f"{url_base}?{urlencode(datos)}"
    dicho = _decir(pregunta_hablada) if pregunta_hablada else ""
    return (
        f'<Gather input="speech" language="{IDIOMA}" speechTimeout="auto" actionOnEmptyResult="true" '
        f'hints={quoteattr(PISTAS)} action={quoteattr(accion)} method="POST">'
        f"{dicho}</Gather>"
    )


def llamada(event, consultar, ErrorConsulta, log):
    token = os.environ.get("TWILIO_AUTH_TOKEN")
    if not token:
        return rechazo(503)
    parametros = leer_formulario(event)
    if not firma_valida(event, parametros, token):
        log("twilio_firma_invalida", ruta=event.get("rawPath"))
        return rechazo(403)

    consulta = dict(parse_qsl(event.get("rawQueryString") or ""))
    url_base = url_de(event).split("?", 1)[0]
    sesion = consulta.get("s") or None
    tema = consulta.get("t") or None
    silencios = int(consulta.get("n", "0") or 0)
    dicho = (parametros.get("SpeechResult") or "").strip()

    if "n" not in consulta:  # recién contesta
        log("llamada_telefono", estado="inicio")
        return twiml(_escuchar(url_base, None, 0, BIENVENIDA_TELEFONO))

    if not dicho:
        if silencios >= 1:
            return twiml(_decir(ADIOS_TELEFONO) + "<Hangup/>")
        return twiml(_escuchar(url_base, sesion, silencios + 1, NO_TE_ESCUCHE, tema))

    if consulta.get("m") == "1" and NO_QUIERO_MAS.match(dicho):
        return twiml(_escuchar(url_base, sesion, 0, "Perfecto. " + OTRA_PREGUNTA, tema))
    if DESPEDIDA.match(dicho):
        return twiml(_decir(ADIOS_TELEFONO) + "<Hangup/>")

    try:
        cuerpo = consultar(dicho[:1000], sesion, None, voz=True, canal="telefono", anterior=tema)
    except ErrorConsulta:
        return twiml(_escuchar(url_base, sesion, 0, FALLO + " " + OTRA_PREGUNTA, tema))
    respuesta = texto_para_voz(cuerpo["respuesta"]) or NO_ENCONTRE
    if cuerpo.get("fin"):  # "ya podemos dejarlo hasta aquí": se despide y cuelga
        return twiml(_decir(respuesta) + "<Hangup/>")
    # Si Tomo ya ofreció contar más, no se agrega otra pregunta encima.
    ofrecio = OFRECIO_MAS.search(respuesta[-80:]) is not None
    return twiml(_decir(respuesta) + _escuchar(
        url_base, cuerpo.get("sessionId") or sesion, 0, "" if ofrecio else OTRA_PREGUNTA, cuerpo.get("tema"), ofrecio
    ))
