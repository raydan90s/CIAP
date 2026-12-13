"""Pruebas de los límites de ráfaga y de la pausa de 20 segundos, con un reloj falso."""

import json
import os
import unittest
from unittest import mock

import test_twilio as tw
from test_lambda import RESULTADO_BEDROCK, evento

import lambda_function as lf
import proteccion as p
from rag import SIN_INFORMACION

NEGATIVA = {"output": {"text": SIN_INFORMACION}, "citations": []}


class Base(tw.Base):
    def setUp(self):
        super().setUp()
        self.ahora = 1_000_000.0
        parche = mock.patch("time.time", lambda: self.ahora)
        parche.start()
        self.addCleanup(parche.stop)

    def web(self, pregunta, ip="1.1.1.1", cliente="nav-1", ruta="/preguntar"):
        ev = evento(ruta, {"pregunta": pregunta, "cliente": cliente, "util": True})
        ev["requestContext"]["http"]["sourceIp"] = ip
        r = lf.lambda_handler(ev, None)
        return r["statusCode"], json.loads(r["body"])

    def wa(self, texto, numero="whatsapp:+593991234567"):
        return lf.lambda_handler(tw.evento("/twilio/whatsapp", {"From": numero, "Body": texto}), None)["body"]


class Rafagas(Base):
    def test_web_bloquea_la_rafaga_solo_a_esa_ip_y_se_recupera(self):
        codigos = [self.web("hola", cliente=f"n{i}")[0] for i in range(12)]
        self.assertEqual(codigos, [200] * 10 + [429] * 2)
        self.assertEqual(self.web("hola", ip="2.2.2.2")[0], 200)
        self.ahora += p.VENTANA
        self.assertEqual(self.web("hola", cliente="otro")[0], 200)

    def test_uso_normal_largo_nunca_se_bloquea(self):
        self.bedrock(*[RESULTADO_BEDROCK] * 400)
        for i in range(400):  # una pregunta cada 3 segundos durante 20 minutos
            codigo, r = self.web(f"¿Requisito {i}?")
            self.assertEqual(codigo, 200)
            self.assertNotIn("pausa", r)
            self.ahora += 3

    def test_whatsapp_avisa_una_vez_y_luego_calla(self):
        self.bedrock(*[RESULTADO_BEDROCK] * 5)
        r = [self.wa(f"¿Requisito {i}?") for i in range(8)]
        self.assertTrue(all("Artículo 12" in x for x in r[:5]))
        self.assertIn("muy rápido", r[5])
        self.assertNotIn("<Message>", r[6] + r[7])

    def test_si_dynamodb_falla_se_responde_igual(self):
        lf._clientes["dynamodb"] = object()
        self.bedrock(RESULTADO_BEDROCK)
        self.assertEqual(self.web("¿Requisitos?")[0], 200)

    def test_no_se_guarda_ip_ni_numero(self):
        self.web("hola", ip="200.10.150.20")
        self.wa("hola")
        guardado = json.dumps(self.ddb.items)
        self.assertNotIn("200.10.150.20", guardado)
        self.assertNotIn("593991234567", guardado)


class Pausa(Base):
    def test_sin_sentido_pausa_20_segundos_sin_gastar_bedrock(self):
        falso = self.bedrock(RESULTADO_BEDROCK)
        self.assertEqual(self.web("asdfgh")[1]["respuesta"], p.NO_ENTENDI)
        self.web("jajajaja")
        self.assertEqual(self.web("????")[1]["pausa"], 20)
        self.ahora += 12
        r = self.web("¿Requisitos?")[1]
        self.assertEqual((r["pausa"], r["enPausa"]), (8, True))
        self.assertEqual(falso.llamadas, [])
        self.ahora += 8
        self.assertEqual(len(self.web("¿Requisitos?")[1]["citas"]), 2)

    def test_la_pausa_no_afecta_a_otro_navegador_de_la_misma_ip(self):
        for t in ("asdfgh", "jajaja", "????"):
            self.web(t)
        self.bedrock(RESULTADO_BEDROCK)
        self.assertNotIn("pausa", self.web("¿Requisitos?", cliente="nav-2")[1])

    def test_cuarta_pregunta_fuera_de_tema(self):
        self.bedrock(*[NEGATIVA] * 4)
        r = [self.web(f"¿Receta de pizza {i}?")[1] for i in range(4)]
        self.assertTrue(all(x["sinInformacion"] and "pausa" not in x for x in r[:3]))
        self.assertEqual(r[3]["pausa"], 20)

    def test_una_buena_respuesta_pone_la_cuenta_en_cero(self):
        self.bedrock(*[NEGATIVA] * 3, RESULTADO_BEDROCK, *[NEGATIVA] * 3)
        for t in ("a1?", "b2?", "c3?", "¿Requisitos?", "d4?", "e5?", "f6?"):
            self.assertNotIn("pausa", self.web(t)[1])

    def test_mensaje_repetido(self):
        r = [self.web("hola")[1] for _ in range(4)]
        self.assertNotIn("pausa", r[2])
        self.assertEqual(r[3]["pausa"], 20)

    def test_errores_de_bedrock_no_cuentan(self):
        self.bedrock(*[lf.ClientError({"Error": {}}, "x") if hasattr(lf.ClientError, "MSG_TEMPLATE") else lf.ClientError()] * 5)
        for _ in range(5):
            self.assertEqual(self.web("¿Requisitos?")[0], 502)

    def test_whatsapp_avisa_y_calla_durante_la_pausa(self):
        self.wa("asdfgh")
        self.wa("jajaja")
        self.assertIn("pausa de 20 segundos", self.wa("🤪🤪"))
        with mock.patch.object(tw.ct, "_escribiendo_en_segundo_plano") as escribiendo:
            self.ahora += 6
            self.assertNotIn("<Message>", self.wa("hola"))
            escribiendo.assert_not_called()
        self.ahora += 20
        self.assertIn("Soy Tomo", self.wa("hola"))

    def test_que_es_sin_sentido(self):
        for t in ("asdfgh", "jajaja", "JAJAJAJ", "????", "🤪", "aaaaa", "asdasd", "kjhsdkfjh", "xd", "jajaja asdf"):
            self.assertTrue(p.es_sin_sentido(t), t)
        for t in ("becas", "sí", "no", "ok", "hola", "holaaaa", "papá", "hoja", "hijo", "sisi", "2020", "35", "FCSH",
                  "FIMCP", "PFC", "LOES", "transcripción", "jajaja qué pasa si repruebo", "asdf becas", "más info"):
            self.assertFalse(p.es_sin_sentido(t), t)


    def test_ninguna_pregunta_de_la_evaluacion_es_sin_sentido(self):
        import csv
        ruta = os.path.join(os.path.dirname(__file__), "..", "..", "evaluacion", "preguntas.csv")
        with open(ruta, encoding="utf-8-sig", newline="") as f:
            filas = list(csv.DictReader(f))
        self.assertTrue(filas)
        for fila in filas:
            self.assertFalse(p.es_sin_sentido(fila["pregunta"]), fila["pregunta"])


if __name__ == "__main__":
    unittest.main()
