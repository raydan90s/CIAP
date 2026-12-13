"""Pruebas de WhatsApp, SMS y llamada por Twilio, sin AWS ni Twilio."""

import base64
import hashlib
import hmac
import json
import os
import sys
import unittest
from urllib.parse import urlencode

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
os.environ.setdefault("KB_ID", "KBPRUEBA")
os.environ.setdefault("MODEL_ARN", "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0")

import canal_twilio as ct  # noqa: E402
import lambda_function as lf  # noqa: E402
from rag import SIN_INFORMACION  # noqa: E402
from test_lambda import RESULTADO_BEDROCK, ClienteFalso  # noqa: E402

TOKEN = "token-de-prueba"
HOST = "api.ejemplo.com"


def firmar(url, params):
    datos = url + "".join(f"{k}{params[k]}" for k in sorted(params))
    return base64.b64encode(hmac.new(TOKEN.encode(), datos.encode(), hashlib.sha1).digest()).decode()


def evento(ruta, params, consulta="", firma=None, base64_=True):
    url = f"https://{HOST}{ruta}" + (f"?{consulta}" if consulta else "")
    cuerpo = urlencode(params)
    return {
        "rawPath": ruta,
        "rawQueryString": consulta,
        "headers": {"Host": HOST, "X-Twilio-Signature": firma if firma is not None else firmar(url, params)},
        "requestContext": {"http": {"method": "POST"}},
        "body": base64.b64encode(cuerpo.encode()).decode() if base64_ else cuerpo,
        "isBase64Encoded": base64_,
    }


class DynamoFalso:
    def __init__(self):
        self.items = {}

    def get_item(self, TableName, Key):
        item = self.items.get(Key["id"]["S"])
        return {"Item": item} if item else {}

    def put_item(self, TableName, Item):
        self.items[Item["id"]["S"]] = Item

    def update_item(self, TableName, Key, UpdateExpression, ExpressionAttributeValues, ReturnValues):
        item = self.items.setdefault(Key["id"]["S"], {"id": Key["id"], "n": {"N": "0"}})
        item["n"] = {"N": str(int(item["n"]["N"]) + int(ExpressionAttributeValues[":uno"]["N"]))}
        item["expira"] = ExpressionAttributeValues[":expira"]
        return {"Attributes": {"n": item["n"], "expira": item["expira"]}}

    def sesiones(self):
        """Solo la memoria de los chats, sin los contadores de proteccion.py."""
        return {k: v for k, v in self.items.items() if "#" not in k}

    def delete_item(self, TableName, Key):
        self.items.pop(Key["id"]["S"], None)


class Base(unittest.TestCase):
    def setUp(self):
        lf._clientes.clear()
        os.environ.update(KB_ID="kb", MODEL_ARN="arn", TWILIO_AUTH_TOKEN=TOKEN, TABLA_SESIONES="sesiones")
        self.ddb = DynamoFalso()
        lf._clientes["dynamodb"] = self.ddb

    def tearDown(self):
        for k in ("TWILIO_AUTH_TOKEN", "TABLA_SESIONES"):
            os.environ.pop(k, None)

    def bedrock(self, *respuestas):
        falso = ClienteFalso(list(respuestas))
        lf._clientes["bedrock-agent-runtime"] = falso
        return falso


