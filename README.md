# 📘 Tomo · Asistente de Reglamentos ESPOL

> Proyecto 10 · Grupo 10 · Proceso de admisión **CIAP** (Club de Inteligencia Artificial Politécnico) · PAO II 2026

**Tomo** es un asistente que responde preguntas sobre los reglamentos de la ESPOL **usando solo los
PDF oficiales**. Cada respuesta cita **documento, artículo y página**. Si algo no está en los
reglamentos, lo dice y **no inventa**. **Un solo cerebro, cuatro canales:** la web, una llamada desde
la web, **WhatsApp** y una **llamada telefónica** al +1 945 334 8330.

Hoy conoce **4 reglamentos (269 artículos)**: Grado, Disciplina, Becas y ayudas económicas, y Acceso
y nivelación.

🌐 **Pruébalo en vivo:** https://chat-reglamentos-grupo10-git.amplify.app

![Respuesta con cita y el artículo original abierto](docs/capturas/escritorio.png)

| Pregunta trampa | Llamar a Tomo | Móvil (modo oscuro) |
|---|---|---|
| Responde *"No tengo esa información"* en lugar de alucinar | Conversación por voz; la fuente se abre mientras habla | El artículo citado sube como hoja inferior |
| ![](docs/capturas/trampa.png) | ![](docs/capturas/llamada.png) | ![](docs/capturas/movil.png) |

---

## ⭐ Lo que hace diferente a este proyecto

La guía de los mentores nos da una base sólida. Encima de ella añadimos:

1. **Citas a nivel de artículo, garantizadas.** El script `ingesta/dividir_articulos.py` parte cada
   reglamento en un archivo por artículo con metadatos (`articulo`, `pagina_inicio`, `pagina_fin`).
   Con el PDF entero, un artículo puede quedar partido entre dos pedazos y el número de artículo puede
   perderse. Así, el requisito *"documento, artículo y página"* se cumple siempre.
2. **Citas en línea.** La respuesta se divide en segmentos, y cada frase muestra el número de la
   fuente que la respalda, como en un artículo académico.
3. **Ver la fuente en el PDF.** Un clic abre el reglamento original en la página citada, dentro de la
   misma página. Así cualquiera verifica la respuesta en segundos.
4. **Evaluación automática contra alucinaciones.** `evaluacion/evaluar.py` lanza la tabla de preguntas
   (normales, de seguimiento, trampa y con datos falsos) y genera el reporte en `.md` y `.csv` para el
   README y las diapositivas.
5. **📞 Llamar a Tomo (voz).** Un botón abre una llamada por turnos: el navegador escucha (Web
   Speech API, español de Ecuador), la Lambda responde con un prompt pensado para escucharse y
   **Amazon Polly** lo dice con voz neural. Lo distinto: **mientras Tomo habla, el artículo que está
   citando se abre en pantalla en la página exacta**, así la respuesta hablada también se puede
   verificar. Dice frases de relleno si la búsqueda tarda, pregunta "¿sigues ahí?" tras un silencio,
   se puede interrumpir y silenciar, y la llamada queda guardada como una conversación con sus citas.
6. **📱 WhatsApp, SMS y teléfono (Twilio).** El mismo cerebro responde en WhatsApp con la cita en
   negrita y un enlace que abre el PDF en la página exacta; por teléfono contesta con la misma voz de
   Polly. Cada petición se valida con la firma de Twilio, y la memoria de cada chat se guarda con un
   HMAC del número (nunca el número) y expira sola a las 12 horas. Escribir "nuevo" reinicia el chat.
7. **Memoria de conversación** con el `sessionId` de Bedrock, para preguntas como *"¿Y qué pasa si no
   termino en ese plazo?"*.
8. **Biblioteca que crece con los estudiantes.** El botón **+** permite sugerir un reglamento (PDF o
   enlace). Nunca entra directo a la Knowledge Base: queda *pendiente* en S3 y DynamoDB, y el equipo
   lo aprueba con `ingesta/revisar_sugerencias.py`, que lo divide, lo sube, crea la fuente de datos y
   sincroniza en un solo paso.
9. **Tomo, una interfaz cuidada.** Mascota con estados animados (framer-motion), modo claro/oscuro,
   historial con fijar, renombrar y borrar, personalización (carrera, nivel, estilo de respuesta),
   memoria local, dictado por voz, lectura en voz alta y atajos de teclado. Todo funciona en el
   celular. Sin cuentas: los datos quedan en el navegador.
