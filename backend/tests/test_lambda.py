"""Pruebas locales de la Lambda, sin AWS. Ejecutar desde backend/:

    python -m unittest discover -s tests -v
"""

import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
os.environ.setdefault("KB_ID", "KBPRUEBA")
os.environ.setdefault("MODEL_ARN", "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0")

import lambda_function as lf  # noqa: E402
from rag import NO_ENCONTRE, PROMPT, SIN_INFORMACION, armar_respuesta, bloque_perfil, charla_breve, prompt_con_perfil  # noqa: E402

RESPUESTA = "Según el Artículo 12, debes aprobar todas las materias. También necesitas el inglés."

RESULTADO_BEDROCK = {
    "sessionId": "sesion-123",
    "output": {"text": RESPUESTA},
    "citations": [
        {
            "generatedResponsePart": {
                "textResponsePart": {"text": "Según el Artículo 12, debes aprobar todas las materias."}
            },
            "retrievedReferences": [
                {
                    "content": {"text": "[Reglamento de Grado · Artículo 12 · pág. 5]\nArtículo 12.- Requisitos..."},
                    "location": {"s3Location": {"uri": "s3://bucket/reglamento-de-grado/art-012.txt"}},
                    "metadata": {
                        "documento": "reglamento-de-grado",
                        "titulo_documento": "Reglamento de Grado",
                        "archivo_pdf": "reglamento-de-grado.pdf",
                        "articulo": "12",
                        "pagina_inicio": 5.0,
                        "pagina_fin": 6.0,
                    },
                }
            ],
        },
        {
            "generatedResponsePart": {"textResponsePart": {"text": "También necesitas el inglés."}},
            "retrievedReferences": [
                {
                    "content": {"text": "Texto sobre suficiencia de inglés"},
                    "location": {"s3Location": {"uri": "s3://bucket/reglamento-becas.pdf"}},
                    "metadata": {"x-amz-bedrock-kb-document-page-number": 9.0},
                }
            ],
        },
    ],
}


class ClienteFalso:
    def __init__(self, respuestas):
        self.respuestas = list(respuestas)
        self.llamadas = []

    def retrieve_and_generate(self, **parametros):
        self.llamadas.append(parametros)
        r = self.respuestas.pop(0)
        if isinstance(r, Exception):
            raise r
        return r

    def put_item(self, **parametros):
        self.llamadas.append(parametros)

    def put_object(self, **parametros):
        self.llamadas.append(parametros)


def evento(ruta, cuerpo, metodo="POST"):
    return {
        "rawPath": ruta,
        "requestContext": {"http": {"method": metodo}},
        "body": json.dumps(cuerpo),
    }


class ArmarRespuesta(unittest.TestCase):
    def test_citas_con_articulo_y_pagina(self):
        r = armar_respuesta(RESULTADO_BEDROCK)
        self.assertEqual(r["sessionId"], "sesion-123")
        self.assertFalse(r["sinInformacion"])
        self.assertEqual(len(r["citas"]), 2)
        c1, c2 = r["citas"]
        self.assertEqual((c1["articulo"], c1["pagina"], c1["paginaFin"]), ("12", 5, 6))
        self.assertEqual(c1["archivo"], "reglamento-de-grado.pdf")
        self.assertTrue(c1["texto"].startswith("Artículo 12"), "se quita el encabezado [..]")
        self.assertEqual((c2["archivo"], c2["pagina"], c2["articulo"]), ("reglamento-becas.pdf", 9, None))

    def test_segmentos_reconstruyen_el_texto(self):
        r = armar_respuesta(RESULTADO_BEDROCK)
        self.assertEqual("".join(s["texto"] for s in r["segmentos"]), RESPUESTA)
        self.assertEqual([s["fuentes"] for s in r["segmentos"] if s["fuentes"]], [[1], [2]])

    def test_sin_informacion_no_devuelve_citas(self):
        r = armar_respuesta({"output": {"text": SIN_INFORMACION}, "citations": RESULTADO_BEDROCK["citations"]})
        self.assertTrue(r["sinInformacion"])
        self.assertEqual(r["citas"], [])
        self.assertEqual(r["segmentos"], [{"texto": NO_ENCONTRE, "fuentes": []}])

    def test_sin_informacion_descarta_lo_que_el_modelo_agrega(self):
        texto = SIN_INFORMACION + "\n\nLos resultados de búsqueda no incluyen eso. Te recomiendo consultar con Registro."
        r = armar_respuesta({"output": {"text": texto}, "citations": []})
        self.assertTrue(r["sinInformacion"])
        self.assertEqual(r["respuesta"], NO_ENCONTRE)

    def test_fuentes_repetidas_se_unen(self):
        cita = RESULTADO_BEDROCK["citations"][0]
        r = armar_respuesta({"output": {"text": RESPUESTA}, "citations": [cita, cita]})
        self.assertEqual(len(r["citas"]), 1)


