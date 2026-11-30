# DER — Desarma · Entiende · Repara

**DER** es una plataforma web para aprender mecánica de motocicletas. El nombre deletrea su método, que es el mismo de un buen mecánico:

| | Paso | En la plataforma |
|---|---|---|
| **D** | **Desarma** | Explorar la moto pieza por pieza en el simulador 3D: despiece, rayos X y cada sistema por separado. |
| **E** | **Entiende** | Lecciones cortas, actividades y evaluaciones con retroalimentación. |
| **R** | **Repara** | Desafíos: diagnosticar y arreglar fallas reales en el taller virtual. |

En inglés el acrónimo se mantiene: *Disassemble · Examine · Repair*. El lema del acceso es «Antes de acelerar, entiende tu máquina»: une la emoción de manejar con la responsabilidad de conocer la moto.

Incluye un curso por módulos, evaluaciones, desafíos prácticos en un simulador 3D de la Bajaj Pulsar NS200, y paneles para docentes y administradores. Usa **Node.js + Express** (API REST) y **MySQL** (base de datos).

## Cómo ejecutarlo (primera vez)

Necesitas **Node.js 18 o superior** y **MySQL/MariaDB encendido** (por ejemplo XAMPP → botón *Start* en MySQL).

```bash
cd backend
npm install                  # 1) instala las dependencias
cp .env.example .env         # 2) crea tu configuración (en Windows: copy .env.example .env)
#    abre .env y completa:
#      DB_USUARIO y DB_CLAVE            (en XAMPP: root y vacío)
#      ADMIN_NOMBRE, ADMIN_CORREO, ADMIN_CLAVE   → tu cuenta de administrador (clave de 8+ caracteres)
npm run db:setup             # 3) crea la base "simulador_motos", carga el curso y crea tu administrador
npm start                    # 4) enciende el servidor
```

Abre **http://localhost:3000** en el navegador. Las siguientes veces solo necesitas `npm start` dentro de `backend/`.

### Acceso directo en el escritorio (Windows)

`Iniciar DER.bat` (en la raíz del proyecto) enciende MySQL de XAMPP si está apagado, arranca el servidor y abre el navegador; si DER ya estaba encendido, solo abre la página. Para tenerlo en el escritorio: clic derecho sobre el archivo → *Enviar a* → *Escritorio (crear acceso directo)*; luego, en las *Propiedades* del acceso directo → *Cambiar icono* → `assets/logo/der.ico`. No cambies el nombre de `index.html`: el servidor lo busca con ese nombre.

### Cuentas (no hay usuarios de mentira)

La base arranca con **una sola cuenta: el administrador que definiste en `.env`**. A partir de ahí:

1. El **administrador** entra (rol *Administrador* en la pantalla de acceso) y crea a los **docentes** en *Gestión de usuarios*.
2. Cada **docente** entra y crea las cuentas de sus **estudiantes**.
3. Los **estudiantes** entran con el correo y la contraseña que les dio su docente.

Al ingresar se elige el rol (Estudiante, Docente o Administrador) y el servidor comprueba que la cuenta sea de ese rol.

> ¿Ya tenías la base con los usuarios de demostración de la versión anterior? Ejecuta `npm run db:reset` una vez: borra todo y la deja limpia con tu administrador.

Guía detallada, solución de problemas y la lista completa de la API: [`backend/README.md`](backend/README.md). Diseño de la base de datos con diagrama: [`backend/database/DISENO.md`](backend/database/DISENO.md).

## Qué hace la plataforma

Curso con **3 módulos progresivos** (básico, intermedio, avanzado). Cada módulo tiene 10 lecciones, 2 actividades, una evaluación de 10 preguntas y un desafío práctico en el simulador 3D.

Para pasar al siguiente módulo el estudiante debe, en orden: completar lecciones y actividades → aprobar la evaluación (70 % o más, configurable) → superar el desafío práctico. Son **dos registros independientes** (evaluación y desafío); el módulo solo se completa con ambos.

