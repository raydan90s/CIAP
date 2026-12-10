"""Divide un reglamento en PDF en un archivo por artículo, con metadatos para Bedrock.

Por qué: con el PDF entero, Bedrock corta el texto en pedazos de N tokens y un
artículo puede quedar partido, o el pedazo puede no incluir "Artículo 12". El
proyecto exige citar documento, ARTÍCULO y página. Al subir un archivo por
artículo con su .metadata.json, cada cita trae esos datos de forma garantizada.

Uso:
    pip install -r ingesta/requirements.txt
    python ingesta/dividir_articulos.py reglamentos/reglamento-de-grado.pdf \
        --titulo "Reglamento de Grado de la ESPOL"

Salida (en ingesta/salida/<documento>/):
    art-012.txt                 -> "[Reglamento de Grado · Artículo 12 · pág. 5]\\nArtículo 12.- ..."
    art-012.txt.metadata.json   -> {"metadataAttributes": {"articulo": "12", "pagina_inicio": 5, ...}}

Luego se sube la carpeta salida/<documento>/ al bucket S3 y se sincroniza la KB.
"""

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

# "Artículo 12.-", "Art. 12.", "ARTÍCULO 12:", "Artículo 12 bis.-", "Artículo 61.1.-" al inicio de línea.
# Exige la puntuación del encabezado para no confundirlo con una referencia
# como "artículo 30 de la Ley..." que quedó al inicio de una línea.
PATRON_ARTICULO = re.compile(
    r"^\s*(?:art[íi]culo|art\.)\s*(\d+)(?:\.(\d+))?\s*[ºo°]?\s*((?:bis|ter|quater)\b)?\s*[.\-–:]",
    re.IGNORECASE,
)
# Disposiciones generales, transitorias, finales y derogatorias.
PATRON_DISPOSICION = re.compile(
    r"^\s*(disposici[óo]n(?:es)?\s+(?:general(?:es)?|transitoria(?:s)?|final(?:es)?|derogatoria(?:s)?)"
    r"(?:\s+(?:primera|segunda|tercera|cuarta|quinta|sexta|s[ée]ptima|octava|novena|d[ée]cima|\w+))?)",
    re.IGNORECASE,
)
# Encabezados de estructura en MAYÚSCULAS: "CAPÍTULO 3 FINALIZACIÓN DE ESTUDIOS",
# "TÍTULO 3 VINCULACIÓN CAPÍTULO 1 ...", y con números romanos: "CAPÍTULO XVI" (Becas).
# Se distingue de "título" en minúsculas dentro del texto porque es sensible a mayúsculas.
PATRON_SECCION = re.compile(r"^(?:CAP[ÍI]TULO|T[ÍI]TULO)\s+(?:\d+|[IVXLC]+)\b")


def nombre_seccion(linea):
    """"TÍTULO 3 VINCULACIÓN CAPÍTULO 1 VINCULACIÓN CON LA SOCIEDAD" -> "Vinculación con la sociedad"."""
    resto = re.split(r"(?:CAP[ÍI]TULO|T[ÍI]TULO)\s+(?:\d+|[IVXLC]+)\b\s*", linea)[-1].strip(" .-–")
    return resto.capitalize() if resto else None


# Un artículo con más texto que esto se parte en varias piezas (la KB igual lo
# vuelve a cortar, pero así los metadatos de página quedan más precisos).
MAX_CARACTERES = 6000

if hasattr(sys.stdout, "reconfigure"):  # emojis en la consola de Windows (cp1252)
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")



def nombre_seguro(texto):
    texto = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", texto.lower()).strip("-")


def leer_paginas(ruta_pdf):
    """Devuelve [(numero_de_pagina_desde_1, texto), ...]."""
    try:
        import pymupdf
    except ImportError:
        try:
            import fitz as pymupdf  # versiones antiguas
        except ImportError:
            sys.exit("Falta PyMuPDF: pip install -r ingesta/requirements.txt")
    with pymupdf.open(ruta_pdf) as doc:
        return [(i + 1, pagina.get_text("text")) for i, pagina in enumerate(doc)]


def limpiar_linea(linea):
    return re.sub(r"[ \t]+", " ", linea).strip()


def forma(linea):
    """La línea con los números cambiados por #: "Página 2 de 22" y "Página 3 de 22" son el mismo pie."""
    return re.sub(r"\d+", "#", linea)


