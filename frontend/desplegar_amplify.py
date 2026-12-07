"""Compila el frontend y lo publica en AWS Amplify Hosting (sin Git). Se puede repetir.

Requisitos: Node.js, `pip install boto3 "botocore[crt]"` y `aws login --region us-east-1`.

Uso (desde la raíz del repo):
    python frontend/desplegar_amplify.py --api https://XXXX.execute-api.us-east-1.amazonaws.com

Al final imprime la URL pública (https://main.<id>.amplifyapp.com). Después conviene limitar
CORS a esa URL:  python backend/desplegar.py --kb-id <KB> --origen <URL>,http://localhost:5173
"""

import argparse
import io
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

import boto3

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

REGION = "us-east-1"
APP = "chat-reglamentos-grupo10"
RAMA = "main"
AQUI = Path(__file__).parent


def compilar(api):
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    if not npm:
        sys.exit("❌ No se encontró npm. Instala Node.js.")
    entorno = {**os.environ, "VITE_API_URL": api}  # tiene prioridad sobre frontend/.env
    if not (AQUI / "node_modules").exists():
        subprocess.run([npm, "install", "--no-audit", "--no-fund"], cwd=AQUI, check=True)
    subprocess.run([npm, "run", "build"], cwd=AQUI, env=entorno, check=True)
    dist = AQUI / "dist"
    js = "".join(p.read_text(encoding="utf-8") for p in (dist / "assets").glob("*.js"))
    if api not in js:
        sys.exit("❌ La compilación no incluyó la URL de la API.")
    return dist


def zip_de(carpeta):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for archivo in sorted(carpeta.rglob("*")):
            if archivo.is_file():
                z.write(archivo, archivo.relative_to(carpeta).as_posix())  # index.html en la raíz
    return buffer.getvalue()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--api", required=True, help="Invoke URL de API Gateway, sin /preguntar")
    args = p.parse_args()
    api = args.api.rstrip("/")

    sesion = boto3.Session(region_name=REGION)
    if sesion.client("sts").get_caller_identity()["Arn"].endswith(":root"):
        sys.exit("✋ Estás usando la cuenta root. Inicia sesión con tu usuario IAM (aws login).")
    amp = sesion.client("amplify")

    print("▶ Compilando el frontend")
    contenido = zip_de(compilar(api))
    print(f"  zip: {len(contenido) / 1024:.0f} KB")

    print("▶ App de Amplify")
    apps = [a for a in amp.list_apps(maxResults=100)["apps"] if a["name"] == APP]
    if apps:
        app_id = apps[0]["appId"]
        print(f"  existente: {app_id}")
    else:
        app_id = amp.create_app(name=APP, platform="WEB", tags={"proyecto": "ciap-grupo10"})["app"]["appId"]
        print(f"  creada: {app_id}")
    try:
        amp.get_branch(appId=app_id, branchName=RAMA)
    except amp.exceptions.NotFoundException:
        amp.create_branch(appId=app_id, branchName=RAMA, stage="PRODUCTION")

    print("▶ Subiendo y publicando")
    despliegue = amp.create_deployment(appId=app_id, branchName=RAMA)
    req = urllib.request.Request(despliegue["zipUploadUrl"], data=contenido, method="PUT",
                                 headers={"Content-Type": "application/zip"})
    urllib.request.urlopen(req, timeout=120).close()
    job = despliegue["jobId"]
    amp.start_deployment(appId=app_id, branchName=RAMA, jobId=job)
    for _ in range(60):
        estado = amp.get_job(appId=app_id, branchName=RAMA, jobId=job)["job"]["summary"]["status"]
        if estado in ("SUCCEED", "FAILED", "CANCELLED"):
            break
        time.sleep(5)
    if estado != "SUCCEED":
        sys.exit(f"❌ El despliegue terminó en {estado}. Revisa la consola de Amplify.")

    url = f"https://{RAMA}.{amp.get_app(appId=app_id)['app']['defaultDomain']}"
    with urllib.request.urlopen(url, timeout=30) as r:
        print(f"  GET {url} -> {r.status}")
    print(f"\n✅ Frontend publicado: {url}")


if __name__ == "__main__":
    main()
