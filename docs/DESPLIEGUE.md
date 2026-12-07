# 🛠️ Despliegue en AWS (paso a paso)

Versión resumida y adaptada a este repo de la *Guía paso a paso del Proyecto 10*.
Los nombres de botones están en inglés, como en la consola. **Todo en `us-east-1`.**

## ✅ Estado actual (6 de diciembre de 2026)

| Recurso | Valor |
|---|---|
| Cuenta | `205639150891` (región `us-east-1`) |
| Knowledge Base | `kb-reglamentos-grupo10` · ID `5JVKQP5UAU` · S3 Vectors + Titan V2 |
| Fuentes de datos | una por reglamento (Bedrock admite un prefijo por fuente), trozos de 500 tokens: `articulos-reglamento-grado` (`6QJS4GTWSY`), `articulos-reglamento-disciplina` (`VIFKYMWF02`), `articulos-reglamento-becas` (`NOIRYHDU6F`), `articulos-reglamento-admision` (`YJITMO7VF8`) |
| Bucket | `grupo10-reglamentos-pdf-isaac`: una carpeta por reglamento + `pendientes/` (sugerencias sin revisar) |
| Lambda | `asistente-reglamentos` (Python 3.13, arm64) · modelo Claude Haiku 4.5 |
| API | `https://d57vsu3x40.execute-api.us-east-1.amazonaws.com` |
| Opiniones | tabla DynamoDB `feedback-reglamentos-grupo10` |
| Sugerencias de documentos | tabla DynamoDB `sugerencias-reglamentos-grupo10` (ver *Agregar reglamentos*) |
| Frontend (Amplify) | **https://chat-reglamentos-grupo10-git.amplify.app** · app `chat-reglamentos-grupo10-git` en **us-east-2 (Ohio)**, conectada a GitHub: cada push a `main` se publica solo |
| CORS | solo la URL de Amplify y `http://localhost:5173` |

Los pasos 5 y 6 de abajo los hace automáticamente `python backend/desplegar.py --kb-id 5JVKQP5UAU
--origen https://chat-reglamentos-grupo10-git.amplify.app,http://localhost:5173`, y el paso 7 es automático
(push a `main`). Plan B sin GitHub: `python frontend/desplegar_amplify.py --api https://d57vsu3x40.execute-api.us-east-1.amazonaws.com`.
**Ojo:** si se vuelve a correr `desplegar.py` sin `--origen`, CORS queda otra vez abierto (`*`).

**Lecciones aprendidas:**
- Si la KB se creó apuntando a **un solo archivo**, su rol solo puede leer ese archivo. Para una
  carpeta nueva hay que ampliar la política `AmazonBedrockS3PolicyForKnowledgeBase_*` del rol de
  la KB (si no, la sincronización da 403 en cada archivo).
- Los modelos de Anthropic piden el formulario de uso una vez por cuenta. Claude Haiku 5.5 aparece
  en el catálogo, pero responde "not available for this account"; usamos Haiku 4.5.
- Nova Lite a veces copia el encabezado `[Reglamento · Artículo N · pág. X]` en vez de citar. La
  Lambda lo quita y, si faltan citas, las completa con una búsqueda (`retrieve`), solo con los
  artículos que la respuesta menciona.
- Para usar `aws login` desde Python hace falta `pip install "botocore[crt]"`.

## Paso 1: Cuenta y seguridad (Diego)

1. Crear la cuenta en aws.amazon.com con el **Free account plan**. Usar un correo y una tarjeta que
   nunca se hayan usado con AWS. No se cobra mientras se esté en el plan gratuito.
2. Activar MFA en la cuenta root: *Security credentials → Assign MFA device*.
3. Ir a IAM → *Users → Create user*: `grupo10-diego`, `grupo10-alejandra`, `grupo10-isaac`, con acceso
   a la consola y `AdministratorAccess`. Cada integrante activa MFA en su propio usuario.
   **Desde aquí nadie usa root.**
4. Ir a Budgets → *Monthly cost budget* de **USD 10**, con alertas al 50, 75 y 100 % a los 3 correos.
   En las opciones avanzadas, desmarcar *Credits*.
5. Hacer las actividades del panel de cuenta nueva (USD 20 cada una): Budgets, el playground de
   Bedrock y Lambda.

## Paso 2: Modelo

Ir a Bedrock → *Model catalog* → **Claude Haiku 5.5**. Si aparece *Submit use case details*, llenar el
formulario ("proyecto universitario: asistente de reglamentos") y esperar unos 15 minutos. Probar el
modelo en el *playground*, y hacer lo mismo con **Amazon Nova Lite** (plan B).

## Paso 3: Preparar y subir el reglamento (Alejandra)

```bash
pip install -r ingesta/requirements.txt
python ingesta/dividir_articulos.py reglamento-de-grado.pdf --titulo "Reglamento de Grado de la ESPOL"
```

