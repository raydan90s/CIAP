"""python -m unittest discover -s evaluacion/tests -v  (desde la raíz del repo)"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import evaluar as ev  # noqa: E402


def fila(id_, tipo, pregunta, articulo="", pagina="", continua_de=""):
    return {"id": id_, "tipo": tipo, "pregunta": pregunta, "articulo_esperado": articulo,
            "pagina_esperada": pagina, "continua_de": continua_de}


class Evaluar(unittest.TestCase):
    def test_flujo_completo(self):
        llamadas = []

        def preguntar(pregunta, sesion):
            llamadas.append(sesion)
            if "parqueadero" in pregunta:
                return {"respuesta": "No tengo esa información", "sinInformacion": True, "citas": [], "sessionId": "s2"}
            if "inventa" in pregunta:
                return {"respuesta": "Cuesta 5 dólares", "sinInformacion": False, "citas": [], "sessionId": "s3"}
            return {"respuesta": "Según el Artículo 12...", "sinInformacion": False, "sessionId": "s1",
                    "citas": [{"documento": "rg", "articulo": "12", "pagina": 5, "paginaFin": 6}]}

        filas = [
            fila("1", "normal", "requisitos", articulo="12", pagina="6"),
            fila("2", "seguimiento", "¿y eso?", articulo="13", continua_de="1"),
            fila("3", "trampa", "parqueadero"),
            fila("4", "trampa", "inventa"),
        ]
        r = ev.evaluar(filas, preguntar)
        self.assertEqual([x["resultado"] for x in r], ["aprobada", "no aprobada", "aprobada", "no aprobada"])
        self.assertEqual(llamadas, [None, "s1", None, None], "el seguimiento usa la sesión de la pregunta 1")
        md = ev.resumen_md(r)
        self.assertIn("2/4 aprobadas", md)
        self.assertIn("Alucinaciones en preguntas trampa: **1/2**", md)

    def test_error_de_api(self):
        r = ev.evaluar([fila("1", "normal", "x")], lambda p, s: {"error": "HTTP 502"})
        self.assertEqual(r[0]["resultado"], "no aprobada")


if __name__ == "__main__":
    unittest.main()