class WhatsApp(Base):
    def test_responde_con_cita_y_enlace_a_la_pagina(self):
        self.bedrock(RESULTADO_BEDROCK)
        r = lf.lambda_handler(evento("/twilio/whatsapp", {"From": "whatsapp:+593991234567", "Body": "¿Requisitos?"}), None)
        self.assertEqual(r["statusCode"], 200)
        self.assertIn("text/xml", r["headers"]["Content-Type"])
        self.assertIn("<Message>", r["body"])
        self.assertIn("Según el Artículo 12", r["body"])
        self.assertIn("📄 *Reglamento de Grado · Art. 12 · pág. 5*", r["body"])
        self.assertIn("/reglamentos/reglamento-de-grado.pdf#page=5", r["body"])

    def test_memoria_por_chat_sin_guardar_el_numero(self):
        falso = self.bedrock(RESULTADO_BEDROCK, RESULTADO_BEDROCK)
        params = {"From": "whatsapp:+593991234567", "Body": "¿Requisitos?"}
        lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        self.assertNotIn("sessionId", falso.llamadas[0])
        lf.lambda_handler(evento("/twilio/whatsapp", {**params, "Body": "¿Y si no cumplo?"}), None)
        self.assertEqual(falso.llamadas[1]["sessionId"], "sesion-123")
        self.assertNotIn("593991234567", json.dumps(self.ddb.items))

    def test_reiniciar_borra_la_memoria(self):
        self.bedrock(RESULTADO_BEDROCK)
        params = {"From": "whatsapp:+593991234567", "Body": "¿Requisitos?"}
        lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        r = lf.lambda_handler(evento("/twilio/whatsapp", {**params, "Body": "nuevo"}), None)
        self.assertIn("empecemos de nuevo", r["body"])
        self.assertEqual(self.ddb.sesiones(), {})

    def test_sms_sin_formato_de_whatsapp(self):
        self.bedrock(RESULTADO_BEDROCK)
        r = lf.lambda_handler(evento("/twilio/whatsapp", {"From": "+15551234567", "Body": "¿Requisitos?"}), None)
        self.assertNotIn("📄", r["body"])
        self.assertIn("Reglamento de Grado · Art. 12 · pág. 5: https://", r["body"])

    def test_sin_texto_pide_escribir(self):
        r = lf.lambda_handler(evento("/twilio/whatsapp", {"From": "whatsapp:+1", "Body": "", "NumMedia": "1"}), None)
        self.assertIn("solo leo mensajes de texto", r["body"])

    def test_saludo_no_llama_a_bedrock(self):
        falso = self.bedrock()
        r = lf.lambda_handler(evento("/twilio/whatsapp", {"From": "whatsapp:+1", "Body": "hola"}), None)
        self.assertIn("Soy Tomo", r["body"])
        self.assertEqual(falso.llamadas, [])

    def test_mas_info_por_whatsapp_sigue_el_tema(self):
        falso = self.bedrock(RESULTADO_BEDROCK, RESULTADO_BEDROCK)
        params = {"From": "whatsapp:+593991234567", "Body": "¿Qué pasa si repruebo una materia?"}
        lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        lf.lambda_handler(evento("/twilio/whatsapp", {**params, "Body": "necesito mas infor"}), None)
        self.assertIn("repruebo una materia", falso.llamadas[1]["input"]["text"])

    def test_negativa_por_whatsapp_borra_la_sesion_y_guarda_el_tema(self):
        negativa = {"output": {"text": SIN_INFORMACION}, "citations": [], "sessionId": "s2"}
        self.bedrock(RESULTADO_BEDROCK, negativa, negativa)
        params = {"From": "whatsapp:+593991234567", "Body": "¿Requisitos?"}
        lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        lf.lambda_handler(evento("/twilio/whatsapp", {**params, "Body": "¿Y el parqueadero?"}), None)
        (item,) = self.ddb.sesiones().values()
        self.assertNotIn("sessionId", item)
        self.assertEqual(item["tema"]["S"], "¿Requisitos?")

    def test_sin_informacion_por_whatsapp_da_una_pista(self):
        cuerpo = {"respuesta": "Perdona, no encontré eso.", "sinInformacion": True, "citas": []}
        self.assertIn("con otras palabras", ct.mensaje_con_citas(cuerpo))

    def _con_escribiendo_falso(self):
        llamadas = []
        original = ct.mostrar_escribiendo
        ct.mostrar_escribiendo = lambda cuenta, token, sid, log: llamadas.append((cuenta, sid))
        self.addCleanup(setattr, ct, "mostrar_escribiendo", original)
        return llamadas

    def test_whatsapp_muestra_escribiendo(self):
        llamadas = self._con_escribiendo_falso()
        self.bedrock(RESULTADO_BEDROCK)
        params = {"From": "whatsapp:+1", "Body": "¿Requisitos?", "AccountSid": "AC1", "MessageSid": "SM1"}
        r = lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        self.assertIn("Según el Artículo 12", r["body"])
        self.assertEqual(llamadas, [("AC1", "SM1")])

    def test_sms_no_muestra_escribiendo(self):
        llamadas = self._con_escribiendo_falso()
        self.bedrock(RESULTADO_BEDROCK)
        params = {"From": "+15551234567", "Body": "¿Requisitos?", "AccountSid": "AC1", "MessageSid": "SM1"}
        lf.lambda_handler(evento("/twilio/whatsapp", params), None)
        self.assertEqual(llamadas, [])

    def test_peticion_de_escribiendo(self):
        enviadas = []

        class Respuesta:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                return b'{"success": true}'

        def abrir(peticion, timeout):
            enviadas.append(peticion)
            return Respuesta()

        ct.mostrar_escribiendo("AC1", TOKEN, "SM1", lambda *a, **k: None, abrir=abrir)
        p = enviadas[0]
        self.assertEqual(p.full_url, ct.URL_ESCRIBIENDO)
        self.assertEqual(json.loads(p.data), {"messageId": "SM1", "channel": "WHATSAPP"})
        self.assertEqual(p.get_header("Authorization"), "Basic " + base64.b64encode(f"AC1:{TOKEN}".encode()).decode())

    def test_si_falla_escribiendo_solo_se_registra(self):
        registros = []

        def abrir(peticion, timeout):
            raise OSError("sin red")

        ct.mostrar_escribiendo("AC1", TOKEN, "SM1", lambda evento, **k: registros.append(evento), abrir=abrir)
        self.assertEqual(registros, ["error_escribiendo"])

    def test_error_de_twilio_registra_el_motivo(self):
        import io
        import urllib.error
        registros = []

        def abrir(peticion, timeout):
            raise urllib.error.HTTPError(ct.URL_ESCRIBIENDO, 400, "Bad Request", {}, io.BytesIO(b'{"message": "Invalid channel"}'))

        ct.mostrar_escribiendo("AC1", TOKEN, "SM1", lambda evento, **k: registros.append(k), abrir=abrir)
        self.assertIn("Invalid channel", registros[0]["respuesta"])

    def test_texto_escapado_en_xml(self):
        cuerpo = {"respuesta": "Notas < 6 & > 4", "sinInformacion": False, "citas": []}
        self.assertEqual(ct.escape(ct.mensaje_con_citas(cuerpo)), "Notas &lt; 6 &amp; &gt; 4")

    def test_firma_invalida_o_sin_token(self):
        params = {"From": "whatsapp:+1", "Body": "hola"}
        self.assertEqual(lf.lambda_handler(evento("/twilio/whatsapp", params, firma="falsa"), None)["statusCode"], 403)
        self.assertEqual(lf.lambda_handler(evento("/twilio/whatsapp", params, firma=""), None)["statusCode"], 403)
        os.environ.pop("TWILIO_AUTH_TOKEN")
        self.assertEqual(lf.lambda_handler(evento("/twilio/whatsapp", params), None)["statusCode"], 503)

    def test_cuerpo_sin_base64(self):
        self.bedrock(RESULTADO_BEDROCK)
        r = lf.lambda_handler(evento("/twilio/whatsapp", {"From": "+1", "Body": "¿Requisitos?"}, base64_=False), None)
        self.assertEqual(r["statusCode"], 200)

    def test_mensaje_largo_se_corta(self):
        cuerpo = {"respuesta": "palabra " * 400, "sinInformacion": False, "citas": [
            {"titulo": "Reglamento de Grado de la ESPOL", "archivo": "reglamento-de-grado.pdf", "articulo": "12", "pagina": 5}]}
        m = ct.mensaje_con_citas(cuerpo)
        self.assertLessEqual(len(m), ct.MAX_MENSAJE)
        self.assertIn("Reglamento de Grado · Art. 12", m)