- **Estudiante:** tarjetas de módulos con 6 estados (Bloqueado, Disponible, En progreso, Evaluación pendiente, Desafío práctico pendiente, Completado y aprobado), lecciones, actividades, evaluación con navegación y retroalimentación, historial y simulador libre.
- **Docente:** maneja el curso completo: progreso académico por estudiante (detalle de intentos y desafíos, aviso de posibles dificultades), **Módulos del curso** (lecciones, actividades, evaluación y módulos nuevos), reportes de uso, ajustes, y alta y edición de estudiantes.
- **Administrador:** todo lo anterior + el porcentaje mínimo de aprobación, y creación y desactivación de docentes y administradores.

### Qué valida el servidor (y por qué no se puede "hackear" desde el navegador)

El navegador solo muestra pantallas; **las reglas viven en el servidor**:

- Las contraseñas se guardan con hash **bcrypt**; la sesión es un token firmado (JWT) que el servidor revisa en cada petición.
- **Desbloqueos:** el servidor calcula qué módulos están abiertos. Intentar estudiar, evaluar o abrir un desafío de un módulo bloqueado devuelve error 403, aunque se modifique el código del navegador.
- **Evaluaciones:** el servidor sortea las preguntas y las califica. Las respuestas correctas **nunca** viajan al navegador hasta que se entrega la evaluación.
- **Actividades:** también se comprueban en el servidor.
- **Desafíos:** el servidor abre la sesión y mide el tiempo; al terminar verifica el registro de acciones (todos los pasos en orden, la pieza correcta en cada paso, tiempos posibles). Errores y pistas se calculan desde ese registro, no desde lo que diga el navegador.
- **Permisos por rol:** un estudiante no puede ver reportes, ni el banco de preguntas, ni cuentas de otros.

### Los desafíos
Cada desafío es un archivo de datos en `simulador/desafios/` (qué piezas faltan al empezar, pasos, pistas, mensajes de error). El motor `simulador/desafio-runtime.js` valida **condiciones**, no clics: pieza correcta seleccionada, pieza instalada, orden de montaje, motor que arranca/avanza/se mantiene estable, y que la moto quede completa al final. Las acciones incorrectas se explican, se pueden deshacer y se cuentan como errores.

| Módulo | Desafío | Qué demuestra |
|---|---|---|
| 1 | La moto no arranca (falta la bujía) | Reconocer una pieza y su función |
| 2 | El motor gira pero la moto no avanza (faltan piñón y cadena) | Seguir el recorrido de la fuerza y montar en orden |
| 3 | Se apaga sola y se calienta (regulador + tapa del radiador) | Relacionar síntomas con componentes de dos sistemas y reparar una falla a la vez |

### Más prácticas en el simulador
- **Revisión preventiva (R):** llega una moto con fallas escondidas y el estudiante revisa 10 puntos (llantas, cadena, frenos, aceite, refrigerante, batería, bujía, luces y suspensión) antes de que fallen. También trae el plan de mantenimiento y la diferencia entre mantenimiento correctivo, preventivo y predictivo.
- **Cambio de aceite paso a paso (pestaña «Aceite» de la revisión):** 12 pasos en el taller con bandeja, tapón con arandela nueva, filtro, embudo, botella y mirilla con marcas MÁX y MÍN, y al final la calculadora del próximo cambio y tres preguntas.
- **Sistema eléctrico:** los cables muestran el sentido de la corriente y cada componente tiene su nombre.
- **Orden de montaje real:** no se puede poner una pieza antes de la que la sostiene.

### Pista de pruebas: manejar la moto (botón «Manejar» o tecla J)
La moto sale a una pista con recta, curvas, horquilla, bordillos, tablas de frenado y letreros de velocidad. Se maneja con los mismos controles del simulador (**E** motor, **W** acelera, **Espacio** frena, **Shift** embrague, **↑ ↓** marchas) y **A D** o **← →** para girar; en celulares hay botones táctiles. Es la misma simulación del motor y la transmisión: abajo se ve el camino de la fuerza (motor → embrague → caja → cadena → rueda), los cuatro tiempos y la temperatura, y con la cámara lateral y los rayos X se ve el pistón y la cadena mientras la moto anda. Trae siete misiones cortas y cronómetro de vuelta. La forma de la pista y la dinámica están en `simulador/js/pista.js`; la escena y el tablero, en `simulador/js/manejo.js`.

