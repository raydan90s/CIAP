"""Revisa los documentos que la gente sugirió con el "+" de la Biblioteca.

Nada entra a la Knowledge Base sin que alguien del equipo lo apruebe aquí. Las
sugerencias viven en DynamoDB (estado "pendiente") y, si traían PDF, en
s3://<bucket>/pendientes/, una carpeta que la KB no lee.

Uso (con tu usuario IAM, `aws login`):
    python ingesta/revisar_sugerencias.py listar
    python ingesta/revisar_sugerencias.py descargar <id>
    python ingesta/revisar_sugerencias.py aprobar <id> --documento reglamento-de-practicas \\
        --titulo "Reglamento de Prácticas Preprofesionales" [--pdf ruta.pdf]
    python ingesta/revisar_sugerencias.py rechazar <id>

"aprobar" hace todo el camino:
  1. divide el PDF en un archivo por artículo (dividir_articulos.py),
  2. lo sube a s3://<bucket>/<documento>/,
  3. da permiso de lectura a la KB sobre esa carpeta,
  4. crea el data source (uno por carpeta) y lo sincroniza,
  5. copia el PDF a frontend/public/reglamentos/ y marca la sugerencia como aprobada.
Al final imprime la línea que hay que agregar en frontend/src/lib/reglamentos.js.

Si la sugerencia solo traía un enlace, descarga el PDF en el navegador y pásalo con --pdf.
"""

import argparse
import json
import re
import shutil
import sys
import time
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).parent))
import dividir_articulos  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

REGION = "us-east-1"
TABLA = "sugerencias-reglamentos-grupo10"
BUCKET = "grupo10-reglamentos-pdf-isaac"
KB_ID = "5JVKQP5UAU"
RAIZ = Path(__file__).resolve().parent.parent
DESCARGAS = RAIZ / "material" / "descargas" / "sugerencias"  # material/ está en .gitignore
SALIDA = Path(__file__).parent / "salida"
PUBLICO = RAIZ / "frontend" / "public" / "reglamentos"
DOCUMENTO_VALIDO = re.compile(r"^reglamento-[a-z0-9-]{3,60}$")

sesion = boto3.Session(region_name=REGION)


def valor(item, campo):
    v = item.get(campo) or {}
    return v.get("S") or v.get("N") or ""


def leer(id_):
    item = sesion.client("dynamodb").get_item(TableName=TABLA, Key={"id": {"S": id_}}).get("Item")
    if not item:
        sys.exit(f"No existe la sugerencia {id_}")
    return item


def marcar(id_, estado, **extra):
    nombres = {"#e": "estado"}
    valores = {":e": {"S": estado}, ":r": {"S": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}}
    expresion = "SET #e = :e, revisada = :r"
    for k, v in extra.items():
        expresion += f", {k} = :{k}"
        valores[f":{k}"] = {"S": v}
    sesion.client("dynamodb").update_item(
        TableName=TABLA, Key={"id": {"S": id_}}, UpdateExpression=expresion,
        ExpressionAttributeNames=nombres, ExpressionAttributeValues=valores,
    )


def listar(args):
    items = sesion.client("dynamodb").scan(TableName=TABLA).get("Items", [])
    items = [i for i in items if args.todas or valor(i, "estado") == "pendiente"]
    if not items:
        print("No hay sugerencias pendientes. 🎉")
        return
    for i in sorted(items, key=lambda i: valor(i, "fecha")):
        print(f"\n{valor(i, 'id')}  [{valor(i, 'estado')}]  {valor(i, 'fecha')}")
        print(f"  📄 {valor(i, 'nombre')}")
        if valor(i, "enlace"):
            print(f"  🔗 {valor(i, 'enlace')}")
        if valor(i, "archivo"):
            print(f"  📎 {valor(i, 'nombreArchivo')} ({int(valor(i, 'bytes') or 0) // 1024} KB) -> s3://{BUCKET}/{valor(i, 'archivo')}")
        if valor(i, "comentario"):
            print(f"  💬 {valor(i, 'comentario')}")


