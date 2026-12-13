"""Lambda del Asistente de Reglamentos ESPOL (Grupo 10 · CIAP).

Rutas (API Gateway HTTP API, payload 2.0):
  POST /preguntar  {"pregunta": str, "sessionId"?: str, "cliente"?: str, "perfil"?: {carrera, nivel, estilo, recuerdos}}
                   -> {"respuesta", "sinInformacion", "segmentos", "citas", "sessionId", "pausa"?: segundos}
  POST /feedback   {"pregunta", "respuesta", "util": bool, "sessionId"?, "comentario"?}
                   -> {"ok": true, "guardado": bool}
  POST /sugerir    {"nombre", "enlace"?, "comentario"?, "pdf"? (base64), "nombreArchivo"?}
                   -> {"ok": true, "id"}   (queda "pendiente" hasta que el equipo la revise)
  POST /twilio/whatsapp  WhatsApp y SMS al número de Twilio (formulario firmado) -> TwiML
  POST /twilio/voz       llamada telefónica al número de Twilio -> TwiML con Polly
  POST /voz        {"texto": str}  -> {"audio": base64 mp3}   (Amazon Polly, voz neural en español)
  GET  /salud      -> {"ok": true}

"Llamar a Tomo": /preguntar con "voz": true pide una respuesta corta para escuchar y la
devuelve también como audio ("audio": base64 mp3), en la misma llamada para no sumar latencia.

Demasiadas solicitudes en pocos segundos -> 429 (ver proteccion.py).

Si el evento no trae ruta (por ejemplo, el evento de prueba de la consola
de Lambda con solo "body"), se trata como POST /preguntar.
"""

import base64
import binascii
import json
import os
import re
import time
import uuid

import canal_twilio
import proteccion

from rag import (
    NUMERO_DE_RESULTADOS,
    RESPUESTA_GENERICA_BEDROCK,
    RESPUESTAS_CHARLA,
    SIN_INFORMACION,
    armar_respuesta,
    charla_breve,
    completar_citas,
    con_terminos_del_reglamento,
    configuracion_rag,
    es_seguimiento,
    necesita_citas_de_respaldo,
    recortar_para_llamada,
    texto_para_voz,
    tipo_de_charla,
)

try:  # boto3/botocore vienen incluidos en el runtime de Lambda.
    from botocore.exceptions import ClientError
except ImportError:  # Pruebas locales sin boto3 instalado.
    class ClientError(Exception):
        pass


REGION = os.environ.get("AWS_REGION", "us-east-1")
MAX_PREGUNTA = 1000
MAX_TEMA = 300  # el tema anterior que manda el cliente para "más info"
YA_ES_TODO = "Eso es lo principal que dicen los reglamentos sobre ese tema. ¿Quieres preguntarme algo más?"

_clientes = {}


def cliente(nombre):
    """Crea el cliente de boto3 una sola vez (se reutiliza entre invocaciones)."""
    if nombre not in _clientes:
        import boto3

        _clientes[nombre] = boto3.client(nombre, region_name=REGION)
    return _clientes[nombre]


def responder(codigo, datos, cabeceras=None):
    return {
        "statusCode": codigo,
        "headers": {"Content-Type": "application/json; charset=utf-8", **(cabeceras or {})},
        "body": json.dumps(datos, ensure_ascii=False),
    }


def leer_cuerpo(event):
    cuerpo = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        cuerpo = base64.b64decode(cuerpo).decode("utf-8")
    datos = json.loads(cuerpo)
    if not isinstance(datos, dict):
        raise ValueError("Se esperaba un objeto JSON")
    return datos


def log(evento, **campos):
    print(json.dumps({"evento": evento, **campos}, ensure_ascii=False, default=str))


# ---------------------------------------------------------------------- voz
# Amazon Polly, voz neural latinoamericana. Se puede cambiar sin tocar código con las
# variables VOZ_POLLY y MOTOR_POLLY.
MAX_TEXTO_VOZ = 600


def sintetizar(texto):
    """Texto -> mp3 en base64. None si Polly falla: el navegador lee con su propia voz."""
    texto = texto_para_voz(texto)
    if not texto:
        return None
    try:
        r = cliente("polly").synthesize_speech(
            Text=texto,
            OutputFormat="mp3",
            VoiceId=os.environ.get("VOZ_POLLY", "Lupe"),
            Engine=os.environ.get("MOTOR_POLLY", "neural"),
            LanguageCode="es-US",
        )
        return base64.b64encode(r["AudioStream"].read()).decode("ascii")
    except (ClientError, KeyError) as error:
        log("error_polly", detalle=str(error))
        return None