10. **Opiniones de los usuarios** (👍/👎 y "Reportar un error") guardadas en DynamoDB.
11. **Modo demo.** El frontend funciona sin AWS, así que podemos trabajar la interfaz desde el día 1.
12. **Infraestructura como código.** `backend/desplegar.py` (boto3) crea o actualiza todo; `backend/template.yaml`
    (AWS SAM) es la alternativa equivalente.
13. **Pruebas.** 51 del backend, 8 de la ingesta, 2 de la evaluación y 15 del frontend. Ninguna
    necesita AWS.

## 📊 Resultados

Evaluación automática contra la API desplegada (`evaluacion/evaluar.py`), con los 4 reglamentos:

| | Aprobadas | Alucinaciones en trampas |
|---|---|---|
| **Claude Haiku 4.5** (en producción) | **25/26 (96 %)** | **0/6** |

- 17 preguntas normales (Grado, Disciplina, Becas y Admisión), 3 de seguimiento (memoria), 4 trampa y
  2 con datos falsos.
- La falla cambia entre corridas: en la última, la #10 (matrícula en la materia integradora) citó el
  artículo 66 en lugar del 67, ambos en la página 19; en la anterior fue la #26. Es variación del
  modelo al elegir entre artículos vecinos, nunca una respuesta inventada.
- Comparación de modelos con el Reglamento de Grado (20 preguntas): Haiku 4.5 y Nova Lite aprobaron
  20/20; Nova Lite es más rápido (1,2 s frente a 1,7 s de mediana).
- Elegimos Haiku 4.5 porque redacta mejor: le habla al estudiante, combina artículos relacionados y,
  ante una premisa falsa, explica qué dice realmente el reglamento.
- Haiku 5.5 todavía no está habilitado para nuestra cuenta de AWS; se cambia con `--modelo haiku-5-5`.

Detalle: [`evaluacion/resultados/`](evaluacion/resultados/).

## 🏗️ Arquitectura

```mermaid
flowchart LR
    U[👤 Estudiante] -->|escribe o habla| F[Frontend React<br/>AWS Amplify]
    U -->|WhatsApp · SMS · teléfono| T[Twilio]
    T -->|POST /twilio/*<br/>firmado| A
    F -->|POST /preguntar| A[API Gateway<br/>HTTP API]
    A --> L[Lambda Python<br/>boto3]
    L -->|retrieve_and_generate| KB[Bedrock<br/>Knowledge Base]
    KB -->|busca por significado| V[(S3 Vectors<br/>Titan Embeddings V2)]
    KB -->|redacta con citas| M[Claude Haiku 4.5<br/>plan B: Nova Lite]
    S3[(S3: un archivo<br/>por artículo + metadatos)] -->|Sync| KB
    L -->|en llamada: texto a voz| P[Amazon Polly<br/>voz neural]
    L -->|/feedback · /sugerir · memoria de chats| D[(DynamoDB)]
    L -->|PDF sugerido| PEN[(S3 pendientes/)]
```

El backend vive en **us-east-1**; la app de Amplify quedó en us-east-2 (solo sirve archivos
estáticos y llama a la API por internet). Los servicios cobran solo por uso. **No usamos OpenSearch
Serverless**, que cuesta unos USD 350 al mes aunque nadie lo use. Una llamada de un minuto cuesta
menos de un centavo en Polly.

**Modelo:** la guía pide Claude Haiku 5.5, pero la cuenta responde *"not available for this account"*.
Usamos Haiku 4.5; el cambio es una opción del despliegue (`--modelo haiku-5-5`).

## 📁 Estructura

