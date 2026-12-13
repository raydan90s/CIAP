"""Despliega (o actualiza) el backend en AWS: rol IAM, DynamoDB, Lambda y API Gateway.

Se puede correr varias veces: crea lo que falta y actualiza el código y la
configuración de lo que ya existe. La Knowledge Base se crea aparte (docs/DESPLIEGUE.md).

Requisitos:
    pip install boto3 "botocore[crt]"     # [crt] permite usar la sesión de `aws login`
    aws login --region us-east-1           # con tu usuario IAM, nunca root

Uso:
    python backend/desplegar.py --kb-id 5JVKQP5UAU
    python backend/desplegar.py --kb-id 5JVKQP5UAU --modelo nova-lite   # plan B sin Claude
"""

import argparse
import io
import json
import os
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

REGION = "us-east-1"
NOMBRE = "asistente-reglamentos"
ROL = f"{NOMBRE}-lambda"
TABLA = "feedback-reglamentos-grupo10"
TABLA_SUGERENCIAS = "sugerencias-reglamentos-grupo10"
TABLA_SESIONES = "sesiones-canales-grupo10"  # memoria de WhatsApp/SMS (clave = HMAC del número, expira sola)
ARCHIVO_TWILIO = Path(__file__).resolve().parent.parent / "material" / "twilio.txt"  # fuera de git
BUCKET = "grupo10-reglamentos-pdf-isaac"  # mismo bucket de la KB; las sugerencias van a pendientes/
API = "api-reglamentos-grupo10"
ETIQUETAS = {"proyecto": "ciap-grupo10"}
CODIGO = Path(__file__).parent / "app"

MODELOS = {
    "nova-lite": "arn:aws:bedrock:{region}::foundation-model/amazon.nova-lite-v1:0",
    "haiku-5-5": "arn:aws:bedrock:{region}:{cuenta}:inference-profile/us.anthropic.claude-haiku-5-5",  # aún no habilitado en la cuenta
    "haiku-4-5": "arn:aws:bedrock:{region}:{cuenta}:inference-profile/us.anthropic.claude-haiku-4-5-20251001-v1:0",
}


def paso(texto):
    print(f"\n▶ {texto}")


def zip_del_codigo():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for archivo in sorted(CODIGO.glob("*.py")):
            z.write(archivo, archivo.name)
    return buffer.getvalue()


def asegurar_rol(iam, cuenta, kb_id, arn_tabla, arn_sugerencias, arn_sesiones):
    confianza = {
        "Version": "2012-10-17",
        "Statement": [{"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"}, "Action": "sts:AssumeRole"}],
    }
    permisos = {
        "Version": "2012-10-17",
        "Statement": [
            {"Sid": "ConsultarKnowledgeBase", "Effect": "Allow", "Action": ["bedrock:Retrieve"],
             "Resource": f"arn:aws:bedrock:{REGION}:{cuenta}:knowledge-base/{kb_id}"},
            {"Sid": "GenerarRespuestas", "Effect": "Allow", "Action": ["bedrock:RetrieveAndGenerate"], "Resource": "*"},
            {"Sid": "UsarModelo", "Effect": "Allow", "Action": ["bedrock:InvokeModel", "bedrock:GetInferenceProfile"],
             "Resource": [f"arn:aws:bedrock:{REGION}:{cuenta}:inference-profile/*", "arn:aws:bedrock:*::foundation-model/*"]},
            {"Sid": "GuardarOpiniones", "Effect": "Allow", "Action": ["dynamodb:PutItem"], "Resource": arn_tabla},
            {"Sid": "GuardarSugerencias", "Effect": "Allow", "Action": ["dynamodb:PutItem"], "Resource": arn_sugerencias},
            {"Sid": "MemoriaDeChats", "Effect": "Allow",
             "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"], "Resource": arn_sesiones},
            # Solo puede ESCRIBIR en pendientes/: nunca toca las carpetas que lee la KB.
            {"Sid": "SubirPdfSugerido", "Effect": "Allow", "Action": ["s3:PutObject"],
             "Resource": f"arn:aws:s3:::{BUCKET}/pendientes/*"},
            # "Llamar a Tomo": convertir la respuesta en voz (Polly no admite restringir por recurso).
            {"Sid": "HablarConPolly", "Effect": "Allow", "Action": ["polly:SynthesizeSpeech"], "Resource": "*"},
        ],
    }
    try:
        arn = iam.get_role(RoleName=ROL)["Role"]["Arn"]
        nuevo = False
    except iam.exceptions.NoSuchEntityException:
        arn = iam.create_role(
            RoleName=ROL, AssumeRolePolicyDocument=json.dumps(confianza),
            Description="Rol de la Lambda del asistente de reglamentos (Grupo 10 CIAP)",
            Tags=[{"Key": k, "Value": v} for k, v in ETIQUETAS.items()],
        )["Role"]["Arn"]
        nuevo = True
    iam.attach_role_policy(RoleName=ROL, PolicyArn="arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole")
    iam.put_role_policy(RoleName=ROL, PolicyName="permisos-bedrock-kb", PolicyDocument=json.dumps(permisos))
    print(f"  rol {'creado' if nuevo else 'actualizado'}: {arn}")
    return arn, nuevo