def voz(datos):
    texto = str(datos.get("texto", "")).strip()
    if not texto:
        return responder(400, {"error": "Falta el texto."})
    if len(texto) > MAX_TEXTO_VOZ:
        return responder(400, {"error": f"El texto supera los {MAX_TEXTO_VOZ} caracteres."})
    audio = sintetizar(texto)
    if not audio:
        return responder(502, {"error": "No se pudo generar la voz."})
    return responder(200, {"audio": audio})


# ---------------------------------------------------------------- /preguntar

class ErrorConsulta(Exception):
    """Bedrock no pudo responder (ni reintentando sin sesión)."""


def consultar(pregunta, session_id=None, perfil=None, voz=False, canal="web", anterior=None):
    """El cerebro de Tomo, igual para todos los canales (web, llamada web, WhatsApp, SMS,
    teléfono): charla breve o Knowledge Base, con citas de respaldo si hacen falta.

    anterior: el "tema" que devolvió la respuesta previa; con él, "más info" sigue ese tema.
    La respuesta trae "tema" para que el canal lo guarde y lo mande en el siguiente mensaje.
    """
    anterior = str(anterior or "").strip()[:MAX_TEMA] or None
    if es_seguimiento(pregunta) and anterior:
        log("seguimiento", voz=voz, canal=canal)
        tema, consulta, seguimiento = anterior, anterior, True
    else:
        # Sin tema previo, "más info" se responde como cualquier pedido vago.
        charla = charla_breve(pregunta) or (RESPUESTAS_CHARLA["vago"] if es_seguimiento(pregunta) else None)
        if charla:
            log("charla", pregunta=pregunta[:60], voz=voz, canal=canal)
            return {
                "respuesta": charla,
                "sinInformacion": False,
                "segmentos": [{"texto": charla, "fuentes": []}],
                "citas": [],
                "sessionId": session_id,
                "tema": anterior,
                # Despedida: la llamada web cuelga después de decirla.
                "fin": tipo_de_charla(pregunta) == "adios",
            }
        tema, consulta, seguimiento = pregunta, pregunta, False
    consulta = con_terminos_del_reglamento(consulta)

    parametros = {
        "input": {"text": consulta},
        "retrieveAndGenerateConfiguration": configuracion_rag(
            os.environ["KB_ID"], os.environ["MODEL_ARN"], perfil, voz=voz, seguimiento=seguimiento
        ),
    }
    if session_id:
        parametros["sessionId"] = session_id

    inicio = time.time()
    bedrock = cliente("bedrock-agent-runtime")
    try:
        resultado = bedrock.retrieve_and_generate(**parametros)
    except ClientError as error:
        log("error_bedrock", detalle=str(error), conSesion=bool(session_id))
        if not session_id:
            raise ErrorConsulta() from error
        # La sesión pudo haber expirado: se repite como conversación nueva.
        parametros.pop("sessionId")
        try:
            resultado = bedrock.retrieve_and_generate(**parametros)
        except ClientError as error2:
            log("error_bedrock", detalle=str(error2), reintento=True)
            raise ErrorConsulta() from error2

    if voz and RESPUESTA_GENERICA_BEDROCK.search(((resultado.get("output") or {}).get("text") or "")):
        # Red de seguridad: si la versión para voz falla, se pide la normal (se recorta después).
        log("voz_reintento_texto", canal=canal)
        try:
            resultado = bedrock.retrieve_and_generate(**{**parametros, "retrieveAndGenerateConfiguration": configuracion_rag(
                os.environ["KB_ID"], os.environ["MODEL_ARN"], perfil, voz=False, seguimiento=seguimiento)})
        except ClientError as error:
            log("error_bedrock", detalle=str(error), reintentoTexto=True)
    cuerpo = armar_respuesta(resultado)
    reintento_sin_sesion = False
    if cuerpo["sinInformacion"] and "sessionId" in parametros:
        # Una sesión con negativas previas hace que Bedrock siga negándose ("unable to assist")
        # aunque la búsqueda traiga los artículos justos: se prueba una vez sin el historial.
        parametros.pop("sessionId")
        try:
            otro = armar_respuesta(bedrock.retrieve_and_generate(**parametros))
            reintento_sin_sesion = True
            if not otro["sinInformacion"]:
                cuerpo = otro
        except ClientError as error:
            log("error_bedrock", detalle=str(error), reintentoSinSesion=True)
    if cuerpo["sinInformacion"]:
        cuerpo["sessionId"] = None  # la próxima pregunta empieza sin esta negativa en el historial
    respaldo = False
    if necesita_citas_de_respaldo(cuerpo):
        try:
            busqueda = bedrock.retrieve(
                knowledgeBaseId=os.environ["KB_ID"],
                retrievalQuery={"text": consulta},
                retrievalConfiguration={"vectorSearchConfiguration": {"numberOfResults": NUMERO_DE_RESULTADOS}},
            )
            cuerpo = completar_citas(cuerpo, busqueda.get("retrievalResults") or [])
            respaldo = bool(cuerpo["citas"])
        except ClientError as error:
            log("error_respaldo_citas", detalle=str(error))
    log(
        "pregunta",
        pregunta=pregunta[:200],
        ms=int((time.time() - inicio) * 1000),
        citas=len(cuerpo["citas"]),
        sinInformacion=cuerpo["sinInformacion"],
        citasDeRespaldo=respaldo,
        reintentoSinSesion=reintento_sin_sesion,
        voz=voz,
        canal=canal,
    )
    if seguimiento and cuerpo["sinInformacion"]:
        # Ya se respondió el tema: "no encontré eso" sonaría a que no sabe nada.
        cuerpo = {**cuerpo, "respuesta": YA_ES_TODO, "sinInformacion": False, "citas": [],
                  "segmentos": [{"texto": YA_ES_TODO, "fuentes": []}], "tema": anterior}
        return cuerpo
    if voz and not cuerpo["sinInformacion"]:
        corto = recortar_para_llamada(cuerpo["respuesta"])
        cuerpo["respuesta"] = corto
        cuerpo["segmentos"] = [{"texto": corto, "fuentes": [c["id"] for c in cuerpo["citas"]]}]
    # Si no hubo respuesta, "más info" debe seguir el tema que sí la tuvo.
    cuerpo["tema"] = anterior if cuerpo["sinInformacion"] else tema
    return cuerpo