```
CIAP/
├── backend/
│   ├── app/lambda_function.py   # rutas /preguntar, /feedback, /sugerir, /voz, /salud
│   ├── app/rag.py               # prompt, Bedrock, citas, charla breve y texto para voz
│   ├── app/proteccion.py        # límite de ráfagas por cliente y pausa de 20 s si juegan con el bot
│   ├── app/canal_twilio.py      # WhatsApp, SMS y llamada telefónica (TwiML, firma de Twilio)
│   ├── tests/                   # python -m unittest (sin AWS)
│   ├── desplegar.py             # despliega/actualiza todo con boto3 (el que usamos)
│   └── template.yaml            # alternativa con AWS SAM
├── ingesta/
│   ├── dividir_articulos.py     # PDF -> un .txt por artículo + .metadata.json
│   └── revisar_sugerencias.py   # listar / aprobar / rechazar documentos sugeridos
├── evaluacion/
│   ├── preguntas.csv            # 26 preguntas con artículo y página reales
│   └── evaluar.py               # corre la tabla y genera resultados/
├── frontend/                    # React 18 + Vite + Tailwind + framer-motion
│   ├── src/components/Llamada.jsx  # "Llamar a Tomo"
│   └── public/reglamentos/      # PDF originales (para "Abrir el PDF en la página")
└── docs/
    ├── CONTEXTO.md              # 📌 resumen del proyecto, decisiones y plan (LEER PRIMERO)
    └── DESPLIEGUE.md            # paso a paso en AWS
```

Lo que falta antes de la entrega está en [`PENDIENTES.md`](PENDIENTES.md).

## 🚀 Empezar en 5 minutos (sin AWS)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173 en modo demo
```

Para conectar el backend real, copia `frontend/.env.example` a `frontend/.env` y pon
`VITE_API_URL=https://XXXX.execute-api.us-east-1.amazonaws.com`.

### Pruebas

```bash
# desde la raíz del repo
python -m unittest discover -s backend/tests
python -m unittest discover -s evaluacion/tests
pip install -r ingesta/requirements.txt && python -m unittest discover -s ingesta/tests
cd frontend && npm test
```

### Procesar un reglamento

```bash
python ingesta/dividir_articulos.py reglamentos/reglamento-de-grado.pdf --titulo "Reglamento de Grado de la ESPOL"
# -> ingesta/salida/reglamento-de-grado/ (subir esa carpeta a S3 y pulsar Sync)
```

### Revisar documentos sugeridos desde la Biblioteca

```bash
python ingesta/revisar_sugerencias.py listar
python ingesta/revisar_sugerencias.py aprobar <id> --documento reglamento-de-x --titulo "Reglamento de X" --pdf
python ingesta/revisar_sugerencias.py rechazar <id>
```

### Desplegar o actualizar el backend

```bash
pip install boto3 "botocore[crt]"
aws login --region us-east-1                      # con tu usuario IAM, nunca root
python backend/desplegar.py --kb-id 5JVKQP5UAU --modelo haiku-4-5 \
  --origen https://chat-reglamentos-grupo10-git.amplify.app,http://localhost:5173
# crea o actualiza Lambda, API, DynamoDB y el rol (incluye el permiso de Polly)
# El Auth Token de Twilio se lee de material/twilio.txt (TWILIO_AUTH_TOKEN=...), fuera de git
# El frontend se publica solo en cada push a main (AWS Amplify conectado a GitHub, ver amplify.yml)
```

### Configurar WhatsApp, SMS y llamadas (Twilio)

El canal usa un número propio de Twilio (+1 945 334 8330), no el sandbox. No hace falta una app
de Meta propia: Twilio registra el número como *WhatsApp sender* dentro de su propia cuenta de
WhatsApp Business (WABA "AI BOTS – Twilio, Inc"), donde aparece con el nombre **Tomo**.

1. **Token.** Guardar el Auth Token de la cuenta en `material/twilio.txt` como
   `TWILIO_AUTH_TOKEN=...` (está en `.gitignore`) y correr `backend/desplegar.py`. Sin token,
   `/twilio/*` responde 503; con una firma inválida, 403.
2. **Registrar el número en WhatsApp.** Twilio → Messaging → Senders → WhatsApp senders → *Create
   new sender* → el número 945. Antes de registrar, **vaciar el webhook de SMS del número**
   (Phone Numbers → 945 → Messaging): Meta manda el código de verificación por SMS, y si el webhook
   apunta a Tomo el código se pierde en la Lambda.
3. **Webhook de WhatsApp.** En el *sender* (no en el número):
   `https://d57vsu3x40.execute-api.us-east-1.amazonaws.com/twilio/whatsapp`, método **POST**.
   Al principio pueden pasar unos minutos en que algunos mensajes no llegan.
4. **Llamadas.** Phone Numbers → 945 → Voice → *A call comes in* → Webhook
   `https://d57vsu3x40.execute-api.us-east-1.amazonaws.com/twilio/voz`, **POST**.
