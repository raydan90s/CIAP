# 🎬 Guion del video · Tomo (Grupo 10)

Video de **4:00** (límite: 3 a 5 minutos).

> **Todo se graba con el celular, mostrando la cara, diciendo cada uno su parte del guion.**
> Las pantallas de Tomo, las diapositivas y toda la edición las hacemos nosotros (Claude graba las
> pantallas y edita con motion graphics en el estilo del deck). Versión para imprimir:
[`guion-grabacion.pdf`](guion-grabacion.pdf).

| Qué | Valor |
|---|---|
| Duración | 4:00 (máximo 4:30) |
| Formato final | MP4, H.264, 1920×1080, 30 fps, audio AAC 48 kHz |
| Subtítulos | En español, quemados en el video + archivo `.srt` |
| Estilo | Igual al deck: negro o gris claro, Bricolage Grotesque, Inter, JetBrains Mono; solo el rojo de colgar y el verde de WhatsApp como color |
| En cámara | Los tres, cada uno con sus escenas (el jurado califica el trabajo en equipo) |
| Entrega | Domingo 13 de diciembre de 2026, 23:59 |

**Flujo:** cada integrante se graba → sube sus archivos a la carpeta de Google Drive **Video Tomo
· crudos** → envía el enlace al coordinador del video → el coordinador los descarga a
`video/crudos/` (no se sube a GitHub) → Claude monta el primer corte → una ronda de cambios →
versión final.

---

## 1. Quién graba qué

| Quién | Qué | Con qué |
|---|---|---|
| Diego | Escenas 1, 2, 3 y 8 a cámara + su "Soy…" | Cámara del celular |
| Isaac | Escenas 4, 5 y 10 a cámara + su "Soy…" | Cámara del celular |
| Alejandra | Escenas 6, 7 y 9 a cámara + su "Soy…" | Cámara del celular |
| Cualquiera (opcional) | Pantalla real de WhatsApp preguntando a Tomo (`C05-whatsapp.mp4`) | Grabador de pantalla del celular |
| Claude | Pantallas: PDF, pregunta web, pregunta trampa, llamada web, vista móvil | Playwright + Edge, página en vivo |
| Claude | Diapositivas y gráficos (diagrama, contadores, celulares) | Figma + Remotion |
| Claude | Voz de la persona que llama a Tomo en la llamada web | Amazon Polly (una voz distinta de la de Tomo) |

Si nadie graba `C05`, Claude anima el chat de WhatsApp con la respuesta real de Tomo (como en la
diapositiva 9).

## 2. Cómo grabarse con la cámara

- **Celular horizontal**, 1080p o 4K a 30 fps, **cámara trasera** (mejor calidad). Que alguien lo
  sostenga o apóyalo en libros a la altura de los ojos.
- **Encuadre:** a ~1 m, del pecho hacia arriba, ojos en la línea de arriba (regla de tercios),
  centrado. Claude lo recorta y lo mueve en la edición.
- **Luz:** ventana **de frente**, nunca detrás. Fondo liso y claro, sin desorden. Todas las escenas
  de una persona en el **mismo lugar, con la misma ropa** (lisa, sin logos ni rayas finas).
- **Audio:** cuarto silencioso. Un **segundo celular** grabando voz sobre la mesa, fuera de cuadro,
  a 30–40 cm. Al empezar cada toma, **una palmada** frente a la cámara (sirve para sincronizar).
- **Mirada:** al lente, no a la pantalla. Para leer, pon la laptop con el texto justo detrás del
  celular, o grábalo frase por frase (Claude une los cortes).
- **Tomas:** una escena por archivo. Palmada → 2 s quieto → la escena → 2 s quieto. Dos o tres
  tomas seguidas en el mismo archivo; Claude elige la mejor.
- **Tono:** tranquilo y natural, como explicándole a un compañero (~150 palabras por minuto).
- **Nombres:** `cam-01-diego.mp4`, `cam-04-isaac.mp4`, `cam-06-alejandra.mp4`… y para el cierre
  `cam-11-diego.mp4`, `cam-11-alejandra.mp4`, `cam-11-isaac.mp4`. Si hay segundo celular, el audio
  con el mismo nombre: `cam-01-diego.m4a`.