def asegurar_tabla(ddb, nombre=TABLA):
    try:
        arn = ddb.describe_table(TableName=nombre)["Table"]["TableArn"]
        print(f"  tabla existente: {nombre}")
    except ddb.exceptions.ResourceNotFoundException:
        arn = ddb.create_table(
            TableName=nombre, BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[{"AttributeName": "id", "AttributeType": "S"}],
            KeySchema=[{"AttributeName": "id", "KeyType": "HASH"}],
            Tags=[{"Key": k, "Value": v} for k, v in ETIQUETAS.items()],
        )["TableDescription"]["TableArn"]
        ddb.get_waiter("table_exists").wait(TableName=nombre)
        print(f"  tabla creada: {nombre}")
    return arn


def asegurar_ttl(ddb, nombre, atributo="expira"):
    estado = ddb.describe_time_to_live(TableName=nombre)["TimeToLiveDescription"].get("TimeToLiveStatus")
    if estado not in ("ENABLED", "ENABLING"):
        ddb.update_time_to_live(TableName=nombre, TimeToLiveSpecification={"Enabled": True, "AttributeName": atributo})
        print(f"  expiración automática activada en {nombre}")


def token_twilio(lam):
    """Auth Token de Twilio: variable de entorno, material/twilio.txt o el que ya tenga la Lambda.
    Nunca se imprime ni se guarda en el repo."""
    token = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
    if not token and ARCHIVO_TWILIO.exists():
        for linea in ARCHIVO_TWILIO.read_text(encoding="utf-8").splitlines():
            clave, _, valor = linea.partition("=")
            if clave.strip().upper() in ("TWILIO_AUTH_TOKEN", "AUTH_TOKEN", "AUTH TOKEN"):
                token = valor.strip().strip('"').strip("'")
    if not token:
        try:
            actuales = lam.get_function_configuration(FunctionName=NOMBRE)["Environment"]["Variables"]
            token = actuales.get("TWILIO_AUTH_TOKEN", "")
        except (lam.exceptions.ResourceNotFoundException, KeyError):
            token = ""
    print(f"  Twilio: {'token configurado' if token else 'sin token (las rutas /twilio/* responderán 503)'}")
    return token


def asegurar_lambda(lam, arn_rol, variables, rol_nuevo):
    codigo = zip_del_codigo()
    config = dict(FunctionName=NOMBRE, Role=arn_rol, Handler="lambda_function.lambda_handler",
                  Timeout=30, MemorySize=256, Environment={"Variables": variables})
    try:
        lam.get_function(FunctionName=NOMBRE)
        lam.update_function_code(FunctionName=NOMBRE, ZipFile=codigo, Architectures=["arm64"])
        lam.get_waiter("function_updated_v2").wait(FunctionName=NOMBRE)
        lam.update_function_configuration(Runtime="python3.13", **config)
        accion = "actualizada"
    except lam.exceptions.ResourceNotFoundException:
        # Un rol recién creado tarda unos segundos en poder usarse desde Lambda.
        for intento in range(10):
            try:
                lam.create_function(Runtime="python3.13", Architectures=["arm64"], Code={"ZipFile": codigo},
                                    Tags=ETIQUETAS, **config)
                break
            except lam.exceptions.InvalidParameterValueException as e:
                if "cannot be assumed" not in str(e) or intento == 9:
                    raise
                time.sleep(5 if rol_nuevo else 2)
        accion = "creada"
    lam.get_waiter("function_updated_v2").wait(FunctionName=NOMBRE)
    arn = lam.get_function(FunctionName=NOMBRE)["Configuration"]["FunctionArn"]
    print(f"  función {accion}: {arn}")
    return arn