def preguntar(datos, ip=""):
    pregunta = str(datos.get("pregunta", "")).strip()
    session_id = datos.get("sessionId") or None
    en_llamada = datos.get("voz") is True
    if not pregunta:
        return responder(400, {"error": "Falta la pregunta."})
    if len(pregunta) > MAX_PREGUNTA:
        return responder(400, {"error": f"La pregunta supera los {MAX_PREGUNTA} caracteres."})
    anterior = str(datos.get("anterior") or "").strip()[:MAX_TEMA] or None
    # Cada navegador manda su propio id: si uno juega con Tomo, la pausa no cae sobre todos los
    # que comparten la IP del campus. Cambiar el id no evita el límite de ráfagas, que va por IP.
    navegador = str(datos.get("cliente") or "")[:64]
    try:
        cuerpo = proteccion.conversar(
            pregunta, f"web|{ip}|{navegador}" if navegador else None, lambda: cliente("dynamodb"),
            lambda: consultar(pregunta, session_id, datos.get("perfil"), voz=en_llamada,
                              canal="llamada-web" if en_llamada else "web", anterior=anterior),
            log, session_id=session_id, tema=anterior,
        )
    except ErrorConsulta:
        return responder(502, {"error": "No se pudo procesar la pregunta. Intenta de nuevo."})
    if en_llamada:
        cuerpo["audio"] = sintetizar(cuerpo["respuesta"])
    return responder(200, cuerpo)


# ------------------------------------------------------------------ /sugerir
# Cualquiera puede sugerir un documento, pero NUNCA entra directo a la Knowledge Base:
# el PDF queda en s3://<bucket>/pendientes/ (fuera de los prefijos que la KB lee) y un
# registro "pendiente" en DynamoDB. El equipo lo aprueba con ingesta/revisar_sugerencias.py.

MAX_PDF = 4 * 1024 * 1024  # el cuerpo de una Lambda síncrona no puede pasar de 6 MB (base64 incluido)
URL_VALIDA = re.compile(r"^https?://[^\s]{4,}$", re.I)