**Prueba de manejo después de un arreglo:** desde el panel del taller, al terminar el cambio de aceite o al superar un desafío. La moto sale apagada y una lista se marca sola con lo que pasa de verdad (enciende, avanza, cambia, frena desde más de 30 km/h, luces, carga de la batería, temperatura y 400 m recorridos). Usa el estado real de la moto: si algo quedó mal, la prueba lo muestra. En los desafíos es opcional y no cambia la nota.

**Crear un desafío nuevo:** copia `d1-bujia.js`, cambia el contenido, añade el `<script>` en `index.html` y `simulador/simulador.html`, y ejecuta `npm run db:reset` (o inserta sus pasos en la base). No hay que tocar el motor ni el resto del simulador.

## Diseño y animaciones

Tema oscuro de taller (fondo carbón, acento rojo, etiquetas técnicas) definido con variables en `css/base.css`: cambiar `--accent` cambia el color de toda la plataforma. Las animaciones usan **anime.js v4** y viven en un solo archivo, `js/ui/motion.js`: entrada de la pantalla de acceso, tacómetro que reacciona al escribir / al error / al acceso correcto, entrada escalonada de tarjetas, barras de progreso que se llenan y chispas al superar una evaluación o un desafío. Si el sistema del usuario pide "reducir movimiento", se desactivan solas.

### Cuentas por cuenta propia, recuperación y edición

- **Crear cuenta** (pantalla de acceso): se elige **Estudiante** o **Docente** y se pide una **pregunta de seguridad**.
  - **Estudiante:** la cuenta queda lista y entra de una vez.
  - **Docente:** la persona escribe quién es (institución y materia) y queda como **solicitud**. No puede entrar hasta que un **administrador la apruebe** en «Gestión de usuarios» (aparece un aviso con el número de solicitudes). Si la rechaza, la solicitud se borra y el correo queda libre. Así nadie se da permisos de docente a sí mismo.
  - La cuenta de **administrador** nunca se puede pedir: solo la crea otro administrador.
- **¿Olvidaste tu contraseña?**: la persona escribe su correo, responde su pregunta de seguridad y define una contraseña nueva, sin depender del administrador. La respuesta se guarda con hash, igual que la contraseña.
- **Mi cuenta** (barra superior, todos los roles): cambiar la contraseña y definir o cambiar la pregunta de seguridad. Las cuentas creadas por un docente o administrador no tienen pregunta hasta que la persona la agrega aquí.
- **Editar** (Gestión de usuarios): el docente edita nombre, correo y contraseña de sus estudiantes; el administrador edita a cualquiera y además cambia el rol.

Si tu base se creó con una versión anterior, ejecuta `npm run db:setup` una vez: agrega las columnas nuevas **sin borrar nada**.

### Módulos del curso (docente)

Todo lo de un módulo se arma en **una sola pestaña, *Módulos del curso***:
- A la izquierda, la lista de módulos y **+ Nuevo módulo**. A la derecha, el módulo elegido en el mismo orden que lo recorre el estudiante: **① Lecciones → ② Actividades → ③ Evaluación → ④ Desafío 3D**.
- Cada elemento tiene **↑ ↓** (ordenar), **✏️** (editar) y **🗑** (eliminar); al final de cada sección, **+ Agregar…**. Hacer clic sobre un elemento también lo abre.
- Los formularios se abren en un **panel lateral** con la pestaña **👁 Vista del estudiante**, para ver cómo quedará antes de guardar. Si se cierra con cambios sin guardar, el programa pregunta.
- **Lecciones**: título, contenido en párrafos, ideas clave y videos (subidos o por enlace). **Actividades**: *Relacionar* u *Ordenar pasos*, con video opcional. **Evaluación**: preguntas de selección múltiple, verdadero/falso o situación, con video opcional y posición.
- Un módulo nuevo nace en **borrador** (los estudiantes no lo ven) y muestra qué le falta para publicarse: al menos 1 lección y 1 pregunta. Los módulos nuevos no tienen desafío 3D: se completan aprobando la evaluación.
- El docente también maneja **Ajustes**. El administrador solo es necesario para crear docentes y administradores.

### Banco de preguntas, evaluación y videos

