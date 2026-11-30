# 📘 Asistente de Reglamentos ESPOL

> Proyecto 10 · Grupo 10 · Proceso de admisión **CIAP** (Club de Inteligencia Artificial Politécnico) · PAO II 2026

Un chatbot que responde preguntas sobre los reglamentos de la ESPOL **usando solo los PDF oficiales**.
Cada respuesta cita **documento, artículo y página**. Si algo no está en los reglamentos, lo dice
y **no inventa**.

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
9. **Pruebas.** 12 pruebas del backend, 3 de la ingesta, 2 de la evaluación y 4 del frontend. Ninguna
   necesita AWS.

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
asistente-reglamentos/
├── backend/
│   ├── app/lambda_function.py   # rutas /preguntar, /feedback, /salud
│   ├── app/rag.py               # prompt, configuración de Bedrock, citas y segmentos
│   ├── tests/                   # python -m unittest (sin AWS)
│   └── template.yaml            # despliegue opcional con AWS SAM
├── ingesta/
│   └── dividir_articulos.py     # PDF -> un .txt por artículo + .metadata.json
├── evaluacion/
│   ├── preguntas.csv            # 🔴 completar con artículos y páginas reales
│   └── evaluar.py               # corre la tabla y genera resultados/
├── frontend/                    # React 18 + Vite + Tailwind
│   └── public/reglamentos/      # aquí van los PDF originales (para "Ver en el PDF")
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
