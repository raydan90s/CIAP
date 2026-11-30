# 📌 Contexto del proyecto: lo más importante

Resumen de la *Guía del proceso de admisión*, la *Guía paso a paso del Proyecto 10*, los
*Enlaces de interés* y los chats de WhatsApp (grupo general y Grupo 10), al 29 de noviembre de 2026.

---

## 1. Qué nos piden

Un chatbot sobre reglamentos de la ESPOL que cumpla dos reglas:

1. **Cada respuesta dice de dónde salió:** documento, **artículo** y **página exacta**.
2. **Si no está en los reglamentos, dice "no tengo esa información".** No inventa nada.

La técnica se llama **RAG**: primero se buscan los pedazos del reglamento que tienen relación con la
pregunta, y luego la IA redacta la respuesta usando solo esos pedazos.

**Documento:** el **Reglamento de Grado de la ESPOL**, el último vigente (los mentores creen que es el
de junio de 2025; hay que confirmarlo en DSpace). Empezamos con un PDF. Si sobra tiempo, añadimos el
**Reglamento de Becas y Ayudas Económicas**.

## 2. Fechas y evaluación

| Qué | Cuándo |
|---|---|
| **Entrega del proyecto** | **Domingo 13 de diciembre, 23:59** |
| Presentación virtual ante jurado | Un día entre el 14 y el 18 de diciembre |
| Resultados | Después del 18 de diciembre |

- El jurado evalúa la **calidad técnica**, la **claridad de la exposición** y el **trabajo en equipo**.
- 🔴 **Se califica la participación individual y grupal en el chat del grupo.** Hay que escribir
  avances, dudas y decisiones ahí, y no solo trabajar en silencio.
- Los mentores ofrecen una **reunión semanal**: hay que agendarla.
- Podemos mejorar el proyecto o proponer cambios dentro del track de AWS.
- CIAP mantiene el cronograma a pesar de la pausa académica de la ESPOL.

## 3. Decisiones técnicas ya tomadas por los mentores

- **Una sola cuenta de AWS para el equipo.** Una persona la crea, activa MFA y crea un usuario IAM
  para cada integrante. Nadie trabaja con la cuenta root (AWS ni siquiera deja crear una Knowledge
  Base con root).
- **Región `us-east-1`** para todo. Si un recurso se crea en otra región, no se puede conectar.
- Servicios: S3, Bedrock Knowledge Base con **S3 Vectors**, **Titan Text Embeddings V2**,
  **Claude Haiku 5.5** (plan B: **Amazon Nova Lite**), Lambda en Python, API Gateway HTTP API y Amplify.
- **Evitar:** OpenSearch Serverless (al menos USD 350 al mes), Managed Knowledge Base (no permite
  `retrieve_and_generate`), los analizadores avanzados, el *reranking*, Opus y Sonnet en las pruebas,
  y el *Provisioned Throughput*.
- Presupuesto de **USD 10** con alertas al 50, 75 y 100 %. Hay que desmarcar *Credits* en las opciones
  avanzadas.
- La memoria de conversación la da el `sessionId` de Bedrock. DynamoDB es opcional; nosotros lo
  usamos para las opiniones de los usuarios.

## 4. La cuenta de AWS: preguntas frecuentes

**¿El correo institucional da descuentos o evita poner la tarjeta?**
No. AWS trata el correo `@espol.edu.ec` igual que cualquier otro. No da créditos extra ni evita la
tarjeta. Los créditos educativos solo llegan mediante **AWS Academy**, que el docente activa en un
curso, o **AWS Educate**, que no da una cuenta real.

**¿Una cuenta personal nueva pide tarjeta?**
Sí, siempre. AWS pide una tarjeta (de crédito, o de débito con compras internacionales en línea
habilitadas) para verificar la identidad, y puede hacer un cargo temporal de alrededor de USD 1 que
luego devuelve. **Con el plan gratuito (*Free account plan*) AWS no cobra a la tarjeta.** El consumo
sale de los **USD 100 de créditos**, más hasta USD 100 por actividades guiadas. El plan termina a los
6 meses o al acabarse los créditos. **No hay que pasar al plan pagado.**
El correo y la tarjeta **no deben haberse usado antes con AWS**, o se pierden los beneficios.

**¿Sirve la cuenta del curso de AWS Academy (Learner Lab, usuario `voclabs/...`)?**
Sirve para **practicar ya**, pero no conviene como cuenta principal del proyecto:

- ❌ **No se pueden crear usuarios IAM**, así que Alejandra e Isaac no tendrían acceso propio. Compartir
  el usuario de la Academy no está permitido.