def descargar(args, destino=None):
    item = leer(args.id)
    clave = valor(item, "archivo")
    if not clave:
        sys.exit("Esta sugerencia no trae PDF; ábrela con su enlace:\n  " + valor(item, "enlace"))
    destino = destino or DESCARGAS / f"{args.id}.pdf"
    destino.parent.mkdir(parents=True, exist_ok=True)
    sesion.client("s3").download_file(BUCKET, clave, str(destino))
    print(f"⬇️  {destino}  (revísalo antes de aprobar: ¿es oficial y está vigente?)")
    return destino


def permitir_lectura_kb(documento):
    """Agrega s3://<bucket>/<documento>/* a la política S3 del rol de la KB, si no está."""
    iam = sesion.client("iam")
    rol = sesion.client("bedrock-agent").get_knowledge_base(knowledgeBaseId=KB_ID)["knowledgeBase"]["roleArn"].split("/")[-1]
    recurso = f"arn:aws:s3:::{BUCKET}/{documento}/*"
    for pol in iam.list_attached_role_policies(RoleName=rol)["AttachedPolicies"]:
        arn = pol["PolicyArn"]
        version = iam.get_policy(PolicyArn=arn)["Policy"]["DefaultVersionId"]
        doc = iam.get_policy_version(PolicyArn=arn, VersionId=version)["PolicyVersion"]["Document"]
        for st in doc["Statement"]:
            acciones = st["Action"] if isinstance(st["Action"], list) else [st["Action"]]
            if "s3:GetObject" not in acciones:
                continue
            recursos = st["Resource"] if isinstance(st["Resource"], list) else [st["Resource"]]
            if recurso in recursos:
                print("  la KB ya podía leer esa carpeta")
                return
            st["Resource"] = recursos + [recurso]
            versiones = iam.list_policy_versions(PolicyArn=arn)["Versions"]
            if len(versiones) >= 5:  # IAM guarda máximo 5 versiones
                vieja = min((v for v in versiones if not v["IsDefaultVersion"]), key=lambda v: v["CreateDate"])
                iam.delete_policy_version(PolicyArn=arn, VersionId=vieja["VersionId"])
            iam.create_policy_version(PolicyArn=arn, PolicyDocument=json.dumps(doc), SetAsDefault=True)
            print(f"  permiso de lectura agregado: {recurso}")
            time.sleep(10)  # IAM tarda unos segundos en propagar
            return
    sys.exit("No encontré la política S3 del rol de la KB.")


def sincronizar(documento):
    agente = sesion.client("bedrock-agent")
    nombre = f"articulos-{documento}"[:100]
    existentes = agente.list_data_sources(knowledgeBaseId=KB_ID, maxResults=100)["dataSourceSummaries"]
    ds = next((d["dataSourceId"] for d in existentes if d["name"] == nombre), None)
    if not ds:
        ds = agente.create_data_source(
            knowledgeBaseId=KB_ID, name=nombre, description=f"{documento}: un archivo por artículo",
            dataSourceConfiguration={"type": "S3", "s3Configuration": {
                "bucketArn": f"arn:aws:s3:::{BUCKET}", "inclusionPrefixes": [f"{documento}/"]}},
            vectorIngestionConfiguration={"chunkingConfiguration": {
                "chunkingStrategy": "FIXED_SIZE",
                "fixedSizeChunkingConfiguration": {"maxTokens": 500, "overlapPercentage": 20}}},
        )["dataSource"]["dataSourceId"]
        print(f"  data source creado: {nombre} ({ds})")
    # La KB solo permite un trabajo de ingesta a la vez: se reintenta si hay otro corriendo.
    while True:
        try:
            job = agente.start_ingestion_job(knowledgeBaseId=KB_ID, dataSourceId=ds)["ingestionJob"]["ingestionJobId"]
            break
        except agente.exceptions.ConflictException:
            print("  hay otra sincronización en curso; espero…")
            time.sleep(20)
    while True:
        j = agente.get_ingestion_job(knowledgeBaseId=KB_ID, dataSourceId=ds, ingestionJobId=job)["ingestionJob"]
        if j["status"] in ("COMPLETE", "FAILED", "STOPPED"):
            break
        time.sleep(15)
    e = j.get("statistics", {})
    print(f"  sincronización {j['status']}: {e.get('numberOfNewDocumentsIndexed', 0)} nuevos, "
          f"{e.get('numberOfDocumentsFailed', 0)} con error {j.get('failureReasons') or ''}")
    if j["status"] != "COMPLETE":
        sys.exit("❌ La sincronización falló; la sugerencia sigue pendiente.")