## 3. Composición en la edición

- Cada bloque de una persona empieza con **su cara a pantalla completa** (1–2 s) y luego pasa a un
  **círculo abajo a la izquierda** (280 px, borde blanco de 6 px) mientras se ven las pantallas o los
  gráficos. Su nombre aparece la primera vez en una etiqueta mono: "DIEGO PARRALES · COMPUTACIÓN".
- En las escenas sin pantalla (1, 3, 9, 10) la cara puede ir al lado del gráfico, en un rectángulo
  redondeado (radio 24).
- Pantallas grabadas por Claude: 1920×1080, Edge al 125 %, tema claro, cursor lento.

---

## 4. Guion escena por escena

| # | Escena | Tiempo | En cámara |
|---|---|---|---|
| 1 | Gancho | 0:00–0:10 | Diego |
| 2 | Problema | 0:10–0:22 | Diego |
| 3 | Tomo | 0:22–0:32 | Diego |
| 4 | Demo web | 0:32–1:05 | Isaac |
| 5 | Pregunta trampa | 1:05–1:22 | Isaac |
| 6 | Llamar a Tomo | 1:22–2:02 | Alejandra |
| 7 | Tres canales | 2:02–2:35 | Alejandra |
| 8 | Arquitectura | 2:35–3:05 | Diego |
| 9 | Un archivo por artículo | 3:05–3:25 | Alejandra |
| 10 | Resultados y costo | 3:25–3:45 | Isaac |
| 11 | Cierre | 3:45–4:00 | Los tres |

### 1 · Gancho (0:00–0:10) · Diego
- **Dice:** "En la ESPOL hay doscientos sesenta y nueve artículos repartidos en cuatro reglamentos. Cuando tienes una duda, ¿en qué página está lo tuyo?"
- **Imagen:** gráficos sobre negro; Diego entra en la pregunta final.
- **Motion:** "269" cuenta de 0 a 269 en 1,2 s (Bricolage ExtraBold 360 px, blanco); debajo "artículos" en mono gris. Corte en el golpe: cuatro hojas blancas 3:4 suben con 80 ms de diferencia (GRADO, DISCIPLINA, BECAS, ADMISIÓN). En la pregunta, las hojas se desenfocan al 30 % y aparece Diego a pantalla completa diciendo "¿en qué página está lo tuyo?".
- **Sonido:** arranca la música con un golpe en el "269".

### 2 · Problema (0:10–0:22) · Diego
- **Dice:** "Buscar a mano toma tiempo. Y un chatbot cualquiera es peor: puede inventar la respuesta. Una respuesta inventada te puede costar una materia, o una beca."
- **Imagen:** `C01-pdf.mp4` (Claude) + Diego en círculo.
- **Motion:** clip en ventana de navegador (radio 24, sombra) sobre gris claro, girada 8° en perspectiva, acercamiento lento 100 → 108 %. En "inventar" se oscurece al 40 %. "una materia" y "una beca" golpean en grande (Bricolage ExtraBold 160 px).

### 3 · Tomo (0:22–0:32) · Diego
- **Dice:** "Por eso hicimos Tomo: un asistente que responde solo con los reglamentos oficiales, y siempre te dice el artículo y la página."
- **Imagen:** Diego a la izquierda, Tomo a la derecha.
- **Motion:** Tomo entra con rebote (0,6 → 1, giro −6° → 0°). "Tomo" se revela con máscara (Bricolage ExtraBold 220 px). Sube "Reglamentos ESPOL, con artículo y página.". En "el artículo y la página" se dibuja una línea debajo.

### 4 · Demo web (0:32–1:05) · Isaac
- **Dice:** "Preguntemos algo real: ¿qué pasa si repruebo una materia por tercera vez? Tomo busca en los reglamentos y responde en segundos. Cada frase lleva su cita, como este uno entre corchetes. Al tocarla, aparece el artículo exacto. Y con un clic más, se abre el PDF oficial en esa misma página. No tienes que creerle a Tomo: lo puedes comprobar."
- **Imagen:** Isaac a pantalla completa 1,5 s → `C02-pregunta-web.mp4` (Claude) con Isaac en círculo.
- **Motion:** escritura a 1,5×. Zoom 1 → 1,8× sobre [1] (600 ms). Círculo negro al 30 % en el cursor. Panel: etiquetas mono "Reglamento de Grado", "Art. 29", "pág. 9". PDF: vuelve a 1× con "pág. 9" arriba a la derecha.