- **La evaluación usa TODAS sus preguntas, en el orden en que aparecen en la sección ③ Evaluación.** Si el docente agrega la pregunta 11, la evaluación pasa a tener 11. Con ↑ ↓ se cambia el orden, y al crear una pregunta se elige su posición (por defecto, al final).
- Si el banco cambia mientras un estudiante tiene una evaluación abierta sin enviar, esa evaluación se rehace con las preguntas nuevas la próxima vez que la abra.
- **Video en cualquier pregunta** (*Video de apoyo* en el editor de la pregunta), sin límite de preguntas con video. El estudiante lo ve encima de las opciones.
  - **Subir desde el computador**: botón *Subir video desde mi computador* (MP4, WebM u OGG; máximo 100 MB, ajustable con `VIDEO_MAX_MB` en `.env`). El archivo se guarda **en la base de datos** (tablas `medios` y `medios_partes`), así no se pierde cuando el servidor se reinicia; su dirección sigue siendo `assets/videos/<nombre>`. Los videos ya subidos se pueden elegir de la lista para reutilizarlos en otras preguntas. Todos los archivos subidos comparten un tope de 2 GB (`MEDIOS_MAX_MB`).
  - **O pegar un enlace** de YouTube, Vimeo o Google Drive (compartido como "cualquier persona con el enlace").
  - Los videos subidos no necesitan internet; los enlaces sí.

### Evaluación y cierre del curso

- Elegir una respuesta ya no vuelve a dibujar la pantalla (sin parpadeo y sin reiniciar el video de la pregunta); al cambiar de pregunta solo se desliza la pregunta.
- **Finalizar evaluación** aparece únicamente en la última pregunta.
- Al completar un módulo aparece el botón **Ir al Módulo siguiente**. Al completar el último, una **felicitación grande** de curso aprobado con el resultado de cada módulo.

### Tema e idioma

El control flotante de la esquina inferior izquierda cambia entre **modo oscuro y claro** y entre **español e inglés**; la elección se guarda en el navegador. Los colores de ambos temas están en `css/base.css` y las traducciones en `js/core/i18n.js`. El inglés cubre la portada, el acceso, el registro, la recuperación, Mi cuenta, las barras y las pestañas; el contenido del curso (lecciones y preguntas) vive en la base de datos y está en español.

### Marca, portada y acceso con video

**Logo.** El logo de DER (una moto de pista de lado más la palabra DER con tres barras rojas) se inserta con `js/ui/logo.js`: cualquier `<span data-logo="horizontal">` o `<span data-logo="moto">` recibe el dibujo al iniciar, gracias a `App.Logo.mount()` en `js/app.js`. Las letras toman el color del texto, así que se ven bien en tema oscuro y en tema claro. Los archivos sueltos (PNG, SVG e íconos de la pestaña) están en `assets/logo/`.

**Portada.** Sin sesión, lo primero que se ve es la portada (`#intro` en `index.html`, `css/cine.css`, `js/ui/cine.js`): el video de la Pulsar NS200 en bucle, con un botón para pausarlo. El título **deletrea D-E-R**: las iniciales salen primero y en rojo, y luego cada palabra se despliega desde su letra. Más abajo, «Cómo funciona» muestra tres clips del simulador (despiece, motor en rayos X y freno al rojo), que solo se reproducen mientras se ven. Después vienen el motor de cuatro tiempos animado (`js/ui/engine.js`) y los módulos.

**Acceso.** En el acceso pasan tomas reales de pilotos en carretera y en pista, con el lema «Antes de acelerar, entiende tu máquina». Abajo a la izquierda está el **tablero del piloto**: el tacómetro, una barra de rpm de 20 luces que parpadea cerca del corte, la velocidad en grande (brilla más cuanto más rápido), la marcha (salta al cambiar) y la inclinación (se pone roja pasando 35°). Todo sigue el video con valores aproximados (`assets/cine/acceso.json`).

**Videos.** Están en `assets/cine/`; en `herramientas/videos/` está de dónde sale cada uno y cómo rehacerlos. Si el usuario tiene activado «reducir movimiento» en su sistema, se muestran las imágenes fijas. Si falta un video, la pantalla queda con su fondo normal.

## Estructura del proyecto