- ❌ Los permisos están recortados (las pantallas de facturación ya muestran *Access denied*). Lambda
  y la Knowledge Base tienen que usar el rol fijo `LabRole`, y algunas funciones de Bedrock
  (Knowledge Bases, ciertos modelos, S3 Vectors) pueden estar bloqueadas.
- ❌ El laboratorio funciona por **sesiones de unas 4 horas**, tiene un **presupuesto limitado** del
  curso y **depende del curso**: si el curso termina o el docente reinicia el laboratorio, se pierde
  todo, incluso la demo para el jurado.
- ✅ No pide tarjeta. Es ideal para probar Bedrock, el playground y la consola sin miedo.

**Decisión recomendada:** la cuenta principal es una **cuenta personal nueva con el plan gratuito**
(se pone la tarjeta, pero no se cobra). La de Academy sirve para experimentar mientras tanto.

## 5. Mejoras sobre la guía (lo que nos diferencia)

| Mejora | Por qué importa |
|---|---|
| Un archivo por artículo con metadatos | Garantiza citar el **artículo** (la guía solo garantiza la página) |
| Citas en línea `[1]` `[2]` | Se ve qué fuente respalda cada frase |
| Clic en la cita → PDF en la página exacta | Verificación instantánea; es el momento fuerte de la demo |
| Evaluación automática | Evidencia medible de "cero alucinaciones" para el jurado |
| Opiniones 👍/👎 en DynamoDB | Métrica con usuarios reales |
| Modo demo y pruebas sin AWS | Avanzamos en paralelo sin esperar a la cuenta |
| Plantilla SAM | Despliegue reproducible (punto técnico extra) |

## 6. Decisiones pendientes del equipo

- [x] **¿Quién crea la cuenta AWS?** Diego.
- [ ] **Repartir los roles.** Propuesta: Diego hace la cuenta, Lambda, API e integración; Alejandra la
      ingesta, la Knowledge Base y el chunking; Isaac la evaluación, el prompt y las preguntas trampa.
      Todos: README, diapositivas y video.
- [x] **PDF vigente:** Reglamento de Grado REG-ACA-VRA-035, **versión 06-2025** (DSpace), 22 páginas, artículos 1–73 más el 61.1. Ya procesado.
- [ ] **¿Un segundo reglamento?** (Becas o Régimen Académico), solo si el primero funciona completo.
- [ ] **Día y hora de la reunión semanal** con Derek y Darwin.
- [ ] **¿Desplegar con la consola (guía de los mentores) o con SAM?** Recomendación: la consola
      primero; SAM como extra si sobra tiempo.

## 7. Plan de trabajo (14 días)

| Días | Meta | Responsable |
|---|---|---|
| 30 nov – 1 dic | Cuenta, MFA, usuarios IAM, presupuesto; probar Haiku 5.5 en el playground | Diego |
| 30 nov – 2 dic | ✅ PDF procesado y `preguntas.csv` con 20 preguntas reales. Pendiente: revisar a mano 10 artículos y añadir más preguntas | Alejandra + Isaac |
| 2 – 3 dic | Bucket S3 + Knowledge Base + prueba en la consola | Alejandra |
| 3 – 5 dic | Lambda + API Gateway + CORS + límite de solicitudes | Diego |
| 5 – 8 dic | Conectar el frontend, publicarlo en Amplify, PDF en `public/reglamentos` | Diego |
| 8 – 10 dic | Correr la evaluación, ajustar el prompt y el chunking, repetir | Isaac |
| 10 – 11 dic | (Opcional) segundo reglamento | Equipo |
| 11 – 13 dic | README final, diapositivas, video de 3 a 5 minutos, ensayo | Equipo |
| Tras la evaluación | **Borrar los recursos de AWS** | Diego |

## 8. Enlaces útiles

- RAG explicado (IBM): https://www.ibm.com/think/videos/rag
- Cómo funcionan las Knowledge Bases: https://docs.aws.amazon.com/bedrock/latest/userguide/kb-how-it-works.html
- Chunking: https://docs.aws.amazon.com/bedrock/latest/userguide/kb-chunking.html
- Metadatos en las Knowledge Bases: https://docs.aws.amazon.com/bedrock/latest/userguide/kb-metadata.html
- `retrieve_and_generate` (boto3): https://docs.aws.amazon.com/boto3/latest/reference/services/bedrock-agent-runtime/client/retrieve_and_generate.html
- Prompts personalizados contra alucinaciones: https://aws.amazon.com/blogs/machine-learning/knowledge-bases-for-amazon-bedrock-now-supports-custom-prompts-for-the-retrieveandgenerate-api-and-configuration-of-the-maximum-number-of-retrieved-results/
- Lambda + API Gateway: https://docs.aws.amazon.com/lambda/latest/dg/services-apigateway-tutorial.html