def asegurar_api(apigw, lam, cuenta, arn_lambda, origen):
    origenes = [o.strip().rstrip("/") for o in origen.split(",") if o.strip()]
    cors = {"AllowOrigins": origenes, "AllowHeaders": ["content-type"], "AllowMethods": ["GET", "POST", "OPTIONS"], "MaxAge": 300}
    existentes = [a for a in apigw.get_apis()["Items"] if a["Name"] == API]
    if existentes:
        api_id = existentes[0]["ApiId"]
        apigw.update_api(ApiId=api_id, CorsConfiguration=cors)
        print(f"  API existente: {api_id}")
    else:
        api_id = apigw.create_api(Name=API, ProtocolType="HTTP", CorsConfiguration=cors, Tags=ETIQUETAS)["ApiId"]
        print(f"  API creada: {api_id}")

    integraciones = apigw.get_integrations(ApiId=api_id)["Items"]
    if integraciones:
        integracion = integraciones[0]["IntegrationId"]
    else:
        integracion = apigw.create_integration(
            ApiId=api_id, IntegrationType="AWS_PROXY", IntegrationUri=arn_lambda,
            PayloadFormatVersion="2.0", TimeoutInMillis=30000,
        )["IntegrationId"]

    rutas = {r["RouteKey"] for r in apigw.get_routes(ApiId=api_id)["Items"]}
    for ruta in ["POST /preguntar", "POST /feedback", "POST /sugerir", "POST /voz",
                  "POST /twilio/whatsapp", "POST /twilio/voz", "GET /salud"]:
        if ruta not in rutas:
            apigw.create_route(ApiId=api_id, RouteKey=ruta, Target=f"integrations/{integracion}")

    limites = {"ThrottlingBurstLimit": 10, "ThrottlingRateLimit": 5}
    if any(s["StageName"] == "$default" for s in apigw.get_stages(ApiId=api_id)["Items"]):
        apigw.update_stage(ApiId=api_id, StageName="$default", AutoDeploy=True, DefaultRouteSettings=limites)
    else:
        apigw.create_stage(ApiId=api_id, StageName="$default", AutoDeploy=True, DefaultRouteSettings=limites)

    try:
        lam.add_permission(
            FunctionName=NOMBRE, StatementId="permitir-api-gateway", Action="lambda:InvokeFunction",
            Principal="apigateway.amazonaws.com", SourceArn=f"arn:aws:execute-api:{REGION}:{cuenta}:{api_id}/*",
        )
    except lam.exceptions.ResourceConflictException:
        pass  # el permiso ya existía
    return f"https://{api_id}.execute-api.{REGION}.amazonaws.com"


def probar(url):
    with urllib.request.urlopen(f"{url}/salud", timeout=15) as r:
        print(f"  GET /salud -> {r.status}")
    cuerpo = json.dumps({"pregunta": "¿Con qué porcentaje de inasistencia se reprueba una materia?"}).encode()
    req = urllib.request.Request(f"{url}/preguntar", data=cuerpo, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=40) as r:
        datos = json.loads(r.read())
    print(f"  POST /preguntar -> {r.status}: {datos['respuesta'][:140]}")
    for c in datos["citas"]:
        print(f"    [{c['id']}] {c['titulo']} · art. {c['articulo']} · pág. {c['pagina']}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--kb-id", required=True, help="ID de la Knowledge Base")
    p.add_argument("--modelo", choices=MODELOS, default="haiku-4-5")
    p.add_argument("--origen", default="*", help="URL(s) del frontend para CORS, separadas por coma (p. ej. Amplify,http://localhost:5173)")
    p.add_argument("--sin-prueba", action="store_true")
    args = p.parse_args()

    sesion = boto3.Session(region_name=REGION)
    identidad = sesion.client("sts").get_caller_identity()
    if identidad["Arn"].endswith(":root"):
        sys.exit("✋ Estás usando la cuenta root. Inicia sesión con tu usuario IAM (aws login).")
    cuenta = identidad["Account"]
    print(f"Cuenta {cuenta} como {identidad['Arn'].split('/')[-1]} · región {REGION}")

    paso("Tablas DynamoDB (opiniones, sugerencias y memoria de WhatsApp)")
    ddb = sesion.client("dynamodb")
    arn_tabla = asegurar_tabla(ddb)
    arn_sugerencias = asegurar_tabla(ddb, TABLA_SUGERENCIAS)
    arn_sesiones = asegurar_tabla(ddb, TABLA_SESIONES)
    asegurar_ttl(ddb, TABLA_SESIONES)

    paso("Rol IAM de la Lambda")
    arn_rol, rol_nuevo = asegurar_rol(sesion.client("iam"), cuenta, args.kb_id, arn_tabla, arn_sugerencias, arn_sesiones)

    paso(f"Función Lambda (modelo: {args.modelo})")
    variables = {"KB_ID": args.kb_id, "MODEL_ARN": MODELOS[args.modelo].format(region=REGION, cuenta=cuenta),
                 "TABLA_FEEDBACK": TABLA, "TABLA_SUGERENCIAS": TABLA_SUGERENCIAS, "BUCKET_SUGERENCIAS": BUCKET,
                 "VOZ_POLLY": "Lupe", "MOTOR_POLLY": "neural", "TABLA_SESIONES": TABLA_SESIONES}
    lam = sesion.client("lambda")
    token = token_twilio(lam)
    if token:
        variables["TWILIO_AUTH_TOKEN"] = token
    arn_lambda = asegurar_lambda(lam, arn_rol, variables, rol_nuevo)

    paso("API Gateway (HTTP API)")
    url = asegurar_api(sesion.client("apigatewayv2"), lam, cuenta, arn_lambda, args.origen)
    print(f"\n✅ VITE_API_URL={url}")

    if not args.sin_prueba:
        paso("Prueba")
        time.sleep(3)
        probar(url)


if __name__ == "__main__":
    try:
        main()
    except ClientError as e:
        sys.exit(f"❌ AWS: {e}")