- Revisar la salida del script. Si dice `⚠️ faltan: [...]`, abrir el PDF y ver si esos artículos
  existen. Puede que el formato del encabezado sea distinto; en ese caso, ajustar `PATRON_ARTICULO`.
- Abrir 3 o 4 archivos de `ingesta/salida/reglamento-de-grado/` y comprobar que el texto y las páginas
  coinciden con el PDF.
- En S3, crear un bucket *General purpose* (por ejemplo `grupo10-reglamentos-<iniciales>`) con
  *Block all public access* activado. **Arrastrar la carpeta completa**: cada `.txt` debe quedar junto
  a su `.txt.metadata.json`.
- Copiar el PDF original a `frontend/public/reglamentos/reglamento-de-grado.pdf`.

## Paso 4: Knowledge Base

Ir a Bedrock → *Knowledge Bases → Create → **Knowledge Base with vector store*** (no elegir la opción
*Managed*). Hacerlo con un usuario IAM.

| Opción | Valor |
|---|---|
| Nombre | `kb-reglamentos-grupo10` |
| Permisos | *Create and use a new service role* |
| Fuente de datos | Amazon S3, el bucket del paso 3 |
| Parsing | *Amazon Bedrock default parser* |
| Chunking | *Fixed-size*, **500 tokens, 20 % de superposición** (casi todos los artículos quedan en un solo pedazo) |
| Embeddings | Titan Text Embeddings V2, 1024 dimensiones |
| Vector store | *Quick create* → **Amazon S3 Vectors** (❌ NO OpenSearch Serverless) |

Después de crearla: *Data source → **Sync***. Copiar el **Knowledge Base ID**.
Cada vez que cambie algo en el bucket, hay que volver a pulsar Sync.

**Probar en la consola** (*Test Knowledge Base*):
1. Primero, con *Generate responses* desactivado, revisar que salga el artículo correcto.
2. Luego activarlo con Haiku 5.5. En *Show source details* deben aparecer los metadatos `articulo`,
   `pagina_inicio` y `pagina_fin`.

## Paso 5: Lambda (Diego)

**Opción A, con la consola:**
1. Lambda → *Create function* → `asistente-reglamentos`, Python 3.13, **arm64**.
2. Subir el código como `.zip`. Los dos archivos deben quedar en la raíz del zip:
   ```powershell
   Compress-Archive -Path backend/app/* -DestinationPath lambda.zip -Force
   ```
   *Code → Upload from → .zip file*.
3. *Configuration → General*: **Timeout 30 s**, memoria 256 MB.
4. Variables de entorno:
   - `KB_ID` = el ID de la Knowledge Base
   - `MODEL_ARN` = `arn:aws:bedrock:us-east-1:<ID_CUENTA>:inference-profile/us.anthropic.claude-haiku-5-5`
     (plan B: `arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0`)
   - `TABLA_FEEDBACK` = nombre de la tabla de DynamoDB (opcional; ver el paso 6)
5. Permisos: el rol de la Lambda necesita la política *inline* de la sección 9.4 de la guía de los
   mentores (`bedrock:Retrieve`, `bedrock:RetrieveAndGenerate`, `bedrock:InvokeModel`,
   `bedrock:GetInferenceProfile`), más `dynamodb:PutItem` sobre la tabla si se usa el feedback.
6. Probar en la pestaña *Test* con `{"body": "{\"pregunta\": \"¿Cuáles son los requisitos para graduarse?\"}"}`.

**Opción B, con SAM** (crea la Lambda, la API, DynamoDB y los permisos de una vez):
```bash
cd backend
sam build && sam deploy --guided   # pide KnowledgeBaseId y ModelArn
```
Esta opción se salta los pasos 5 y 6 manuales.

## Paso 6: API Gateway (opción A)

1. *Create API → HTTP API → Build*, con integración a la Lambda `asistente-reglamentos`.
2. Rutas: `POST /preguntar`, `POST /feedback`, `GET /salud`, todas hacia la misma Lambda. Stage
   `$default` con auto-deploy.
3. **CORS:**
   - *Allow-Origin*: `*` durante las pruebas, y luego la URL exacta de Amplify.
   - *Allow-Headers*: `content-type`.
   - *Allow-Methods*: `GET, POST, OPTIONS`.
4. *Throttling* del stage: 5 solicitudes por segundo, con ráfagas de 10.
5. (Opcional) DynamoDB → *Create table* `feedback-reglamentos`, con clave de partición `id` (String) y
   modo *On-demand*.

Probar:
```bash
curl -X POST "https://XXXX.execute-api.us-east-1.amazonaws.com/preguntar" \
  -H "Content-Type: application/json" -d '{"pregunta": "¿Cuáles son los requisitos para graduarse?"}'
```

## Paso 7: Frontend en Amplify

