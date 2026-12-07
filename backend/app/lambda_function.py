"""Lambda del Asistente de Reglamentos ESPOL (Grupo 10 · CIAP).

Rutas (API Gateway HTTP API, payload 2.0):
  POST /preguntar  {"pregunta": str, "sessionId"?: str, "perfil"?: {carrera, nivel, estilo, recuerdos}}
                   -> {"respuesta", "sinInformacion", "segmentos", "citas", "sessionId"}
  POST /feedback   {"pregunta", "respuesta", "util": bool, "sessionId"?, "comentario"?}
                   -> {"ok": true, "guardado": bool}
  GET  /salud      -> {"ok": true}

Si el evento no trae ruta (por ejemplo, el evento de prueba de la consola
de Lambda con solo "body"), se trata como POST /preguntar.
"""

import base64
import json
import os
import time
import uuid

from rag import (
    NUMERO_DE_RESULTADOS,
    SIN_INFORMACION,
    armar_respuesta,
    charla_breve,
    completar_citas,
    configuracion_rag,
    necesita_citas_de_respaldo,
)

try:  # boto3/botocore vienen incluidos en el runtime de Lambda.
    from botocore.exceptions import ClientError
except ImportError:  # Pruebas locales sin boto3 instalado.
    class ClientError(Exception):
        pass


REGION = os.environ.get("AWS_REGION", "us-east-1")
MAX_PREGUNTA = 1000

_clientes = {}


def cliente(nombre):
    """Crea el cliente de boto3 una sola vez (se reutiliza entre invocaciones)."""
    if nombre not in _clientes:
        import boto3

        _clientes[nombre] = boto3.client(nombre, region_name=REGION)
    return _clientes[nombre]


def responder(codigo, datos):
    return {
        "statusCode": codigo,
        "headers": {"Content-Type": "application/json; charset=utf-8"},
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


# ---------------------------------------------------------------- /preguntar

def preguntar(datos):
    pregunta = str(datos.get("pregunta", "")).strip()
    session_id = datos.get("sessionId") or None
    if not pregunta:
        return responder(400, {"error": "Falta la pregunta."})
    if len(pregunta) > MAX_PREGUNTA:
        return responder(400, {"error": f"La pregunta supera los {MAX_PREGUNTA} caracteres."})

    charla = charla_breve(pregunta)
    if charla:
        log("charla", pregunta=pregunta[:60])
        return responder(200, {
            "respuesta": charla,
            "sinInformacion": False,
            "segmentos": [{"texto": charla, "fuentes": []}],
            "citas": [],
            "sessionId": session_id,
        })

    parametros = {
        "input": {"text": pregunta},
        "retrieveAndGenerateConfiguration": configuracion_rag(
            os.environ["KB_ID"], os.environ["MODEL_ARN"], datos.get("perfil")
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
            return responder(502, {"error": "No se pudo procesar la pregunta. Intenta de nuevo."})
        # La sesión pudo haber expirado: se repite como conversación nueva.
        parametros.pop("sessionId")
        try:
            resultado = bedrock.retrieve_and_generate(**parametros)
        except ClientError as error2:
            log("error_bedrock", detalle=str(error2), reintento=True)
            return responder(502, {"error": "No se pudo procesar la pregunta. Intenta de nuevo."})

    cuerpo = armar_respuesta(resultado)
    respaldo = False
    if necesita_citas_de_respaldo(cuerpo):
        try:
            busqueda = bedrock.retrieve(
                knowledgeBaseId=os.environ["KB_ID"],
                retrievalQuery={"text": pregunta},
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
    )
    return responder(200, cuerpo)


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

    try:
        datos = leer_cuerpo(event)
    except (ValueError, TypeError, UnicodeDecodeError):
        return responder(400, {"error": "El cuerpo de la solicitud no es un JSON válido."})

    if ruta.endswith("/feedback"):
        return feedback(datos)
    if ruta.endswith("/preguntar"):
        return preguntar(datos)
    return responder(404, {"error": "Ruta no encontrada."})
