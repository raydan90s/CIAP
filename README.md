# 📘 Asistente de Reglamentos ESPOL

> Proyecto 10 · Grupo 10 · Proceso de admisión **CIAP** (Club de Inteligencia Artificial Politécnico) · PAO II 2026

Un chatbot que responde preguntas sobre los reglamentos de la ESPOL **usando solo los PDF oficiales**.
Cada respuesta cita **documento, artículo y página**. Si algo no está en los reglamentos, lo dice
y **no inventa**.

🌐 **Pruébalo en vivo:** https://main.d3kpb8odda6k90.amplifyapp.com

![Vista de escritorio](docs/capturas/escritorio.png)

| Respuesta con citas | Pregunta trampa | Móvil (modo oscuro) |
|---|---|---|
| Cada idea lleva su número `[1]` `[2]`; al tocarlo se abre el fragmento original | Responde *"No tengo esa información"* en lugar de alucinar | Panel de fuentes como hoja inferior |
| ![](docs/capturas/escritorio.png) | ![](docs/capturas/trampa.png) | ![](docs/capturas/movil.png) |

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
5. **Memoria de conversación** con el `sessionId` de Bedrock, para preguntas como *"¿Y qué pasa si no
   termino en ese plazo?"*.
6. **Opiniones de los usuarios** (👍/👎) guardadas en DynamoDB, para medir la calidad con usuarios reales.
7. **Modo demo.** El frontend funciona sin AWS, así que podemos trabajar la interfaz desde el día 1.
8. **Infraestructura como código** (opcional). `backend/template.yaml` (AWS SAM) despliega la Lambda,
   la API, DynamoDB y los permisos con un solo comando.
9. **Pruebas.** 17 pruebas del backend, 7 de la ingesta, 2 de la evaluación y 4 del frontend. Ninguna
   necesita AWS.

## 📊 Resultados (6 de diciembre de 2026)

Evaluación automática contra la API desplegada (`evaluacion/evaluar.py`):

| Modelo | Aprobadas | Alucinaciones en trampas | Tiempo mediano |
|---|---|---|---|
| **Claude Haiku 4.5** (en producción) | **20/20** | **0/6** | 1,7 s |
| Amazon Nova Lite (plan B) | 20/20 | 0/6 | 1,2 s |

- 11 preguntas normales, 3 de seguimiento (memoria), 4 trampa y 2 con datos falsos.
- Cada respuesta normal citó el **artículo y la página correctos**.
- Elegimos Haiku 4.5 porque redacta mejor: le habla al estudiante, combina artículos relacionados y,
  ante una premisa falsa, explica qué dice realmente el reglamento.
- Haiku 5.5 todavía no está habilitado para nuestra cuenta de AWS; se cambia con `--modelo haiku-5-5`.

Detalle: [`evaluacion/resultados/`](evaluacion/resultados/).

## 🏗️ Arquitectura

```mermaid
flowchart LR
    U[👤 Estudiante] -->|pregunta| F[Frontend React<br/>AWS Amplify]
    F -->|POST /preguntar| A[API Gateway<br/>HTTP API]
    A --> L[Lambda Python<br/>boto3]
    L -->|retrieve_and_generate| KB[Bedrock<br/>Knowledge Base]
    KB -->|busca por significado| V[(S3 Vectors<br/>Titan Embeddings V2)]
    KB -->|redacta con citas| M[Claude Haiku 5.5<br/>plan B: Nova Lite]
    S3[(S3: un archivo<br/>por artículo + metadatos)] -->|Sync| KB
    L -->|POST /feedback| D[(DynamoDB)]
```

Todo vive en **us-east-1**. Los servicios cobran solo por uso. **No usamos OpenSearch Serverless**,
que cuesta unos USD 350 al mes aunque nadie lo use.

## 📁 Estructura

```
CIAP/
├── backend/
│   ├── app/lambda_function.py   # rutas /preguntar, /feedback, /salud
│   ├── app/rag.py               # prompt, configuración de Bedrock, citas y segmentos
│   ├── tests/                   # python -m unittest (sin AWS)
│   ├── desplegar.py             # despliega/actualiza todo con boto3 (el que usamos)
│   └── template.yaml            # alternativa con AWS SAM
├── ingesta/
│   └── dividir_articulos.py     # PDF -> un .txt por artículo + .metadata.json
├── evaluacion/
│   ├── preguntas.csv            # 20 preguntas con artículo y página reales
│   └── evaluar.py               # corre la tabla y genera resultados/
├── frontend/                    # React 18 + Vite + Tailwind
│   └── public/reglamentos/      # PDF originales (para "Ver en el PDF")
└── docs/
    ├── CONTEXTO.md              # 📌 resumen del proyecto, decisiones y plan (LEER PRIMERO)
    └── DESPLIEGUE.md            # paso a paso en AWS
```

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

### Desplegar o actualizar el backend

```bash
pip install boto3 "botocore[crt]"
aws login --region us-east-1                      # con tu usuario IAM, nunca root
python backend/desplegar.py --kb-id 5JVKQP5UAU    # crea o actualiza Lambda, API, DynamoDB y el rol
python frontend/desplegar_amplify.py --api https://d57vsu3x40.execute-api.us-east-1.amazonaws.com  # publica el frontend
```

### Evaluar el chatbot desplegado

```bash
python evaluacion/evaluar.py --api https://XXXX.execute-api.us-east-1.amazonaws.com
# -> evaluacion/resultados/resultados.md
```

## 🔌 API

| Método | Ruta | Recibe | Devuelve |
|---|---|---|---|
| POST | `/preguntar` | `{ pregunta, sessionId? }` | `{ respuesta, sinInformacion, segmentos[], citas[], sessionId }` |
| POST | `/feedback` | `{ util, pregunta, respuesta, sessionId?, comentario? }` | `{ ok, guardado }` |
| GET | `/salud` | — | `{ ok }` |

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