def sugerir(datos):
    nombre = str(datos.get("nombre", "")).strip()[:120]
    enlace = str(datos.get("enlace") or "").strip()[:500]
    comentario = str(datos.get("comentario") or "").strip()[:500]
    pdf_b64 = datos.get("pdf")
    if not nombre:
        return responder(400, {"error": "Falta el nombre del documento."})
    if enlace and not URL_VALIDA.match(enlace):
        return responder(400, {"error": "El enlace debe empezar con http:// o https://."})
    if not enlace and not pdf_b64:
        return responder(400, {"error": "Adjunta el PDF o pega un enlace al documento."})

    pdf = None
    if pdf_b64:
        try:
            pdf = base64.b64decode(str(pdf_b64), validate=True)
        except (binascii.Error, ValueError):
            return responder(400, {"error": "El archivo no se pudo leer."})
        if len(pdf) > MAX_PDF:
            return responder(413, {"error": "El PDF supera los 4 MB."})
        if not pdf.startswith(b"%PDF"):
            return responder(400, {"error": "El archivo no es un PDF."})

    tabla, bucket = os.environ.get("TABLA_SUGERENCIAS"), os.environ.get("BUCKET_SUGERENCIAS")
    if not tabla or (pdf and not bucket):
        return responder(503, {"error": "Las sugerencias no están habilitadas en este momento."})

    id_ = str(uuid.uuid4())
    fecha = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    item = {
        "id": {"S": id_},
        "fecha": {"S": fecha},
        "estado": {"S": "pendiente"},
        "nombre": {"S": nombre},
    }
    if enlace:
        item["enlace"] = {"S": enlace}
    if comentario:
        item["comentario"] = {"S": comentario}
    try:
        if pdf:
            clave = f"pendientes/{fecha[:10]}-{id_}.pdf"
            cliente("s3").put_object(Bucket=bucket, Key=clave, Body=pdf, ContentType="application/pdf")
            item["archivo"] = {"S": clave}
            item["nombreArchivo"] = {"S": str(datos.get("nombreArchivo") or "documento.pdf")[:120]}
            item["bytes"] = {"N": str(len(pdf))}
        cliente("dynamodb").put_item(TableName=tabla, Item=item)
    except ClientError as error:
        log("error_sugerencia", detalle=str(error))
        return responder(502, {"error": "No se pudo guardar la sugerencia. Intenta de nuevo."})
    log("sugerencia", id=id_, nombre=nombre[:80], conPdf=bool(pdf), conEnlace=bool(enlace))
    return responder(200, {"ok": True, "id": id_})


# ----------------------------------------------------------------- /feedback

def feedback(datos):
    if not isinstance(datos.get("util"), bool):
        return responder(400, {"error": "El campo 'util' debe ser true o false."})

    tabla = os.environ.get("TABLA_FEEDBACK")
    if not tabla:
        return responder(200, {"ok": True, "guardado": False})

    item = {
        "id": {"S": str(uuid.uuid4())},
        "fecha": {"S": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
        "util": {"BOOL": datos["util"]},
        "pregunta": {"S": str(datos.get("pregunta", ""))[:MAX_PREGUNTA] or "-"},
        "respuesta": {"S": str(datos.get("respuesta", ""))[:4000] or "-"},
    }
    if datos.get("sessionId"):
        item["sessionId"] = {"S": str(datos["sessionId"])[:200]}
    if datos.get("comentario"):
        item["comentario"] = {"S": str(datos["comentario"])[:500]}

    try:
        cliente("dynamodb").put_item(TableName=tabla, Item=item)
    except ClientError as error:
        log("error_dynamodb", detalle=str(error))
        return responder(502, {"error": "No se pudo guardar la opinión."})
    return responder(200, {"ok": True, "guardado": True})


# ------------------------------------------------------------------- handler

def lambda_handler(event, context):
    http = (event.get("requestContext") or {}).get("http") or {}
    metodo = http.get("method", "POST")
    ruta = event.get("rawPath") or "/preguntar"

    if metodo == "GET" and ruta.endswith("/salud"):
        return responder(200, {"ok": True, "sinInformacion": SIN_INFORMACION})

    if metodo != "POST":
        return responder(405, {"error": "Método no permitido."})

    # Twilio manda formularios firmados, no JSON.
    if ruta.endswith("/twilio/whatsapp"):
        return canal_twilio.whatsapp(event, consultar, cliente, ErrorConsulta, log)
    if ruta.endswith("/twilio/voz"):
        return canal_twilio.llamada(event, consultar, ErrorConsulta, log)

    # Antes de leer el cuerpo: lo que se rechaza cuesta lo mínimo.
    ip = http.get("sourceIp") or ""
    grupo = next((g for g in ("/feedback", "/sugerir", "/voz", "/preguntar") if ruta.endswith(g)), None)
    if grupo and proteccion.permitir(lambda: cliente("dynamodb"), grupo, ip, log):
        return responder(429, {"error": proteccion.MUY_RAPIDO}, {"Retry-After": str(proteccion.VENTANA)})

    try:
        datos = leer_cuerpo(event)
    except (ValueError, TypeError, UnicodeDecodeError):
        return responder(400, {"error": "El cuerpo de la solicitud no es un JSON válido."})

    if ruta.endswith("/feedback"):
        return feedback(datos)
    if ruta.endswith("/sugerir"):
        return sugerir(datos)
    if ruta.endswith("/voz"):
        return voz(datos)
    if ruta.endswith("/preguntar"):
        return preguntar(datos, ip)
    return responder(404, {"error": "Ruta no encontrada."})