5. **SMS (opcional).** El mismo webhook de WhatsApp sirve para SMS, pero enviar SMS a números de
   EE. UU. requiere el registro A2P 10DLC.
6. **Perfil.** En el sender: foto `docs/marca/tomo-perfil-blanco.png`, descripción y el enlace al sitio.

Escribir "nuevo" en el chat borra la memoria de la conversación (se guarda 12 horas en
`sesiones-canales-grupo10`, con el número cifrado con HMAC).

Para ver si llegan los mensajes:

```bash
MSYS_NO_PATHCONV=1 aws logs tail /aws/lambda/asistente-reglamentos --follow --format short | grep '"canal"'
# cada mensaje registra {"evento":"pregunta" | "charla", "canal":"whatsapp" | "sms" | "telefono", ...}
```

### Evaluar el chatbot desplegado

```bash
python evaluacion/evaluar.py --api https://XXXX.execute-api.us-east-1.amazonaws.com
# -> evaluacion/resultados/resultados.md
```

## 🔌 API

| Método | Ruta | Recibe | Devuelve |
|---|---|---|---|
| POST | `/preguntar` | `{ pregunta, sessionId?, cliente?, perfil?, voz? }` | `{ respuesta, sinInformacion, segmentos[], citas[], sessionId, audio?, pausa? }` |
| POST | `/voz` | `{ texto }` (máx. 600) | `{ audio }` (mp3 en base64, Amazon Polly) |
| POST | `/feedback` | `{ util, pregunta, respuesta, sessionId?, comentario? }` | `{ ok, guardado }` |
| POST | `/sugerir` | `{ nombre, enlace?, comentario?, pdf? (base64, máx. 4 MB) }` | `{ ok, id }` |
| POST | `/twilio/whatsapp` | formulario de Twilio (WhatsApp o SMS), firmado | TwiML `<Message>` con respuesta, cita y enlace |
| POST | `/twilio/voz` | formulario de Twilio (llamada), firmado | TwiML `<Say>` (Polly.Lupe) + `<Gather>` |
| GET | `/salud` | — | `{ ok }` |

Con `voz: true` (en una llamada) la respuesta es corta, sin viñetas, nombra el artículo en voz alta
y trae el audio en la misma petición para no sumar latencia.

**Protección contra abuso** ([`proteccion.py`](backend/app/proteccion.py)). No hay un máximo por hora ni
por día; usar Tomo con normalidad nunca bloquea.

- **Ráfagas:** en 5 segundos, hasta 10 preguntas por IP en la web (muchos estudiantes comparten la del
  campus) y 5 mensajes por número en WhatsApp. Al pasarse, la web recibe `429` y WhatsApp un solo aviso.
  Aparte, API Gateway limita toda la API a 5 solicitudes por segundo, con ráfagas de 10.
- **Pausa de 20 segundos:** al tercer mensaje seguido sin sentido o repetido, o al cuarto que no está en
  los reglamentos, Tomo avisa y deja de responder. `pausa` trae los segundos que faltan. Una respuesta
  con citas pone la cuenta en cero. En la web es por navegador (`cliente`, un id al azar).
- Las llamadas telefónicas no usan estos dos límites, solo el de API Gateway.

Cada cita trae: `{ id, documento, titulo, archivo, articulo, pagina, paginaFin, texto }`.

## 👥 Equipo

| Integrante | Carrera | Rol propuesto |
|---|---|---|
| Diego Parrales | Computación | Cuenta AWS · Lambda + API · integración del frontend |
| Alejandra Saquicela | Ciencia de Datos e IA | *por decidir* (Knowledge Base, ingesta, chunking) |
| Isaac Quishpillo | IA | *por decidir* (evaluación, preguntas trampa, prompt) |

**Mentores:** Derek Guevara y Darwin.

## 📅 Fechas clave

- **Entrega: domingo 13 de diciembre de 2026, 23:59.**
- Presentación virtual ante jurado: un día entre el 14 y el 18 de diciembre.

## ⚠️ Reglas del repo

- **Nunca** subir claves de AWS, `.env` ni contraseñas.
- No subir los chats de WhatsApp (tienen números de teléfono).
- Después de la evaluación, **borrar los recursos de AWS** (ver `docs/DESPLIEGUE.md`, paso 9).
