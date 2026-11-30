"""Prueba del divisor con un PDF sintético. Ejecutar desde la raíz del repo:

    python -m unittest discover -s ingesta/tests -v
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import dividir_articulos as d  # noqa: E402

PAGINAS = [
    "ESCUELA SUPERIOR POLITÉCNICA DEL LITORAL\nREGLAMENTO DE PRUEBA\nCONSIDERANDO:\nQue el texto es de prueba para el divisor de artículos.\n1",
    "ESCUELA SUPERIOR POLITÉCNICA DEL LITORAL\nArtículo 1.- Objeto. Este reglamento regula\nel proceso de prueba.\nArt. 2.- Requisitos. Son requisitos:\na) Aprobar las materias;\nb) Tener suficiencia de inglés.\n2",
    "ESCUELA SUPERIOR POLITÉCNICA DEL LITORAL\ncontinuación del artículo dos que sigue\nen esta página.\nARTÍCULO 4: Plazos. El plazo es de prueba.\n3",
    "ESCUELA SUPERIOR POLITÉCNICA DEL LITORAL\nDISPOSICIÓN TRANSITORIA PRIMERA\nTexto transitorio de prueba.\n4",
]


def crear_pdf(ruta):
    import pymupdf

    doc = pymupdf.open()
    for texto in PAGINAS:
        pagina = doc.new_page()
        pagina.insert_text((50, 72), texto, fontsize=10)
    doc.save(ruta)


class Dividir(unittest.TestCase):
    def test_pdf_sintetico(self):
        with tempfile.TemporaryDirectory() as tmp:
            pdf = Path(tmp) / "Reglamento de Prueba.pdf"
            crear_pdf(pdf)
            salida = Path(tmp) / "salida"
            d.main([str(pdf), "--titulo", "Reglamento de Prueba", "--salida", str(salida)])

            carpeta = salida / "reglamento-de-prueba"
            nombres = sorted(p.name for p in carpeta.glob("*.txt"))
            self.assertEqual(
                nombres,
                ["art-001.txt", "art-002.txt", "art-004.txt", "disposicion-transitoria-primera.txt", "preambulo.txt"],
            )

            art2 = (carpeta / "art-002.txt").read_text(encoding="utf-8")
            self.assertTrue(art2.startswith("[Reglamento de Prueba · Artículo 2 · págs. 2-3]"))
            self.assertIn("a) Aprobar las materias;", art2)
            self.assertIn("continuación del artículo dos", art2)
            self.assertNotIn("POLITÉCNICA", art2, "el membrete repetido se elimina")

            meta = json.loads((carpeta / "art-002.txt.metadata.json").read_text(encoding="utf-8"))["metadataAttributes"]
            self.assertEqual(meta["articulo"], "2")
            self.assertEqual((meta["pagina_inicio"], meta["pagina_fin"]), (2, 3))
            self.assertEqual(meta["archivo_pdf"], "reglamento-de-prueba.pdf")

    def test_patron_articulo(self):
        for linea, numero in [("Artículo 12.- Texto", "12"), ("Art. 7.", "7"), ("ARTICULO 30: x", "30"), ("Artículo 5 bis.- x", "5")]:
            self.assertEqual(d.PATRON_ARTICULO.match(linea).group(1), numero, linea)
        self.assertIsNone(d.PATRON_ARTICULO.match("según el artículo 12 de la ley"))
        self.assertIsNone(d.PATRON_ARTICULO.match("artículo 30 de la Ley Orgánica"))

    def test_referencia_a_articulo_anterior_no_corta(self):
        texto = "Artículo 4.- Texto.\nArtículo 2.- citado como referencia.\nArtículo 5.- Otro."
        unidades = d.dividir([(1, texto)])
        self.assertEqual([u["articulo"] for u in unidades], ["4", "5"])


if __name__ == "__main__":
    unittest.main()