class Telefono(Base):
    def test_contesta_y_escucha(self):
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1"}), None)
        self.assertIn('<Gather input="speech" language="es-US"', r["body"])
        self.assertIn("Polly.Lupe-Neural", r["body"])
        self.assertIn("https://api.ejemplo.com/twilio/voz?s=&amp;n=0", r["body"])

    def test_pregunta_hablada_responde_y_sigue_escuchando(self):
        falso = self.bedrock(RESULTADO_BEDROCK)
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "Requisitos de grado"}, "s=&n=0"), None)
        self.assertIn("Según el Artículo 12", r["body"])
        self.assertIn("s=sesion-123", r["body"])
        self.assertIn("¿Tienes otra pregunta?", r["body"])
        prompt = falso.llamadas[0]["retrieveAndGenerateConfiguration"]["knowledgeBaseConfiguration"]["generationConfiguration"]["promptTemplate"]["textPromptTemplate"]
        self.assertIn("llamada de voz", prompt)

    def test_silencios_y_despedida(self):
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1"}, "s=&n=0"), None)
        self.assertIn("no te alcancé a escuchar", r["body"])
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1"}, "s=&n=1"), None)
        self.assertIn("<Hangup/>", r["body"])
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "No, gracias."}, "s=x&n=0"), None)
        self.assertIn("<Hangup/>", r["body"])

    def test_si_tomo_ofrece_mas_no_agrega_otra_pregunta_y_guarda_el_tema(self):
        respuesta = {**RESULTADO_BEDROCK, "output": {"text": "Según el Artículo 12, sí. " + ct.OFRECER_MAS}}
        self.bedrock(respuesta)
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "Requisitos de grado"}, "s=&n=0"), None)
        self.assertNotIn("¿Tienes otra pregunta?", r["body"])
        self.assertIn("t=Requisitos+de+grado", r["body"])
        self.assertIn("m=1", r["body"])

    def test_si_en_la_llamada_sigue_el_tema(self):
        falso = self.bedrock(RESULTADO_BEDROCK)
        lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "Sí"}, "s=x&n=0&t=Requisitos+de+grado&m=1"), None)
        self.assertIn("Requisitos de grado", falso.llamadas[0]["input"]["text"])

    def test_no_tras_ofrecer_mas_no_cuelga(self):
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "No."}, "s=x&n=0&t=becas&m=1"), None)
        self.assertNotIn("<Hangup/>", r["body"])
        self.assertIn("¿Tienes otra pregunta?", r["body"])
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "Chao"}, "s=x&n=0&t=becas&m=1"), None)
        self.assertIn("<Hangup/>", r["body"])

    def test_despedida_larga_cuelga(self):
        r = lf.lambda_handler(evento("/twilio/voz", {"CallSid": "CA1", "SpeechResult": "No, no pasa nada, ya podemos dejarlo hasta aquí."}, "s=x&n=0"), None)
        self.assertIn("Hasta luego", r["body"])
        self.assertIn("<Hangup/>", r["body"])

    def test_una_pregunta_que_empieza_con_no_no_cuelga(self):
        for frase in ["No puedo pagar la matrícula, ¿qué hago?", "Nada de lo que estudié cuenta?"]:
            self.assertIsNone(ct.DESPEDIDA.match(frase), frase)
        for frase in ["No.", "no gracias", "Eso es todo", "Chao", "gracias, adiós"]:
            self.assertIsNotNone(ct.DESPEDIDA.match(frase), frase)

    def test_firma_cubre_la_consulta(self):
        params = {"CallSid": "CA1", "SpeechResult": "hola"}
        ev = evento("/twilio/voz", params, "s=a&n=0")
        ev["rawQueryString"] = "s=otra&n=0"  # alguien cambia la sesión
        self.assertEqual(lf.lambda_handler(ev, None)["statusCode"], 403)


if __name__ == "__main__":
    unittest.main()
