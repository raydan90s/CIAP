# ✅ Pendientes antes de la entrega

> **Entrega: domingo 13 de diciembre de 2026, 23:59.** Presentación ante jurado: un día entre el 14 y el 18.
> Actualizado: jueves 10 de diciembre. Marquen cada casilla al terminar y pongan su nombre en "Quién".

## 🔴 Obligatorio para la entrega

| ✔ | Tarea | Quién | Detalle |
|---|---|---|---|
| ☐ | **Video de 3 a 5 minutos** | | Guion final en [`docs/guion.md`](docs/guion.md) y para imprimir en [`docs/guion-grabacion.pdf`](docs/guion-grabacion.pdf): cada uno se graba con el celular, mostrando su cara, y sube los archivos a Google Drive; las pantallas y la edición las hacemos nosotros. |
| ☐ | **Revisar las diapositivas** | | [Figma Slides](https://www.figma.com/slides/qYsRb17nv6xCdyDkTQPn1Z) · 12 diapositivas visibles (+1 oculta). Ver "Ajustes a las diapositivas" abajo. |
| ☐ | **Ensayo de la presentación** | | Cronometrar: 3 a 5 minutos + preguntas. Repartir quién presenta cada parte. |
| ☐ | **Presupuesto de USD 10 con alertas al 50, 75 y 100 %** | | Falta el correo de cada integrante para las alertas. Se crea con la CLI en 1 minuto. |
| ☐ | **README final** | | Ya actualizado (Tomo, 4 reglamentos, voz, 25/26). Falta poner los **roles** del equipo (dos dicen "por decidir"). |

## 🟡 Técnico (lo hace quien tenga la sesión de AWS)

| ✔ | Tarea | Detalle |
|---|---|---|
| ☑ | `aws login --region us-east-1` | Hecho el 10-dic (dura unas horas; repetir si vence). |
| ☑ | **Desplegar "Llamar a Tomo"** | `python backend/desplegar.py --kb-id 5JVKQP5UAU --modelo haiku-4-5 --origen https://chat-reglamentos-grupo10-git.amplify.app,http://localhost:5173`. Agrega la ruta `POST /voz` y el permiso de Polly. |
| ☐ | **Probar la llamada con micrófono real** | En Chrome o Edge (Firefox no tiene reconocimiento de voz). Preguntar algo de Becas y ver que la fuente se abra mientras habla. |
| ☑ | **Volver a subir Disciplina, Becas y Admisión** | Se corrigió la división por artículos (los títulos de capítulo con número romano se colaban en el artículo anterior, por ejemplo "CAPITULO XVI…" al final del Art. 35 de Becas). Sync de `ingesta/salida/reglamento-de-{disciplina,becas,admision}` a S3 con `--delete` y una ingesta a la vez: `VIFKYMWF02`, `NOIRYHDU6F`, `YJITMO7VF8`. |
| ☑ | **Repetir la evaluación** | 10-dic: sigue en 25/26 y 0/6 alucinaciones (la falla ahora es la #10). El README y la diapositiva 7 siguen siendo correctos. |
| ☑ | **Subir los cambios a GitHub** (push a `main`) | Tema negro, Biblioteca plegable, corrección de la división, "Llamar a Tomo", README, plantilla SAM. Amplify publica solo. |
| ☑ | **WhatsApp con Twilio** | Desplegado y probado desde un celular el 10-dic en +1 945 334 8330: responde con citas (5 citas en 3,8 s) y recuerda la conversación ("¿enserio?"). Pasos en el README, sección "Configurar WhatsApp, SMS y llamadas". |
| ☐ | **Llamadas al 945** | Twilio → Phone Numbers → 945 → Voice → "A call comes in" → `https://d57vsu3x40.execute-api.us-east-1.amazonaws.com/twilio/voz` (POST). Después, llamar y probar. |
| ☐ | **Foto y descripción de Tomo en WhatsApp** | Subir `docs/marca/tomo-perfil-blanco.png` en el sender de Twilio. |
| ☐ | **Cambiar el Auth Token de Twilio** después de la presentación | Se pegó en un chat. Twilio → Account → API keys & tokens, actualizar `material/twilio.txt` y volver a correr `desplegar.py`. |
| ☐ | SMS a números de EE. UU. | Requiere el registro A2P 10DLC de Twilio; WhatsApp y llamadas no lo necesitan. |
| ☐ | Actualizar `docs/CONTEXTO.md` | Las secciones 6 y 7 (estado y plan) quedaron viejas. |

## ⚪ Equipo (no es código, pero se califica)

| ✔ | Tarea | Detalle |
|---|---|---|
| ☐ | Avances en el grupo de WhatsApp | La participación individual en el chat se califica. Cada uno debería contar qué hizo. |
| ☐ | Reunión semanal con los mentores | Mostrar la llamada y la Biblioteca; preguntar si el cambio de Haiku 5.5 a 4.5 y Amplify en us-east-2 les parece bien. |
| ☐ | MFA y un usuario IAM por integrante | Confirmar que nadie usa root. |
| ☐ | **Después de la evaluación: borrar los recursos de AWS** | `docs/DESPLIEGUE.md`, paso 9. |

---

## 🎬 Guion sugerido para el video (≈ 4 min)

| Tiempo | Qué se ve | Qué se dice |
|---|---|---|
| 0:00–0:30 | Un PDF de 40 páginas, buscando con Ctrl+F | El problema: los reglamentos son largos y una respuesta inventada puede costarte una materia o una beca. |
| 0:30–1:15 | Pregunta escrita: "¿Qué pasa si repruebo una materia por tercera vez?" → `[1]` → panel con el artículo → "Abrir el PDF en la página" | Tomo responde solo con los PDF oficiales y cita documento, artículo y página. |
| 1:15–1:40 | Pregunta trampa: "¿Cuánto cuesta el parqueadero?" | Si no está en los reglamentos, lo dice. 0 de 6 alucinaciones en las pruebas. |
| 1:40–2:40 | **Llamar a Tomo**: preguntar en voz alta algo de Becas, y después la misma pregunta por **WhatsApp** | Lo que nos hace distintos: mientras Tomo habla, el artículo que cita se abre en pantalla. Un cerebro, varios canales: en WhatsApp llega con la cita y el enlace a la página. |
| 2:40–3:20 | Diagrama de arquitectura | Amplify → API Gateway → Lambda → Bedrock Knowledge Base (S3 Vectors, Titan V2) + Claude Haiku 4.5 + Polly. Todo serverless, pago por uso. |
| 3:20–3:45 | Tabla de resultados | 25 de 26 preguntas correctas con la cita exacta. |
| 3:45–4:00 | Equipo y URL | Grupo 10 y el enlace a la página. |

## 🖼️ Ajustes a las diapositivas

- **Diapositivas 5 y 8** muestran Polly y "Llamar a Tomo" como funciones hechas: confirmar después de desplegarla.
- **Twilio (10-dic):** nueva **diapositiva 9** "Un cerebro, tres canales" (web, WhatsApp, teléfono, con el chat real de WhatsApp sobre becas); la 5 tiene el nodo Twilio → `/twilio` y la 13 el número +1 945 334 8330. Si al final no se configuran las llamadas al 945, quitar la fila "Teléfono" de la 9 y "teléfono" de la 5.
- **Diapositiva 10** dice "presupuesto de USD 10 con alertas": crearlo antes de presentar.
- **"Lo que se rompió"** está oculta (se salta al presentar): queda como respaldo si el jurado pregunta por los problemas. Se ven 12 diapositivas.
- **Diapositiva del equipo** (11 / 12) no tiene roles; agregarlos cuando se decidan.
- **Diapositiva 7** (25/26): actualizar si la nueva evaluación cambia el número.
- Faltan notas del orador; opcional: un código QR a la página en la portada o el cierre.