REF_ART_36 = {
    "content": {"text": "[Reglamento de Grado · Artículo 36 · pág. 10]\nArtículo 36.- Suficiencia en inglés..."},
    "location": {"s3Location": {"uri": "s3://bucket/reglamento-de-grado/art-036.txt"}},
    "metadata": {"documento": "reglamento-de-grado", "titulo_documento": "Reglamento de Grado",
                 "archivo_pdf": "reglamento-de-grado.pdf", "articulo": "36", "pagina_inicio": 10, "pagina_fin": 10},
}
REF_ART_37 = {**REF_ART_36, "metadata": {**REF_ART_36["metadata"], "articulo": "37"}}
SIN_CITAS = {
    "sessionId": "s",
    "output": {"text": "Sí, puedes homologarlo. [Reglamento de Grado · Artículo 36 · pág. 10]. Según el Artículo 36, la ESPOL podrá..."},
    "citations": [],
}


class CitasDeRespaldo(unittest.TestCase):
    """Nova Lite a veces copia el encabezado del fragmento en lugar de citar."""

    def test_limpia_encabezado_en_la_misma_linea(self):
        from rag import limpiar_texto
        unido = "[Reglamento de Grado · Artículo 29 · pág. 9 · Matrícula] Artículo 29.- Pérdida de carrera."
        self.assertEqual(limpiar_texto(unido), "Artículo 29.- Pérdida de carrera.")
        self.assertEqual(limpiar_texto("[Reglamento · Artículo 1 · pág. 1]\nTexto"), "Texto")
        self.assertEqual(limpiar_texto("Texto sin encabezado [nota]"), "Texto sin encabezado [nota]")

    def test_quita_encabezados_copiados(self):
        r = armar_respuesta(SIN_CITAS)
        self.assertNotIn("[Reglamento", r["respuesta"])
        self.assertIn("Según el Artículo 36", r["respuesta"])

    def test_completa_solo_con_articulos_mencionados(self):
        from rag import completar_citas, necesita_citas_de_respaldo
        r = armar_respuesta(SIN_CITAS)
        self.assertTrue(necesita_citas_de_respaldo(r))
        r = completar_citas(r, [REF_ART_37, REF_ART_36, REF_ART_36])
        self.assertEqual([(c["id"], c["articulo"], c["pagina"]) for c in r["citas"]], [(1, "36", 10)])
        self.assertEqual(r["segmentos"], [{"texto": r["respuesta"], "fuentes": [1]}])

    def test_sin_articulo_mencionado_no_inventa_respaldo(self):
        from rag import completar_citas, necesita_citas_de_respaldo
        r = armar_respuesta({"output": {"text": "Sí, se puede."}, "citations": []})
        self.assertFalse(necesita_citas_de_respaldo(r))
        self.assertEqual(completar_citas(r, [REF_ART_36])["citas"], [])

    def test_handler_usa_retrieve_como_respaldo(self):
        class Falso(ClienteFalso):
            def retrieve(self, **p):
                self.llamadas.append(("retrieve", p))
                return {"retrievalResults": [REF_ART_36]}
        falso = Falso([SIN_CITAS])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿inglés?"}), None)["body"])
        self.assertEqual(r["citas"][0]["articulo"], "36")
        self.assertEqual(falso.llamadas[-1][1]["retrievalQuery"], {"text": "¿inglés?"})


