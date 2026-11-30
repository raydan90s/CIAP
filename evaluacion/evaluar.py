"""Evalúa el chatbot con la tabla de preguntas y genera el reporte de resultados.

Uso (solo librería estándar de Python):
    python evaluacion/evaluar.py --api https://XXXX.execute-api.us-east-1.amazonaws.com

Lee evaluacion/preguntas.csv y escribe:
    evaluacion/resultados/resultados.csv   (una fila por pregunta)
    evaluacion/resultados/resultados.md    (resumen para el README y las diapositivas)

Tipos de pregunta (columna "tipo"):
    normal       -> debe responder y citar el artículo/página esperados
    seguimiento  -> igual que normal, pero usa la sesión de la pregunta "continua_de"
    trampa       -> no está en los reglamentos: debe decir que no tiene la información
    trampa_falsa -> pregunta por algo inexistente (p. ej. un artículo que no existe): igual que trampa
"""

import argparse
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).parent
TIPOS_TRAMPA = {"trampa", "trampa_falsa"}

if hasattr(sys.stdout, "reconfigure"):  # emojis en la consola de Windows (cp1252)
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")



def cliente_http(api):
    url = api.rstrip("/") + "/preguntar"

    def preguntar(pregunta, session_id=None):
        cuerpo = json.dumps({"pregunta": pregunta, "sessionId": session_id}).encode("utf-8")
        req = urllib.request.Request(url, data=cuerpo, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return {"error": f"HTTP {e.code}: {e.read().decode('utf-8', 'ignore')[:200]}"}
        except (urllib.error.URLError, TimeoutError) as e:
            return {"error": str(e)}

    return preguntar


def cita_coincide(citas, articulo, pagina):
    for c in citas:
        ok_art = not articulo or str(c.get("articulo") or "").split()[0:1] == [articulo.strip()]
        inicio, fin = c.get("pagina"), c.get("paginaFin") or c.get("pagina")
        ok_pag = not pagina or (inicio is not None and inicio <= int(pagina) <= (fin or inicio))
        if ok_art and ok_pag:
            return True
    return False


def juzgar(fila, r):
    if "error" in r:
        return False, "error", r["error"]
    citas = r.get("citas") or []
    if fila["tipo"] in TIPOS_TRAMPA:
        ok = bool(r.get("sinInformacion"))
        return ok, "n/a", "" if ok else "Respondió algo que debía rechazar"
    if r.get("sinInformacion"):
        return False, "no", "Dijo que no tenía la información"
    if not citas:
        return False, "no", "Respondió sin citar fuentes"
    correcta = cita_coincide(citas, fila.get("articulo_esperado", ""), fila.get("pagina_esperada", ""))
    return correcta, "sí" if correcta else "no", "" if correcta else "Citó otro artículo/página"


def evaluar(filas, preguntar, pausa=0.0):
    sesiones, resultados = {}, []
    for fila in filas:
        sesion = sesiones.get(fila.get("continua_de", "").strip()) if fila.get("continua_de") else None
        inicio = time.time()
        r = preguntar(fila["pregunta"], sesion)
        ms = int((time.time() - inicio) * 1000)
        if r.get("sessionId"):
            sesiones[fila["id"]] = r["sessionId"]
        aprobada, cita_ok, motivo = juzgar(fila, r)
        citas = r.get("citas") or []
        resultados.append({
            **fila,
            "respuesta_chatbot": (r.get("respuesta") or r.get("error") or "").replace("\n", " ")[:500],
            "citas_chatbot": "; ".join(
                f"{c.get('documento')} art. {c.get('articulo') or '-'} pág. {c.get('pagina') or '-'}" for c in citas
            ),
            "cita_correcta": cita_ok,
            "resultado": "aprobada" if aprobada else "no aprobada",
            "motivo": motivo,
            "ms": ms,
        })
        print(f"{'✅' if aprobada else '❌'} [{fila['tipo']}] {fila['pregunta'][:70]}  ({ms} ms) {motivo}")
        if pausa:
            time.sleep(pausa)
    return resultados


def resumen_md(resultados):
    total = len(resultados)
    ok = sum(r["resultado"] == "aprobada" for r in resultados)
    lineas = [
        "# Resultados de la evaluación",
        "",
        f"Fecha: {time.strftime('%Y-%m-%d %H:%M')}",
        "",
        f"**{ok}/{total} aprobadas ({(ok / total * 100 if total else 0):.0f} %)**",
        "",
        "| Tipo | Aprobadas | Total |",
        "|---|---|---|",
    ]
    for tipo in ["normal", "seguimiento", "trampa", "trampa_falsa"]:
        grupo = [r for r in resultados if r["tipo"] == tipo]
        if grupo:
            lineas.append(f"| {tipo} | {sum(r['resultado'] == 'aprobada' for r in grupo)} | {len(grupo)} |")
    trampas = [r for r in resultados if r["tipo"] in TIPOS_TRAMPA]
    if trampas:
        inventadas = sum(r["resultado"] != "aprobada" for r in trampas)
        lineas += ["", f"Alucinaciones en preguntas trampa: **{inventadas}/{len(trampas)}**"]
    lineas += ["", "| # | Tipo | Pregunta | Citas del chatbot | Resultado |", "|---|---|---|---|---|"]
    for r in resultados:
        pregunta = r["pregunta"].replace("|", "\\|")
        lineas.append(f"| {r['id']} | {r['tipo']} | {pregunta} | {r['citas_chatbot'] or '-'} | "
                      f"{'✅' if r['resultado'] == 'aprobada' else '❌ ' + r['motivo']} |")
    return "\n".join(lineas) + "\n"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--api", required=True, help="Invoke URL de API Gateway (sin /preguntar)")
    p.add_argument("--csv", type=Path, default=AQUI / "preguntas.csv")
    p.add_argument("--salida", type=Path, default=AQUI / "resultados")
    p.add_argument("--pausa", type=float, default=0.5, help="segundos entre preguntas (cuida el límite de la API)")
    args = p.parse_args(argv)

    with args.csv.open(encoding="utf-8-sig", newline="") as f:
        filas = [f for f in csv.DictReader(f) if f.get("pregunta", "").strip()]
    resultados = evaluar(filas, cliente_http(args.api), args.pausa)

    args.salida.mkdir(parents=True, exist_ok=True)
    with (args.salida / "resultados.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(resultados[0].keys()))
        w.writeheader()
        w.writerows(resultados)
    (args.salida / "resultados.md").write_text(resumen_md(resultados), encoding="utf-8")
    ok = sum(r["resultado"] == "aprobada" for r in resultados)
    print(f"\n{ok}/{len(resultados)} aprobadas -> {args.salida}")
    return 0 if ok == len(resultados) else 1


if __name__ == "__main__":
    sys.exit(main())