def es_ruido(linea, repetidas):
    """Encabezados y pies de página que se repiten en todas las hojas, o números de página."""
    if PATRON_ARTICULO.match(linea) or PATRON_DISPOSICION.match(linea):
        return False  # "Artículo #.-" puede repetir forma en cada hoja y nunca es ruido
    return not linea or forma(linea) in repetidas or re.fullmatch(r"(p[áa]g(ina)?\.?\s*)?\d+(\s*(de|/)\s*\d+)?", linea, re.I)


def lineas_repetidas(paginas):
    """Líneas que aparecen en más del 60 % de las páginas (membretes, pies)."""
    from collections import Counter

    conteo = Counter()
    for _, texto in paginas:
        conteo.update({forma(limpiar_linea(l)) for l in texto.splitlines() if limpiar_linea(l)})
    umbral = max(3, int(len(paginas) * 0.6))
    return {linea for linea, n in conteo.items() if n >= umbral and len(linea) < 120}


def dividir(paginas):
    """Agrupa las líneas en unidades: preámbulo, artículos y disposiciones."""
    repetidas = lineas_repetidas(paginas)
    unidades = []
    ultimo_articulo = 0
    seccion = None
    en_encabezado = False
    actual = {"seccion": None, "tipo": "preambulo", "clave": "preambulo", "articulo": None, "pagina_inicio": 1, "pagina_fin": 1, "lineas": []}

    for numero, texto in paginas:
        for cruda in texto.splitlines():
            linea = limpiar_linea(cruda)
            if es_ruido(linea, repetidas):
                continue
            if PATRON_SECCION.match(linea):
                seccion = nombre_seccion(linea)
                en_encabezado = True
                continue
            if en_encabezado and linea.isupper() and not PATRON_ARTICULO.match(linea):
                # El nombre del capítulo puede venir en las líneas siguientes, en mayúsculas.
                seccion = f"{seccion} {linea.lower()}" if seccion else linea.capitalize()
                continue
            en_encabezado = False
            m_art = PATRON_ARTICULO.match(linea)
            if m_art and int(m_art.group(1)) < ultimo_articulo:
                m_art = None  # número menor que el anterior: es una referencia, no un encabezado
            m_dis = None if m_art else PATRON_DISPOSICION.match(linea)
            if m_art or m_dis:
                if actual["lineas"]:
                    unidades.append(actual)
                if m_art:
                    numero_art, sub, extra = m_art.group(1), m_art.group(2), (m_art.group(3) or "").lower()
                    ultimo_articulo = int(numero_art)
                    articulo = numero_art + (f".{sub}" if sub else "") + (f" {extra}" if extra else "")
                    clave = f"art-{int(numero_art):03d}" + (f".{sub}" if sub else "") + (f"-{extra}" if extra else "")
                    actual = {"tipo": "articulo", "clave": clave, "articulo": articulo}
                else:
                    nombre = re.sub(r"\s+", " ", m_dis.group(1)).strip()
                    actual = {"tipo": "disposicion", "clave": nombre_seguro(nombre), "articulo": nombre.capitalize()}
                actual.update({"seccion": seccion, "pagina_inicio": numero, "pagina_fin": numero, "lineas": []})
            actual["lineas"].append(linea)
            actual["pagina_fin"] = numero
    if actual["lineas"]:
        unidades.append(actual)
    return unidades


def unir_lineas(lineas):
    """Une líneas cortadas a mitad de oración y conserva los párrafos y viñetas."""
    salida = []
    for linea in lineas:
        if salida and not re.search(r"[.:;]$", salida[-1]) and not re.match(r"^([a-zñ]\)|\d+\.|[-•–])\s", linea):
            if salida[-1].endswith("-"):
                salida[-1] = salida[-1][:-1] + linea
            else:
                salida[-1] += " " + linea
        else:
            salida.append(linea)
    return "\n".join(salida)


def piezas(texto):
    if len(texto) <= MAX_CARACTERES:
        return [texto]
    partes, actual = [], ""
    for parrafo in texto.split("\n"):
        if actual and len(actual) + len(parrafo) > MAX_CARACTERES:
            partes.append(actual)
            actual = ""
        actual += ("\n" if actual else "") + parrafo
    return partes + ([actual] if actual else [])