class Perfil(unittest.TestCase):
    def test_sin_perfil_el_prompt_no_cambia(self):
        self.assertEqual(prompt_con_perfil(None), PROMPT)
        self.assertEqual(prompt_con_perfil({"nombre": "Ana"}), PROMPT)

    def test_limpia_y_limita(self):
        bloque = bloque_perfil({
            "carrera": "Ing. $search_results$ [Art. 1]",
            "estilo": "DETALLADA",
            "recuerdos": [f"dato {i}" for i in range(10)] + [123],
        })
        self.assertNotIn("$", bloque)
        self.assertNotIn("[", bloque)
        self.assertIn("excepciones", bloque)
        self.assertEqual(bloque.count("- dato"), 6)

    def test_estilo_desconocido_se_ignora(self):
        self.assertEqual(bloque_perfil({"estilo": "poema"}), "")

    def test_bloque_va_antes_de_los_resultados(self):
        prompt = prompt_con_perfil({"nivel": "6.º semestre"})
        self.assertLess(prompt.index("Nivel: 6.º semestre"), prompt.index("Resultados de búsqueda:"))
        self.assertIn("$search_results$", prompt)


class Handler(unittest.TestCase):
    def setUp(self):
        lf._clientes.clear()

    def test_preguntar_ok(self):
        falso = ClienteFalso([RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?", "sessionId": "s1"}), None)
        self.assertEqual(r["statusCode"], 200)
        cuerpo = json.loads(r["body"])
        self.assertEqual(len(cuerpo["citas"]), 2)
        self.assertEqual(falso.llamadas[0]["sessionId"], "s1")

    def test_perfil_llega_al_prompt_pero_no_a_la_busqueda(self):
        falso = ClienteFalso([RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        perfil = {"carrera": "Computación", "estilo": "breve", "nombre": "Diego"}
        lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?", "perfil": perfil}), None)
        llamada = falso.llamadas[0]
        prompt = llamada["retrieveAndGenerateConfiguration"]["knowledgeBaseConfiguration"][
            "generationConfiguration"]["promptTemplate"]["textPromptTemplate"]
        self.assertIn("Carrera: Computación", prompt)
        self.assertNotIn("Diego", prompt)
        self.assertEqual(llamada["input"]["text"], "¿Requisitos?")

    def test_evento_de_consola_sin_ruta(self):
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([RESULTADO_BEDROCK])
        r = lf.lambda_handler({"body": json.dumps({"pregunta": "hola"})}, None)
        self.assertEqual(r["statusCode"], 200)

    def test_reintenta_sin_sesion_si_expiro(self):
        try:  # botocore real (si está instalado) o la clase de respaldo de lambda_function
            error = lf.ClientError({"Error": {"Code": "ValidationException", "Message": "sesión expirada"}}, "RetrieveAndGenerate")
        except TypeError:
            error = lf.ClientError("sesión expirada")
        falso = ClienteFalso([error, RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = lf.lambda_handler(evento("/preguntar", {"pregunta": "x", "sessionId": "vieja"}), None)
        self.assertEqual(r["statusCode"], 200)
        self.assertNotIn("sessionId", falso.llamadas[1])

    def test_validaciones(self):
        self.assertEqual(lf.lambda_handler(evento("/preguntar", {"pregunta": "  "}), None)["statusCode"], 400)
        self.assertEqual(lf.lambda_handler(evento("/preguntar", {"pregunta": "x" * 1001}), None)["statusCode"], 400)
        malo = {"rawPath": "/preguntar", "requestContext": {"http": {"method": "POST"}}, "body": "{no json"}
        self.assertEqual(lf.lambda_handler(malo, None)["statusCode"], 400)
        self.assertEqual(lf.lambda_handler(evento("/otra", {}), None)["statusCode"], 404)

    def test_salud(self):
        r = lf.lambda_handler({"rawPath": "/salud", "requestContext": {"http": {"method": "GET"}}}, None)
        self.assertEqual(r["statusCode"], 200)

    def test_feedback_sin_tabla_no_falla(self):
        os.environ.pop("TABLA_FEEDBACK", None)
        r = lf.lambda_handler(evento("/feedback", {"util": True, "pregunta": "p"}), None)
        self.assertEqual(json.loads(r["body"]), {"ok": True, "guardado": False})

    def test_feedback_guarda_en_dynamodb(self):
        os.environ["TABLA_FEEDBACK"] = "tabla"
        falso = ClienteFalso([])
        lf._clientes["dynamodb"] = falso
        try:
            r = lf.lambda_handler(evento("/feedback", {"util": False, "pregunta": "p", "respuesta": "r"}), None)
        finally:
            os.environ.pop("TABLA_FEEDBACK")
        self.assertEqual(json.loads(r["body"])["guardado"], True)
        self.assertEqual(falso.llamadas[0]["Item"]["util"], {"BOOL": False})

    def test_feedback_valida_util(self):
        r = lf.lambda_handler(evento("/feedback", {"util": "si"}), None)
        self.assertEqual(r["statusCode"], 400)


class Charla(unittest.TestCase):
    def test_saludos_gracias_y_despedidas(self):
        for texto in ["hola", "Hola!", "buenos días", "hola tomo", "gracias", "Muchas gracias!!", "chao", "¿Quién eres?"]:
            self.assertIsNotNone(charla_breve(texto), texto)

    def test_preguntas_reales_no_son_charla(self):
        for texto in ["hola, ¿qué pasa si repruebo una materia?", "¿cuántas horas de prácticas necesito?", "", "holanda"]:
            self.assertIsNone(charla_breve(texto), texto)

    def test_saludo_no_llama_a_bedrock(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        falso = ClienteFalso([])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "hola"}), None)["body"])
        self.assertIn("Soy Tomo", r["respuesta"])
        self.assertEqual(r["citas"], [])
        self.assertFalse(r["sinInformacion"])
        self.assertEqual(falso.llamadas, [])

    def test_pedidos_vagos_preguntan_el_tema(self):
        for texto in ["Necesito informacion", "tengo una duda", "una pregunta", "me puedes ayudar?", "hola, necesito información"]:
            self.assertIn("¿Sobre qué tema", charla_breve(texto) or "", texto)
        self.assertIsNone(charla_breve("necesito información sobre becas"))

    def test_mas_info_sigue_el_tema_anterior(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        falso = ClienteFalso([RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        datos = {"pregunta": "necesito mas infor", "anterior": "que pasa si repruebo una materia?"}
        r = json.loads(lf.lambda_handler(evento("/preguntar", datos), None)["body"])
        llamada = falso.llamadas[0]
        # Se busca con el tema solo; la instrucción de ampliar va en el prompt.
        self.assertEqual(llamada["input"]["text"], "que pasa si repruebo una materia?")
        prompt = llamada["retrieveAndGenerateConfiguration"]["knowledgeBaseConfiguration"]["generationConfiguration"]["promptTemplate"]["textPromptTemplate"]
        self.assertIn("No repitas lo que ya dijiste", prompt)
        self.assertEqual(r["tema"], "que pasa si repruebo una materia?")

    def test_si_tras_ofrecer_mas_es_seguimiento_y_no_es_listo(self):
        from rag import es_seguimiento
        for texto in ["Sí", "sí, por favor", "claro", "cuéntame más"]:
            self.assertTrue(es_seguimiento(texto), texto)
        for texto in ["No", "no gracias", "entendido"]:
            self.assertFalse(es_seguimiento(texto), texto)
            self.assertIn("Perfecto", charla_breve(texto) or "", texto)

    def test_voz_pide_respuestas_cortas(self):
        self.assertIn("35 palabras", prompt_con_perfil(voz=True))
        self.assertNotIn("35 palabras", prompt_con_perfil())
        self.assertNotIn("No repitas", prompt_con_perfil(voz=True))

    def test_llamada_recorta_en_frases_y_ofrece_mas(self):
        from rag import OFRECER_MAS, recortar_para_llamada
        largo = "Según el Artículo 29, puedes repetir la materia. " + "Esta es otra frase con más detalles del reglamento. " * 8
        corto = recortar_para_llamada(largo)
        self.assertLessEqual(len(corto), 280 + len(OFRECER_MAS) + 1)
        self.assertTrue(corto.startswith("Según el Artículo 29"))
        self.assertTrue(corto.endswith(OFRECER_MAS))
        self.assertEqual(recortar_para_llamada("Corta. Muy corta."), "Corta. Muy corta.")

    def test_cambiar_de_facultad_busca_cambio_de_carrera(self):
        from rag import con_terminos_del_reglamento
        self.assertIn("cambio de carrera", con_terminos_del_reglamento("me puedo cambiar otra facultad"))

    def test_mas_info_sin_nada_nuevo_no_dice_no_encontre(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([{"output": {"text": SIN_INFORMACION}, "citations": []}])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "sí", "anterior": "becas"}), None)["body"])
        self.assertEqual(r["respuesta"], lf.YA_ES_TODO)
        self.assertFalse(r["sinInformacion"])
        self.assertEqual(r["tema"], "becas")

    def test_negativa_con_sesion_se_reintenta_sin_sesion(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        negativa = {"output": {"text": "Sorry, I am unable to assist you with this request."}, "citations": [], "sessionId": "vieja"}
        falso = ClienteFalso([negativa, RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿cómo funcionan las becas?", "sessionId": "vieja"}), None)["body"])
        self.assertEqual(falso.llamadas[0]["sessionId"], "vieja")
        self.assertNotIn("sessionId", falso.llamadas[1])
        self.assertFalse(r["sinInformacion"])
        self.assertEqual(r["sessionId"], "sesion-123")

    def test_sin_informacion_no_devuelve_sesion(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        negativa = {"output": {"text": SIN_INFORMACION}, "citations": [], "sessionId": "s1"}
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([negativa, negativa])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿parqueadero?", "sessionId": "s1"}), None)["body"])
        self.assertTrue(r["sinInformacion"])
        self.assertIsNone(r["sessionId"])

    def test_preguntas_sobre_tomo_no_buscan(self):
        from rag import tipo_de_charla
        for texto in ["hola cómo te llamas", "¿cuál es tu nombre?", "¿quién eres?", "dale, ¿de qué puedes hablar?",
                      "ok, ¿en qué me puedes ayudar?", "¿qué temas sabes?"]:
            self.assertEqual(tipo_de_charla(texto), "quien", texto)
        for texto in ["hola, ¿cómo estás?", "buenas noches tomo, ¿cómo estás?", "¿cómo vas?"]:
            self.assertEqual(tipo_de_charla(texto), "como_estas", texto)
        self.assertTrue(charla_breve("buenas noches, ¿cómo estás?").startswith("¡Buenas noches! Muy bien"))

    def test_cierres_naturales_no_buscan(self):
        from rag import tipo_de_charla
        casos = {
            "no así estoy": "listo",
            "no te preocupes no me expliques más": "listo",
            "no no pasa nada ya podemos dejarlo hasta aquí la conversación": "adios",
            "ya podemos terminar la llamada": "adios",
            "gracias por la información": "gracias",
            "nada más por ahora": "listo",
            "no nada la verdad sí está bien": "listo",
            "no, todo bien": "listo",
        }
        for texto, tipo in casos.items():
            self.assertEqual(tipo_de_charla(texto), tipo, texto)
        for texto in ["no puedo pagar la matrícula", "no entiendo el artículo 29", "quiero terminar la carrera", "no tengo beca", "sí"]:
            self.assertIsNone(tipo_de_charla(texto), texto)

    def test_despedida_avisa_fin_a_la_llamada(self):
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "ya podemos dejarlo hasta aquí"}), None)["body"])
        self.assertTrue(r["fin"])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "hola"}), None)["body"])
        self.assertFalse(r["fin"])

    def test_voz_fallida_se_reintenta_en_modo_texto(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        negativa = {"output": {"text": "Sorry, I am unable to assist you with this request."}, "citations": []}
        falso = ClienteFalso([negativa, RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        lf._clientes["polly"] = type("P", (), {"synthesize_speech": lambda self, **k: (_ for _ in ()).throw(KeyError())})()
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "háblame de la admisión", "voz": True}), None)["body"])
        prompt = lambda i: falso.llamadas[i]["retrieveAndGenerateConfiguration"]["knowledgeBaseConfiguration"]["generationConfiguration"]["promptTemplate"]["textPromptTemplate"]
        self.assertIn("llamada de voz", prompt(0))
        self.assertNotIn("llamada de voz", prompt(1))
        self.assertFalse(r["sinInformacion"])

    def test_mas_info_sin_tema_pregunta_cual(self):
        falso = ClienteFalso([])
        lf._clientes["bedrock-agent-runtime"] = falso
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "más info"}), None)["body"])
        self.assertIn("¿Sobre qué tema", r["respuesta"])
        self.assertEqual(falso.llamadas, [])

    def test_respuesta_devuelve_el_tema(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([RESULTADO_BEDROCK])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?", "anterior": "x"}), None)["body"])
        self.assertEqual(r["tema"], "¿Requisitos?")

    def test_sin_informacion_conserva_el_tema_anterior(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        lf._clientes["bedrock-agent-runtime"] = ClienteFalso([{"output": {"text": SIN_INFORMACION}, "citations": []}])
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Y el parqueadero?", "anterior": "becas"}), None)["body"])
        self.assertEqual(r["tema"], "becas")

    def test_graduacion_se_busca_con_terminos_del_reglamento(self):
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")
        falso = ClienteFalso([RESULTADO_BEDROCK])
        lf._clientes["bedrock-agent-runtime"] = falso
        lf.lambda_handler(evento("/preguntar", {"pregunta": "como es proceso e graduacion?"}), None)
        consulta = falso.llamadas[0]["input"]["text"]
        self.assertTrue(consulta.startswith("como es proceso e graduacion?"))
        self.assertIn("finalización de estudios", consulta)

    def test_frase_generica_de_bedrock_se_traduce(self):
        r = armar_respuesta({"output": {"text": "Sorry, I am unable to assist you with this request."}, "citations": []})
        self.assertTrue(r["sinInformacion"])
        self.assertEqual(r["respuesta"], NO_ENCONTRE)


class Sugerencias(unittest.TestCase):
    def setUp(self):
        os.environ.update(TABLA_SUGERENCIAS="sug", BUCKET_SUGERENCIAS="bucket")
        self.s3, self.ddb = ClienteFalso([]), ClienteFalso([])
        lf._clientes["s3"], lf._clientes["dynamodb"] = self.s3, self.ddb

    def tearDown(self):
        for k in ("TABLA_SUGERENCIAS", "BUCKET_SUGERENCIAS"):
            os.environ.pop(k, None)

    def enviar(self, cuerpo):
        r = lf.lambda_handler(evento("/sugerir", cuerpo), None)
        return r["statusCode"], json.loads(r["body"])

    def test_pdf_va_a_pendientes_y_queda_pendiente(self):
        import base64
        pdf = base64.b64encode(b"%PDF-1.7 contenido").decode()
        codigo, cuerpo = self.enviar({"nombre": "Reglamento de Prácticas", "pdf": pdf, "nombreArchivo": "p.pdf"})
        self.assertEqual(codigo, 200)
        self.assertTrue(self.s3.llamadas[0]["Key"].startswith("pendientes/"))
        self.assertEqual(self.ddb.llamadas[0]["Item"]["estado"], {"S": "pendiente"})

    def test_solo_enlace(self):
        codigo, _ = self.enviar({"nombre": "Reglamento X", "enlace": "https://www.espol.edu.ec/x.pdf"})
        self.assertEqual(codigo, 200)
        self.assertEqual(self.s3.llamadas, [])

    def test_validaciones(self):
        import base64
        self.assertEqual(self.enviar({"enlace": "https://a.ec/x"})[0], 400)  # sin nombre
        self.assertEqual(self.enviar({"nombre": "X"})[0], 400)  # sin pdf ni enlace
        self.assertEqual(self.enviar({"nombre": "X", "enlace": "javascript:alert(1)"})[0], 400)
        self.assertEqual(self.enviar({"nombre": "X", "pdf": base64.b64encode(b"<html>").decode()})[0], 400)
        self.assertEqual(self.enviar({"nombre": "X", "pdf": "no es base64!!"})[0], 400)
        grande = base64.b64encode(b"%PDF" + b"0" * (4 * 1024 * 1024)).decode()
        self.assertEqual(self.enviar({"nombre": "X", "pdf": grande})[0], 413)
        self.assertEqual(self.s3.llamadas, [])


if __name__ == "__main__":
    unittest.main()


class PollyFalso:
    def __init__(self, falla=False):
        self.falla, self.llamadas = falla, []

    def synthesize_speech(self, **parametros):
        self.llamadas.append(parametros)
        if self.falla:
            raise lf.ClientError({"Error": {"Code": "AccessDenied", "Message": "sin permiso"}}, "SynthesizeSpeech")
        import io
        return {"AudioStream": io.BytesIO(b"ID3audio")}


class Voz(unittest.TestCase):
    def setUp(self):
        lf._clientes.clear()
        os.environ.update(KB_ID="kb", MODEL_ARN="arn")

    def test_texto_para_voz(self):
        from rag import texto_para_voz
        t = texto_para_voz("Según el **Art. 35** [1]:\n- Pierdes la beca.\n- Pág. 10 del reglamento\nN° 5 y 50%")
        self.assertNotIn("*", t)
        self.assertNotIn("[1]", t)
        self.assertNotIn("- ", t)
        self.assertIn("artículo 35", t)
        self.assertIn("página 10 del reglamento.", t)
        self.assertIn("número 5", t)
        self.assertIn("50 por ciento", t)
        self.assertIn("no 3 materias", texto_para_voz("Puedes tomar no 3 materias"))

    def test_texto_largo_se_corta_en_una_frase(self):
        from rag import texto_para_voz
        t = texto_para_voz("Una frase corta. " * 200, maximo=100)
        self.assertLessEqual(len(t), 100)
        self.assertTrue(t.endswith("."))

    def test_prompt_de_voz(self):
        from rag import INSTRUCCIONES_VOZ, configuracion_rag
        c = configuracion_rag("kb", "arn", None, voz=True)["knowledgeBaseConfiguration"]["generationConfiguration"]
        self.assertIn(INSTRUCCIONES_VOZ, c["promptTemplate"]["textPromptTemplate"])
        self.assertEqual(c["inferenceConfig"]["textInferenceConfig"]["maxTokens"], 400)
        self.assertNotIn(INSTRUCCIONES_VOZ, prompt_con_perfil(None))

    def test_preguntar_en_llamada_devuelve_audio(self):
        bedrock, polly = ClienteFalso([RESULTADO_BEDROCK]), PollyFalso()
        lf._clientes.update({"bedrock-agent-runtime": bedrock, "polly": polly})
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?", "voz": True}), None)["body"])
        self.assertEqual(r["audio"], "SUQzYXVkaW8=")
        self.assertEqual(len(r["citas"]), 2)
        self.assertIn("llamada de voz", bedrock.llamadas[0]["retrieveAndGenerateConfiguration"]["knowledgeBaseConfiguration"]["generationConfiguration"]["promptTemplate"]["textPromptTemplate"])
        self.assertEqual(polly.llamadas[0]["Engine"], "neural")

    def test_sin_voz_no_llama_a_polly(self):
        polly = PollyFalso()
        lf._clientes.update({"bedrock-agent-runtime": ClienteFalso([RESULTADO_BEDROCK]), "polly": polly})
        r = json.loads(lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?"}), None)["body"])
        self.assertNotIn("audio", r)
        self.assertEqual(polly.llamadas, [])

    def test_si_polly_falla_la_respuesta_igual_llega(self):
        lf._clientes.update({"bedrock-agent-runtime": ClienteFalso([RESULTADO_BEDROCK]), "polly": PollyFalso(falla=True)})
        r = lf.lambda_handler(evento("/preguntar", {"pregunta": "¿Requisitos?", "voz": True}), None)
        self.assertEqual(r["statusCode"], 200)
        self.assertIsNone(json.loads(r["body"])["audio"])

    def test_ruta_voz(self):
        lf._clientes["polly"] = PollyFalso()
        self.assertEqual(lf.lambda_handler(evento("/voz", {"texto": "Hola, soy Tomo."}), None)["statusCode"], 200)
        self.assertEqual(lf.lambda_handler(evento("/voz", {"texto": ""}), None)["statusCode"], 400)
        self.assertEqual(lf.lambda_handler(evento("/voz", {"texto": "a" * 601}), None)["statusCode"], 400)
