"""Configuración de Bedrock y transformación de la respuesta para el frontend.

Sin dependencias de AWS: todo aquí se puede probar localmente.
"""

import re

# "[Reglamento de Grado · Artículo 36 · pág. 10 · Sección]": encabezado que la
# ingesta pone en cada fragmento. Algunos modelos lo copian en la respuesta.
ENCABEZADO = re.compile(r"\s*\[[^\[\]]*·\s*(?:Art[íi]culo|Disposici[óo]n)[^\[\]]*\]")
ARTICULO_MENCIONADO = re.compile(r"Art[íi]culo\s+(\d+(?:\.\d+)?)", re.IGNORECASE)

SIN_INFORMACION = "No tengo esa información en los reglamentos disponibles."

PROMPT = """Eres el asistente de reglamentos de la ESPOL. Respondes preguntas de estudiantes.

Reglas obligatorias:
1. Usa SOLO la información de los resultados de búsqueda que aparecen abajo.
2. Si la respuesta no está en esos resultados, responde exactamente:
   "No tengo esa información en los reglamentos disponibles."
3. No inventes artículos, páginas, fechas, plazos, montos ni requisitos.
4. Cada fragmento empieza con una línea entre corchetes que indica el documento y el
   artículo, por ejemplo [Reglamento de Grado · Artículo 12 · pág. 5]. Cuando uses un
   fragmento, menciona su artículo en la respuesta (por ejemplo: "Según el Artículo 12...").
   NUNCA copies esa línea entre corchetes en tu respuesta: las citas se agregan solas.
5. Si la pregunta es ambigua, responde lo que dicen los reglamentos y aclara qué falta.
6. Responde en español, de forma clara y breve. Usa viñetas cuando enumeres requisitos.

Resultados de búsqueda:
$search_results$

$output_format_instructions$"""

NUMERO_DE_RESULTADOS = 6
# Ajuste para PDFs subidos sin dividir: si las citas salen con una página menos
# que el PDF real, poner 1 (el analizador de Bedrock puede numerar desde 0).
BASE_PAGINA = 0
MAX_TOKENS = 900


def configuracion_rag(kb_id, model_arn):
    return {
        "type": "KNOWLEDGE_BASE",
        "knowledgeBaseConfiguration": {
            "knowledgeBaseId": kb_id,
            "modelArn": model_arn,
            "retrievalConfiguration": {
                "vectorSearchConfiguration": {"numberOfResults": NUMERO_DE_RESULTADOS}
            },
            "generationConfiguration": {
                "promptTemplate": {"textPromptTemplate": PROMPT},
                "inferenceConfig": {
                    "textInferenceConfig": {"maxTokens": MAX_TOKENS, "temperature": 0}
                },
            },
        },
    }


def a_entero(valor):
    """Bedrock devuelve números como float, str o lista según el origen."""
    if isinstance(valor, list):
        valor = valor[0] if valor else None
    if valor is None or valor == "":
        return None
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return None


def limpiar_texto(texto):
    """Quita el encabezado [Documento · Artículo N · pág. X] del inicio del fragmento.
    Bedrock a veces une el encabezado y el texto en una sola línea al cortar."""
    return re.sub(r"^\s*\[[^\[\]\n]*\]\s*", "", texto or "").strip()


def fuente_desde_referencia(ref):
    meta = ref.get("metadata") or {}
    uri = ((ref.get("location") or {}).get("s3Location") or {}).get("uri", "")
    archivo_s3 = uri.rsplit("/", 1)[-1]
    base_s3 = archivo_s3.rsplit(".", 1)[0]

    documento = meta.get("documento") or base_s3
    if meta.get("archivo_pdf"):
        archivo_pdf = meta["archivo_pdf"]
    elif archivo_s3.lower().endswith(".pdf"):
        archivo_pdf = archivo_s3
    else:
        archivo_pdf = f"{documento}.pdf"

    pagina = a_entero(meta.get("pagina_inicio"))
    if pagina is None:
        pagina = a_entero(meta.get("x-amz-bedrock-kb-document-page-number"))
        if pagina is not None:
            pagina += BASE_PAGINA

    articulo = meta.get("articulo")
    return {
        "documento": documento,
        "titulo": meta.get("titulo_documento") or documento.replace("-", " ").capitalize(),
        "archivo": archivo_pdf,
        "articulo": str(articulo) if articulo not in (None, "") else None,
        "pagina": pagina,
        "paginaFin": a_entero(meta.get("pagina_fin")),
        "texto": limpiar_texto((ref.get("content") or {}).get("text", "")),
    }