**Lo que usamos:** Amplify conectado a GitHub. *Create new app → GitHub* → repo `CIAP`, rama `main`,
*Root directory* `frontend`, variable de entorno `VITE_API_URL=<URL de la API>` (sin espacios). La
compilación sigue [`amplify.yml`](../amplify.yml): corre los tests y falla si falta `VITE_API_URL`.

Plan B sin GitHub: `python frontend/desplegar_amplify.py --api <URL de la API>`. A mano:

```powershell
cd frontend
"VITE_API_URL=https://XXXX.execute-api.us-east-1.amazonaws.com" | Out-File -Encoding utf8 .env
npm install; npm run build
Compress-Archive -Path dist/* -DestinationPath ../frontend.zip -Force
```

En Amplify: *Create new app → Deploy without Git*, nombre `chat-reglamentos-grupo10`. Subir
`frontend.zip` y copiar la URL `https://main.xxxx.amplifyapp.com`. Después, volver a CORS y poner esa
URL exacta, sin `/` al final.

También se puede conectar el repositorio de GitHub con *App root* `frontend`, para que cada push se
publique solo.

## Paso 8: Evaluación (Isaac)

1. Completar `evaluacion/preguntas.csv` con el **artículo y la página reales** de cada pregunta
   normal. Se sacan leyendo el PDF, no preguntándole al chatbot.
2. Correr `python evaluacion/evaluar.py --api https://XXXX...`.
3. Si algo falla:
   - Revisar en *Test Knowledge Base* qué fragmentos salieron. Si son incorrectos, el problema está en
     la búsqueda (el chunking o la ingesta), no en el modelo.
   - Hacer más estricto el `PROMPT` en `backend/app/rag.py`.
   - Ajustar `NUMERO_DE_RESULTADOS`: subirlo a 8 si faltan fragmentos, o bajarlo a 4 si llega ruido.
4. Guardar `evaluacion/resultados/` en el repo y tomar capturas para las diapositivas.

## Agregar reglamentos: sugerencias de la Biblioteca

En la app, el botón **+** de *Biblioteca* deja que cualquiera sugiera un reglamento (PDF de hasta 4 MB
o un enlace). **Nada entra a Tomo sin revisión**: el PDF queda en `s3://grupo10-reglamentos-pdf-isaac/pendientes/`
(una carpeta que la KB no lee) y el registro, en la tabla DynamoDB `sugerencias-reglamentos-grupo10`.

```bash
pip install -r ingesta/requirements.txt
python ingesta/revisar_sugerencias.py listar                 # pendientes
python ingesta/revisar_sugerencias.py descargar <id>         # para leerlo antes de decidir
python ingesta/revisar_sugerencias.py aprobar <id> --documento reglamento-de-practicas --titulo "Reglamento de Prácticas"
python ingesta/revisar_sugerencias.py rechazar <id>          # borra el PDF de pendientes/
```

`aprobar` divide el PDF por artículos, lo sube a `s3://…/<documento>/`, da permiso de lectura a la KB,
crea un data source para esa carpeta (Bedrock permite **un prefijo por data source**), sincroniza y copia
el PDF a `frontend/public/reglamentos/`. Después hay que agregar la línea que imprime en
`frontend/src/lib/reglamentos.js`, hacer commit y push. Si solo trae enlace, descarga el PDF en el
navegador y pásalo con `--pdf`.

Antes de aprobar, comprueba que sea **oficial y vigente** (índice oficial:
https://normativainterna.espol.edu.ec/search.aspx?option=reglamentos).

## Paso 9: Borrar todo (después de la evaluación del jurado)

Primero grabar el video y guardar las capturas. Después, borrar en este orden:

1. Amplify (la app `chat-reglamentos-grupo10-git`, ¡está en **us-east-2 Ohio**!).
2. API Gateway.
3. Lambda y su *log group* en CloudWatch.
4. La tabla de DynamoDB (o, si se usó SAM, `sam delete`).
5. La Knowledge Base.
6. S3 *Vector buckets*: borrar el índice y luego el bucket.
7. El bucket de los PDF: *Empty* y luego *Delete*.
8. Los roles IAM y los usuarios.

Al día siguiente, revisar *Billing → Bills*.

## Problemas comunes

| Síntoma | Solución |
|---|---|
| `Model use case details have not been submitted` | Formulario de Anthropic (paso 2); esperar 15 minutos |
| `AccessDeniedException` | Revisar la política del rol de la Lambda; probar con Nova Lite |
| `Task timed out after 3.00 seconds` | Subir el timeout de la Lambda a 30 s |
| `blocked by CORS policy` | Revisar CORS (paso 6) y que la URL de Amplify sea exacta |
| Las citas salen sin artículo | Falta el `.metadata.json` junto al `.txt` en S3, o no se pulsó Sync |
| Las citas llegan vacías | El `PROMPT` perdió `$output_format_instructions$` |
| "Ver en el PDF" da 404 | Falta el PDF en `frontend/public/reglamentos/` con el nombre exacto |
| `can't create a knowledge base with a root user` | Entrar con un usuario IAM |