### 5 · Pregunta trampa (1:05–1:22) · Isaac
- **Dice:** "¿Y si preguntas algo que no está en los reglamentos, como cuánto cuesta el parqueadero? Tomo no inventa: te dice que no tiene esa información. En nuestras pruebas: cero respuestas inventadas, en seis preguntas trampa."
- **Imagen:** `C03-trampa.mp4` (Claude) con Isaac en círculo, luego gráfico.
- **Motion:** zoom 1,6× sobre "No tengo esa información". Corte a negro: "0/6" (300 px); debajo en mono "respuestas inventadas en preguntas trampa".

### 6 · Llamar a Tomo (1:22–2:02) · Alejandra
- **Dice (antes):** "Y si prefieres hablar, puedes llamar a Tomo desde la página."
- **Llamada:** `C04-llamada-web.mp4` (Claude): se oye la pregunta y la respuesta real de Tomo (~25 s), sin cara.
- **Dice (después):** "Mientras Tomo habla, el artículo que cita se abre solo en la pantalla."
- **Motion:** tarjeta negra de 1,2 s "Llamar a Tomo". Subtítulos de Tomo en píldora negra. Al abrirse la fuente, salta la etiqueta "↗ Becas · Art. 35 · pág. 10". Música a −18 dB mientras habla Tomo.

### 7 · Tres canales (2:02–2:35) · Alejandra
- **Dice:** "Y no solo en la web. El mismo cerebro responde por WhatsApp, en el más uno, nueve cuatro cinco, tres tres cuatro, ocho tres tres cero. Haces la misma pregunta y llega la misma respuesta, con el artículo y el enlace al PDF en la página exacta. Y también contesta llamadas, con la misma voz."
- **Imagen:** diapositiva 9 animada; el celular muestra `C05-whatsapp.mp4` si existe o el chat animado; Alejandra en círculo.
- **Motion:** "Un cerebro, tres canales." a la izquierda; etiquetas WEB · WHATSAPP · TELÉFONO que se ponen negras al nombrarse; el número grande mientras se dice.
- **Si la voz del 945 no está configurada en Twilio:** Alejandra no dice la última frase y se quita TELÉFONO.

### 8 · Arquitectura (2:35–3:05) · Diego
- **Dice:** "Por dentro, todo es serverless en AWS. La página vive en Amplify. Cada pregunta pasa por API Gateway a una función Lambda. La Lambda consulta una Knowledge Base de Bedrock, que guarda los reglamentos en S3 Vectors, y Claude Haiku redacta la respuesta solo con lo que encontró. Polly pone la voz, y Twilio conecta WhatsApp y el teléfono."
- **Imagen:** diagrama de la diapositiva 5 + Diego en círculo.
- **Motion:** cada caja aparece al nombrarse (0,9 → 1, 350 ms) y se rellena de negro mientras se habla de ella. Flechas que se dibujan. Al final un punto recorre Estudiante → API → Lambda → Bedrock → Claude y vuelve.

### 9 · Un archivo por artículo (3:05–3:25) · Alejandra
- **Dice:** "El truco para que la cita sea exacta: no cortamos el PDF en pedazos al azar. Lo dividimos en un archivo por artículo, con su número y su página. Así Tomo nunca mezcla dos artículos."
- **Imagen:** Alejandra a la izquierda, animación a la derecha.
- **Motion:** una hoja de PDF se parte en tarjetas ("Art. 28 · pág. 9", "Art. 29 · pág. 9"…) que fluyen PDF → Dividir → Metadatos → S3; contador hasta "269 archivos".