def etiqueta_paginas(u):
    if u["pagina_inicio"] == u["pagina_fin"]:
        return f"pág. {u['pagina_inicio']}"
    return f"págs. {u['pagina_inicio']}-{u['pagina_fin']}"


def escribir(unidades, carpeta, documento, titulo, archivo_pdf):
    carpeta.mkdir(parents=True, exist_ok=True)
    for viejo in carpeta.glob("*.txt*"):
        viejo.unlink()

    claves_usadas, escritos = {}, 0
    titulo_corto = re.sub(r"\s+de la ESPOL$", "", titulo, flags=re.I)
    for u in unidades:
        texto = unir_lineas(u["lineas"])
        if len(texto) < 40 and u["tipo"] == "preambulo":
            continue
        # Un mismo número puede aparecer dos veces (p. ej. una referencia "Art. 5"
        # al inicio de una línea). Se conservan ambos con sufijo.
        n = claves_usadas.get(u["clave"], 0)
        claves_usadas[u["clave"]] = n + 1
        clave = u["clave"] + (f"-{n + 1}" if n else "")

        nombre_unidad = f"Artículo {u['articulo']}" if u["tipo"] == "articulo" else (u["articulo"] or "Preámbulo")
        lista = piezas(texto)
        for i, pieza in enumerate(lista, start=1):
            sufijo = f"-p{i}" if len(lista) > 1 else ""
            partes = [titulo_corto, nombre_unidad, etiqueta_paginas(u)] + ([u["seccion"]] if u.get("seccion") else [])
            encabezado = f"[{' · '.join(partes)}]"
            ruta = carpeta / f"{clave}{sufijo}.txt"
            ruta.write_text(f"{encabezado}\n{pieza}\n", encoding="utf-8")
            metadatos = {
                "documento": documento,
                "titulo_documento": titulo,
                "archivo_pdf": archivo_pdf,
                "tipo": u["tipo"],
                "pagina_inicio": u["pagina_inicio"],
                "pagina_fin": u["pagina_fin"],
                **({"seccion": u["seccion"]} if u.get("seccion") else {}),
            }
            if u["articulo"]:
                metadatos["articulo"] = u["articulo"]
            (carpeta / f"{ruta.name}.metadata.json").write_text(
                json.dumps({"metadataAttributes": metadatos}, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            escritos += 1
    return escritos


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pdf", type=Path)
    p.add_argument("--titulo", help="Nombre del reglamento que verá el usuario")
    p.add_argument("--salida", type=Path, default=Path(__file__).parent / "salida")
    args = p.parse_args(argv)

    if not args.pdf.exists():
        sys.exit(f"No existe {args.pdf}")
    documento = nombre_seguro(args.pdf.stem)
    archivo_pdf = f"{documento}.pdf"
    titulo = args.titulo or args.pdf.stem.replace("-", " ").replace("_", " ").title()

    paginas = leer_paginas(args.pdf)
    total = sum(len(t.strip()) for _, t in paginas)
    if total < 200 * max(1, len(paginas) // 4):
        print("⚠️  El PDF casi no tiene texto seleccionable: parece un escaneo. Pásalo por OCR primero.")

    unidades = dividir(paginas)
    articulos = [u for u in unidades if u["tipo"] == "articulo"]
    carpeta = args.salida / documento
    escritos = escribir(unidades, carpeta, documento, titulo, archivo_pdf)

    print(f"📄 {args.pdf.name}: {len(paginas)} páginas")
    print(f"✂️  {len(articulos)} artículos, {len(unidades) - len(articulos)} otras secciones -> {escritos} archivos")
    numeros = sorted({int(re.match(r"\d+", u["articulo"]).group()) for u in articulos})
    if numeros:
        faltan = sorted(set(range(numeros[0], numeros[-1] + 1)) - set(numeros))
        print(f"🔢 Artículos {numeros[0]}–{numeros[-1]}" + (f"  ⚠️ faltan: {faltan}" if faltan else "  ✅ sin huecos"))
    print(f"📁 {carpeta}")
    print(f"👉 Sube esa carpeta a s3://<tu-bucket>/{documento}/ , copia el PDF a frontend/public/reglamentos/{archivo_pdf} y pulsa Sync en la KB.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