def armar_respuesta(resultado):
    """Convierte la salida de retrieve_and_generate en lo que pinta el frontend.

    - citas: fuentes únicas, numeradas desde 1.
    - segmentos: el texto de la respuesta partido en trozos, cada uno con los
      números de las fuentes que lo respaldan (para poner [1] [2] en línea).
    """
    texto = ((resultado.get("output") or {}).get("text") or "").strip()
    citas, indice_por_clave, segmentos = [], {}, []
    cursor = 0

    for cita in resultado.get("citations") or []:
        ids = []
        for ref in cita.get("retrievedReferences") or []:
            fuente = fuente_desde_referencia(ref)
            clave = (fuente["archivo"], fuente["articulo"], fuente["pagina"], fuente["texto"][:80])
            if clave not in indice_por_clave:
                citas.append({"id": len(citas) + 1, **fuente})
                indice_por_clave[clave] = len(citas)
            if indice_por_clave[clave] not in ids:
                ids.append(indice_por_clave[clave])

        parte = (
            ((cita.get("generatedResponsePart") or {}).get("textResponsePart") or {}).get("text")
            or ""
        ).strip()
        if not parte:
            continue
        posicion = texto.find(parte, cursor)
        if posicion == -1:
            continue
        if posicion > cursor:
            segmentos.append({"texto": texto[cursor:posicion], "fuentes": []})
        segmentos.append({"texto": parte, "fuentes": ids})
        cursor = posicion + len(parte)

    if cursor < len(texto):
        segmentos.append({"texto": texto[cursor:], "fuentes": []})

    sin_informacion = SIN_INFORMACION.lower().rstrip(".") in texto.lower()
    if sin_informacion:
        citas, segmentos = [], [{"texto": texto, "fuentes": []}]
    segmentos = [{**s, "texto": quitar_encabezados(s["texto"])} for s in segmentos]
    return {
        "respuesta": quitar_encabezados(texto),
        "sinInformacion": sin_informacion,
        "segmentos": [s for s in segmentos if s["texto"]],
        "citas": citas,
        "sessionId": resultado.get("sessionId"),
    }


def quitar_encabezados(texto):
    """Quita los [Documento · Artículo N · pág. X] que el modelo haya copiado."""
    return ENCABEZADO.sub("", texto or "")


def necesita_citas_de_respaldo(respuesta):
    """La respuesta afirma algo y nombra artículos, pero Bedrock no devolvió citas."""
    return (
        not respuesta["sinInformacion"]
        and not respuesta["citas"]
        and bool(ARTICULO_MENCIONADO.search(respuesta["respuesta"]))
    )


def completar_citas(respuesta, resultados_busqueda):
    """Red de seguridad: arma las citas con los fragmentos de una búsqueda (retrieve)
    cuyo artículo aparece mencionado en la respuesta. Nunca agrega un artículo que
    la respuesta no nombra, para no inventar respaldo."""
    mencionados = {m.group(1) for m in ARTICULO_MENCIONADO.finditer(respuesta["respuesta"])}
    citas, vistos = [], set()
    for ref in resultados_busqueda:
        fuente = fuente_desde_referencia(ref)
        clave = (fuente["archivo"], fuente["articulo"])
        if fuente["articulo"] in mencionados and clave not in vistos:
            vistos.add(clave)
            citas.append({"id": len(citas) + 1, **fuente})
    if not citas:
        return respuesta
    ids = [c["id"] for c in citas]
    return {**respuesta, "citas": citas, "segmentos": [{"texto": respuesta["respuesta"], "fuentes": ids}]}