### 10 · Resultados y costo (3:25–3:45) · Isaac
- **Dice:** "Lo medimos con veintiséis preguntas reales: veinticinco salieron con el artículo y la página correctos. Y como todo se cobra por uso, si nadie pregunta, casi no cuesta: evitamos los trescientos cincuenta dólares al mes de OpenSearch."
- **Imagen:** Isaac a la izquierda, números a la derecha.
- **Motion:** "25/26" cuenta desde 0; "USD 350 al mes" se tacha (400 ms); debajo "S3 Vectors: pago por uso".

### 11 · Cierre (3:45–4:00) · Los tres
- **Dicen:** "Soy Diego Parrales." / "Soy Alejandra Saquicela." / "Soy Isaac Quishpillo." y los tres juntos o uno: "Somos el Grupo 10. Pregúntale a Tomo." (si están juntos, grabarlo los tres en cuadro: `cam-11-grupo.mp4`).
- **Motion:** las tres caras en círculos suben una por una con nombre y carrera (Computación; Ciencia de Datos e IA; Inteligencia Artificial). Tarjeta final: Tomo saludando, "chat-reglamentos-grupo10-git.amplify.app", "WhatsApp +1 945 334 8330", "Mentores: Derek Guevara y Darwin · CIAP · ESPOL · 2026". 3 s y fundido a negro.

---

## 5. Sistema visual

| Uso | Color |
|---|---|
| Fondo oscuro / claro | `#000000` / `#F7F7F7` |
| Texto principal | `#0A0A0A` sobre claro, `#FFFFFF` sobre oscuro |
| Texto secundario | `#737373` sobre claro, `#8A8A8A` sobre oscuro |
| Líneas | `#E4E4E4` |
| Colgar | `#DC2626` |
| WhatsApp | `#D9FDD3`, `#25D366` |

- **Tipografía:** Bricolage Grotesque (números y titulares, 120–360 px), Inter (texto, 40–48 px), JetBrains Mono en mayúsculas +14 % (etiquetas, 18–28 px).
- **Movimiento:** entradas 450 ms `cubic-bezier(0.22, 1, 0.36, 1)` subiendo 24 px; salidas 250 ms; texto palabra por palabra (60 ms); Tomo siempre con rebote; zooms ≤ 1,8× en 600 ms; cortes al ritmo y cortina de 400 ms entre claro y oscuro; márgenes de 96 px.
- **Caras:** corrección de color suave para que los tres se vean parecidos; círculo de 280 px con borde blanco de 6 px y sombra.
- **Subtítulos:** Inter 40 px, blanco en píldora negra al 80 %, abajo a 96 px; máximo 2 líneas de 42 caracteres; sacados del audio grabado.
- **Música:** electrónica mínima o lo-fi, 100–110 BPM, sin voces (YouTube Audio Library o Pixabay Music, 2 opciones). −20 dB bajo la voz, −18 dB bajo Tomo.

---

## 6. Entrega

Todo a una carpeta de **Google Drive** llamada **Video Tomo · crudos**, con los nombres de abajo.
Archivos **originales** (app de Drive o drive.google.com), **nunca por WhatsApp**, que comprime el
video. La carpeta se comparte con "Cualquier persona con el enlace" y el **enlace se envía por
WhatsApp al coordinador del video**, que la descarga a `video/crudos/`.

```
Video Tomo · crudos/          (lo sube el equipo)
  cam-01-diego.mp4  cam-02-diego.mp4  cam-03-diego.mp4  cam-08-diego.mp4
  cam-04-isaac.mp4  cam-05-isaac.mp4  cam-10-isaac.mp4
  cam-06-alejandra.mp4  cam-07-alejandra.mp4  cam-09-alejandra.mp4
  cam-11-diego.mp4  cam-11-alejandra.mp4  cam-11-isaac.mp4  (o cam-11-grupo.mp4)
  *.m4a con el mismo nombre si usaron un segundo celular para el audio
  C05-whatsapp.mp4              (opcional)
  musica/opcion-1.mp3  musica/opcion-2.mp3

video/crudos/                 (lo graba Claude)
  C01-pdf.mp4  C02-pregunta-web.mp4  C03-trampa.mp4  C04-llamada-web.mp4  C07-movil.mp4
  diapositivas/*.png
```