def aprobar(args):
    if not DOCUMENTO_VALIDO.match(args.documento):
        sys.exit("--documento debe ser como reglamento-de-practicas (minúsculas, números y guiones)")
    item = leer(args.id)
    if valor(item, "estado") != "pendiente":
        sys.exit(f"La sugerencia ya está {valor(item, 'estado')}.")

    pdf = DESCARGAS / f"{args.documento}.pdf"
    pdf.parent.mkdir(parents=True, exist_ok=True)
    if args.pdf:
        shutil.copyfile(args.pdf, pdf)
    else:
        descargar(args, pdf)

    print("1/5 Dividiendo en artículos")
    dividir_articulos.main([str(pdf), "--titulo", args.titulo, "--salida", str(SALIDA)])
    carpeta = SALIDA / args.documento
    if not any(carpeta.glob("art-*.txt")):
        sys.exit("No encontré artículos en el PDF. Revisa que no sea un escaneo.")

    print("2/5 Subiendo a S3")
    s3 = sesion.client("s3")
    for f in sorted(carpeta.iterdir()):
        s3.upload_file(str(f), BUCKET, f"{args.documento}/{f.name}")
    print(f"  {len(list(carpeta.iterdir()))} archivos en s3://{BUCKET}/{args.documento}/")

    print("3/5 Permiso de lectura para la KB")
    permitir_lectura_kb(args.documento)

    print("4/5 Sincronizando la Knowledge Base")
    sincronizar(args.documento)

    print("5/5 Publicando el PDF y cerrando la sugerencia")
    shutil.copyfile(pdf, PUBLICO / f"{args.documento}.pdf")
    marcar(args.id, "aprobada", documento=args.documento)
    articulos = len(list(carpeta.glob("art-*.txt.metadata.json")))
    corto = args.titulo.replace("Reglamento de ", "").split(" ")[0]
    print("\n✅ Aprobada. Falta un paso manual: agrega esta línea a REGLAMENTOS en frontend/src/lib/reglamentos.js,")
    print("   haz commit (incluye el PDF de frontend/public/reglamentos/) y push:\n")
    print(f"  {{ id: '{args.documento}', corto: '{corto}', nombre: '{args.titulo}', articulos: {articulos}, disponible: true }},")


def rechazar(args):
    item = leer(args.id)
    if valor(item, "archivo"):
        sesion.client("s3").delete_object(Bucket=BUCKET, Key=valor(item, "archivo"))
    marcar(args.id, "rechazada")
    print("🗑️  Rechazada (y su PDF borrado de pendientes/).")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="comando", required=True)
    l = sub.add_parser("listar")
    l.add_argument("--todas", action="store_true", help="incluye aprobadas y rechazadas")
    l.set_defaults(fn=listar)
    d = sub.add_parser("descargar")
    d.add_argument("id")
    d.set_defaults(fn=descargar)
    a = sub.add_parser("aprobar")
    a.add_argument("id")
    a.add_argument("--documento", required=True)
    a.add_argument("--titulo", required=True)
    a.add_argument("--pdf", type=Path, help="PDF local (si la sugerencia solo traía enlace)")
    a.set_defaults(fn=aprobar)
    r = sub.add_parser("rechazar")
    r.add_argument("id")
    r.set_defaults(fn=rechazar)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