```
taller-virtual-motos/
├─ index.html                  Estructura de las vistas (login, estudiante, admin, simulador)
├─ css/                        Estilos
├─ js/                         FRONTEND
│  ├─ core/                    config (dirección de la API), storage (solo el token), utils, api.js (fetch)
│  ├─ services/guides.js       Guías (las edita el docente; viven en la base de datos)
│  ├─ services/                Hablan con la API: auth, users, course, progress, exams, activity, challenges
│  ├─ ui/                      motion.js (animaciones con anime.js), gauge.js (tacómetro), components.js (barras, chips, avisos)
│  ├─ vendor/animejs/          anime.js v4 (licencia MIT)
│  ├─ views/                   login, student, learn (lecciones/actividades), exam, admin, simulator
│  └─ app.js                   Arranque y enrutador
├─ simulador/                  Simulador 3D + motor de desafíos (desafio-runtime.js, desafios/)
│  └─ js/                      taller, herramientas, revisión, cambio de aceite, vista eléctrica, pista.js y manejo.js (pista de pruebas)
└─ backend/                    SERVIDOR Y BASE DE DATOS
   ├─ database/                schema.sql, datos/curso.json, DISENO.md, MER (PDF)
   ├─ scripts/db-setup.js      Crea y llena la base de datos
   ├─ src/                     API: routes/ → services/ → db/  (+ middleware/, config/)
   └─ tests/                   Pruebas automáticas (npm test)
```

Flujo: `views` → `services` (frontend) → **API** → `routes` → `services` (backend) → **MySQL**.

## Pruebas

```bash
cd backend && npm test
```
Corre las pruebas de la API contra una base de datos de pruebas aparte con usuarios de ejemplo (nunca toca la tuya), la plataforma completa de punta a punta (interfaz + servidor + base de datos), el motor de desafíos y el tutor con IA (este último **sin internet**: simula a Gemini, así que no gasta tu clave).

### Tutor con inteligencia artificial (Google Gemini)

Un asistente educativo para los estudiantes (botón «¿Dudas? Pregúntale al tutor»):
- **Enseña, no resuelve:** explica conceptos con ejemplos, da pistas y hace preguntas. Si le piden la respuesta de una actividad o una evaluación, no la da: guía al estudiante para que llegue solo.
- **Conoce el curso:** el servidor le pasa el texto y las ideas clave de la lección donde está el estudiante.
- **Reglas que la IA no puede saltarse** (las aplica el servidor antes de llamarla): se pausa mientras el estudiante tiene una evaluación abierta, tiene un límite de preguntas cada 24 horas y el docente lo puede apagar en «Ajustes».
- **El docente ve las dudas** de los estudiantes en «Reportes de uso» (qué preguntan y en qué módulo), para reforzar esos temas en clase.
- **Seguridad de la clave:** la clave de Gemini va en `backend/.env` (`GEMINI_API_KEY`) o la guarda el administrador desde *Ajustes* (cifrada en la base de datos; tiene prioridad sobre la del `.env`). El navegador le pregunta a nuestro servidor y el servidor a Google: la clave nunca llega al navegador.
- Se guarda solo la pregunta (no la respuesta) en la tabla `tutor_consultas`.

## Límites conocidos

- El simulador 3D corre en el navegador del estudiante. El servidor verifica que el registro del desafío sea coherente (pasos, orden, tiempos), lo que hace muy difícil hacer trampa, pero un estudiante con muchos conocimientos podría fabricar un registro creíble. Para evaluaciones de alto riesgo, el docente puede supervisar en vivo.
- Los scripts del frontend son clásicos (no módulos ES). El script principal del simulador sigue dentro de `simulador.html`.
- Para publicarlo en internet: usa HTTPS, define `NODE_ENV=production` y un `JWT_SECRETO` propio en `.env`, y quita `null` de `CORS_ORIGENES`.

## Hoja de ruta

1. ✅ Módulos, progresión y estados.
2. ✅ Evaluaciones: 30 preguntas, calificación, intentos y umbral configurable.
3. ✅ Desafíos con validador de objetivos.
4. ✅ Backend (Node + Express) y base de datos MySQL con validación en el servidor.
5. ⏳ Gestión de lecciones y actividades desde el panel, restablecer contraseñas, reportes ampliados y guías paso a paso.
