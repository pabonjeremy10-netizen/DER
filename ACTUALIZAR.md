# Cómo aplicar esta versión

1. Detén el servidor (**Ctrl + C** en su terminal).
2. Descomprime el zip. Copia a la carpeta nueva:
   - tu archivo `backend\.env`
   - tus videos subidos: el contenido de `assets\videos\` de la versión anterior
   - tus imágenes subidas (si ya tenías): `assets\imagenes\`
3. Abre la terminal en **`taller-virtual-motos\backend`** (ahí está `package.json`) y ejecuta:
   ```bash
   npm install
   npm run db:setup     # no borra nada; agrega lo que falte
   npm start
   ```
4. Abre http://localhost:3000 y recarga con **Ctrl + F5**.

**Atajo para la versión 23:** si ya tienes la v22 de DER funcionando, basta con reemplazar la carpeta `simulador` por la nueva y copiar `Iniciar DER.bat` (raíz) y `assets\logo\der.ico`. No hay cambios en la base de datos ni en el backend. El archivo de la página se debe seguir llamando `index.html`.

## Versión 28 (las imágenes y videos subidos ya no se pierden en Render)

**Para publicarla:** copia los archivos del zip encima de tu carpeta del repositorio, haz *Commit* y *Push*, y que quien maneja Render haga *Manual Deploy* si no se publica solo. **No hay que correr nada en la base:** el servidor crea solo las tablas nuevas la primera vez que alguien sube un archivo.

- **Imágenes y videos en la base de datos.** Antes se guardaban en el disco del servidor (`assets/imagenes/` y `assets/videos/`), y en Render ese disco se borra cada vez que el servidor se reinicia o se publica una versión nueva. Ahora cada archivo se parte en trozos de 256 KB y se guarda en TiDB (tablas nuevas `medios` y `medios_partes`), junto con el resto de los datos. No se pierden.
- **La dirección no cambia:** sigue siendo `assets/imagenes/<nombre>` y `assets/videos/<nombre>`. Los archivos que vienen dentro del proyecto se siguen entregando desde la carpeta; los subidos, desde la base. Los videos se pueden adelantar y atrasar.
- **Límites para no llenar la base gratuita** (5 GB; si se llena, TiDB bloquea toda la plataforma): video de máximo **100 MB** (`VIDEO_MAX_MB`), imagen de máximo 20 MB (`IMAGEN_MAX_MB`) y **2 GB en total** para todos los archivos (`MEDIOS_MAX_MB`). Para videos largos sigue siendo mejor un enlace de YouTube (puede ser «No listado») o de Google Drive.
- Los archivos que se subieron a Render **antes** de esta versión ya se perdieron: hay que volver a subirlos una vez.
- Prueba nueva: `tests/medios.test.js` (7 pruebas, sin base de datos real). `npm test` ahora corre 5 archivos.

## Versión 27 (piloto realista, tutor con clave desde la plataforma y chat más cómodo)

**Para publicarla:** copia los archivos encima de tu carpeta del repositorio, haz *Commit* y *Push*. No hay cambios en la base de datos (la clave se guarda en la tabla `ajustes_generales`, que ya existe).

- **Tutor: la clave de Gemini se cambia desde la plataforma.** En *Ajustes › Tutor con inteligencia artificial* el **administrador** pega una clave nueva y pulsa «Probar y guardar clave»: el servidor la prueba con Google antes de guardarla y la guarda **cifrada** (AES-256-GCM con una llave que sale de `JWT_SECRETO`). Ya no hace falta entrar a Render para cambiarla. Si se quita, vuelve a usar `GEMINI_API_KEY` del servidor.
- **Tutor: causa del error a la vista.** Si Google rechaza la clave, docente y administrador ven la causa en palabras simples (clave bloqueada por quedar expuesta, borrada o mal copiada, con restricciones, API apagada, proyecto suspendido…). Botón «Revisar conexión con Google». El estudiante solo ve «El tutor no está disponible en este momento. Avísale a tu docente.»
- **Chat del tutor:** ventana más grande y cuadro de escritura de 3 líneas que crece hasta 200 px, con letra de 15,5 px, contador de caracteres y las sugerencias se esconden mientras escribes. Si una pregunta falla, vuelve al cuadro completa y visible.
- **Piloto de la pista (simulador/js/piloto.js):** cuerpo con volumen real (pecho, cintura, cadera, bíceps, cuádriceps, pantorrillas), traje de cuero con franjas, costuras, perforado y «DER» en la espalda; protecciones rígidas (hombros, codos, rodillas, espinilleras) y deslizadores; guantes con cinco dedos articulados (índice y medio en el embrague y el freno); botas con suela, puntera y talonera; casco con forma real, mentonera, visor iridiscente con marco, ventilaciones y alerón.
- **Piloto vivo:** respira más rápido después de un esfuerzo, la cabeza se estabiliza y mira la curva, el viento la sacude a alta velocidad, se agacha detrás de la cúpula, carga los brazos al frenar y abre la rodilla interior en las curvas. **Detenido baja el pie izquierdo al piso** (la moto se apoya un poco en él), se endereza, mira a los lados y cambia el peso. Al cambiar de marcha corta el gas, usa el embrague y golpea la palanca.

## Versión 26 (gráficos nuevos de la pista de pruebas)

Solo cambia el simulador: `simulador/simulador.html`, `simulador/js/manejo.js`, `simulador/js/pista.js`, `simulador/js/piloto.js` y el archivo nuevo `simulador/js/entorno.js`. No hay cambios en la base de datos.

- Cielo con gradiente, sol y nubes animadas; niebla exponencial; reflejos del cielo en metales y visor; sombras suaves.
- Terreno con colinas, asfalto con grano, huellas de goma, grietas y pintura gastada; bordillos de concreto, orillas de grava, guardarraíles, hierba que se mece, árboles de copas orgánicas y cordillera en la bruma.
- Piloto nuevo con cinemática inversa: manos en los puños y pies en los posapiés; se cuelga en las curvas, mira el vértice, respira, vibra con el motor, se echa atrás al acelerar y adelante al frenar; acciona el embrague con la mano izquierda y la palanca con el pie izquierdo.
- Sensación de velocidad: el ángulo de visión se abre con los km/h, la cámara vibra con las rpm, líneas de viento, humo del escape y humo de llanta al patinar en la salida.
- Los ajustes de luz, colores, niebla y vegetación están juntos al inicio de `simulador/js/entorno.js` (objeto `AJUSTES`).

## Versión 25 (mejoras pedidas: acceso, tutor, cambio de aceite, pista de pruebas, Google)

**Para publicarla:** copia los archivos nuevos encima de tu carpeta del repositorio (la que está conectada a GitHub Desktop), haz *Commit* y *Push*. Render la publica solo en 2 a 4 minutos. **No hay que correr `db:setup` en TiDB**: al arrancar, el servidor agrega solo la columna nueva (`tutor_consultas.respuesta`). En el PC sí puedes correr `npm run db:setup` si quieres.

- **Portada y acceso separados:** la página guarda dónde estás (`#acceso`, `#registro`). Si recargas en el inicio de sesión, te quedas ahí.
- **Gestión de usuarios:** el título del formulario cambia con el rol elegido (Agregar estudiante / docente / administrador).
- **Tutor con historial:** pestaña «🕘 Historial» con todas tus preguntas y lo que respondió el tutor, con buscador y «Preguntar de nuevo sobre esto».
- **Google** (opcional, con `GOOGLE_CLIENT_ID` en Render; ver DESPLIEGUE.md): primero se registra en **Crear cuenta** (con Google o a mano) y después entra como quiera, con Google o con correo y contraseña. El docente queda como solicitud hasta que el administrador la apruebe.
- **Cambio de aceite:** tapón de drenaje con cabeza hexagonal, rosca e imán; arandelas de cobre con hueco (ya no «monedas»); filtro de papel plisado; tapa del filtro con orejas para los pernos y o-ring. Etiquetas que dicen qué es cada pieza en cada paso. Los tornillos que se quitan vuelan a una **bandeja magnética** a la vista, y de ahí salen al volver a ponerlos.
- **Motor por dentro:** el gas del cilindro se ve encima del pistón (azul entra, ámbar se comprime, explosión naranja con luz, gris sale). Ya no se pinta todo el cilindro.
- **Transmisión:** sin guardacadena; piñón y corona con dientes de verdad, ventanas de alivianado y tuercas.
- **Pista de pruebas como juego:** dos pistas (🏁 *Recta de arrancada* con semáforo, 0-100 y 400 m, y 🌀 *Circuito de curvas*), piloto con traje y casco que se inclina con la moto, cámara en **primera persona**, sol con sombra, tacómetro redondo con luz de cambio, aviso grande de curva («¡FRENA!») y menos texto. Modo **Asistido** (gira, frena antes de las curvas y embrague automático) o **Pro** (todo manual: se apaga si sueltas el embrague sin gas, la marcha no entra con el motor empujando, no deja reducir si se pasa de vueltas). Se quitó «Rayos X». **Al salir, la moto se apaga** (y su sonido). Teclas nuevas: P pista, R reiniciar.

## Versión 24 (lista para publicar en internet)

Solo cambian 4 archivos del backend y `.env.example`. No hay cambios en la base de datos ni en el simulador.

- El servidor acepta el puerto que asigna la nube (`PORT`); en el PC sigue usando `PUERTO`.
- Conexión cifrada a la base de datos en la nube con `DB_SSL=true` (TiDB Cloud la exige). En XAMPP se deja vacío.
- En Render, el límite de intentos de login vuelve a ser por persona (antes todos compartirían la IP del proxy). En otra nube: `CONFIAR_PROXY=1`.
- Guía nueva paso a paso: **`DESPLIEGUE.md`** (GitHub + Render + TiDB Cloud, y cómo actualizar).

## Versión 23 (las dos versiones juntas, cambio de aceite corregido y pista de pruebas)

Cambian el simulador (carpeta `simulador`), el README y el acceso directo de Windows. No hay cambios en la base de datos ni en el backend.

**Una sola versión**
- Había dos versiones 22: la de la plataforma DER (logo, portada con el video de la Pulsar, acceso con tomas reales y tablero del piloto) y la del simulador (revisión preventiva, vista eléctrica, cambio de aceite, orden de montaje y tornillos sobre la pieza). Ahora están juntas. Los historiales de las dos están más abajo.

**Cambio de aceite: la botella ya no estorba**
- La botella de aceite nuevo solo aparece cuando se usa: al preparar los materiales y al echar el aceite. Después se guarda.
- Su lugar en el piso es ahora junto a la rueda delantera, fuera de lo que muestran las cámaras de cada paso. Antes quedaba entre la cámara y el tapón de drenaje (tapaba el trabajo) y en el paso de la arandela la cámara quedaba dentro de la botella.
- Si en medio del cambio de aceite se quita o se pone otra pieza, el cambio de aceite se cierra y se lleva sus cosas (bandeja, botella, embudo): no se quedan en el taller.
- Al terminar aparece el botón **Prueba de manejo**.

**Pista de pruebas: mini juego (botón «Manejar» de la barra, o tecla J)**
- La moto sale a una pista de 835 m con recta, curvas, horquilla y chicana, bordillos, tablas de frenado (100 y 50 m), letreros de velocidad aconsejada, conos y árboles.
- Se maneja con los mismos controles del simulador: **E** motor, **W** acelera, **Espacio** frena, **Shift** embrague, **↑ ↓** marchas, y además **A D** o **← →** para girar. En celulares y tabletas aparecen botones táctiles (Gas, Freno, Embrague, Marcha + y −, Motor, ◀ ▶).
- Es la misma simulación del simulador: el embrague patina al arrancar, cada marcha tiene su relación, el motor se pasa de vueltas, el freno hunde la horquilla. La moto se inclina en las curvas según la velocidad (tan φ = v²/g·r) y el pasto la frena si se sale de la vía.
- Abajo se ve el **camino de la fuerza** (Motor → Embrague → Caja → Cadena → Rueda) iluminado cuando pasa la fuerza, el tacómetro, los cuatro tiempos, la temperatura, el voltaje y la inclinación.
- **Cámaras (C):** detrás, lado, motor y frente. En «Lado» y «Motor» se activan los rayos X (tecla I) para ver el pistón, el cigüeñal y la cadena mientras la moto anda. Con el mouse se puede girar la cámara alrededor de la moto en movimiento.
- **Dirección automática (G):** la moto sigue la vía sola y el estudiante maneja acelerador, embrague, marchas y freno. Viene encendida en pantallas táctiles.
- **Siete misiones:** encender, meter primera con el embrague, arrancar, subir a tercera, llegar a 60 km/h, frenar antes de una curva cerrada y dar una vuelta. Después, cronómetro y mejor vuelta.

**Prueba de manejo después de un arreglo**
- Botón **Prueba de manejo** en el panel del taller, al terminar el cambio de aceite y al superar un desafío.
- La moto sale apagada a la pista y una lista se marca sola con lo que pasa de verdad: enciende, avanza en primera, sube a tercera, frena desde más de 30 km/h (mide la distancia), faro y piloto, la batería carga, la temperatura se mantiene y recorre 400 m.
- Usa el estado real de la moto: si falta una pieza o quedó mal, la prueba lo muestra (por ejemplo, sin cadena: «El motor acelera pero la fuerza no llega a la rueda»). Al final dice si el arreglo funcionó y permite volver al taller o seguir manejando.
- En los desafíos la prueba es opcional y no cambia la nota: el resultado ya se envió al servidor.

**Windows**
- `Iniciar DER.bat` enciende MySQL de XAMPP si está apagado, arranca el servidor y abre el navegador. Con `assets\logo\der.ico` se le pone el ícono de DER al acceso directo del escritorio.

## Historial de la versión del simulador

### Simulador v22 (orden de montaje, tornillos sobre la pieza y cambio de aceite más completo)

Solo cambia el simulador (carpeta `simulador`). No hay cambios en la base de datos ni en el backend.

**Orden de montaje (como en la vida real)**
- Ya no se puede poner una pieza antes que la que la sostiene. Por ejemplo: la llanta antes que el rin, la cadena antes que la corona, el eje antes que la rueda, el caliper antes que el disco, el cilindro antes que el pistón o la tapa lateral antes que los discos del clutch.
- Si lo intentas, aparece el aviso «No puedes poner X antes que Y» con la razón mecánica, y la pieza vuelve a la bandeja. La tarjeta de la pieza muestra qué falta y un botón «Poner primero: …».
- Al quitar una pieza salen también todas las que dependen de ella (por ejemplo, al quitar el pistón salen el cilindro, la culata, la bujía y el escape).
- «Poner todo» y «Deshacer» montan las piezas en el orden correcto.

**Tornillos sobre la pieza**
- Los pernos ya no quedan en el aire: cada uno se ubica sobre la superficie real de la pieza (se mide con rayos sobre el modelo 3D) y la herramienta trabaja perpendicular a esa superficie. Si en un punto no hay pieza, ese perno no se usa.
- En las ruedas, la llave de cruz trabaja en la tuerca del eje, en el centro de la rueda (antes lo hacía sobre la llanta).

**Cambio de aceite más completo (12 pasos)**
- La bandeja de aceite ya no está siempre en el taller: aparece solo durante el cambio de aceite.
- Paso nuevo: revisar el tapón (limaduras en el imán) y cambiar la arandela aplastada por una nueva.
- Escurrido con minutos simulados y descripción del aceite usado.
- Embudo en la boca de llenado; el aceite se echa en dos tandas con una pausa para mirar la mirilla, que ahora tiene marcas MÁX y MÍN.
- Al final: calculadora del próximo cambio (kilometraje de hoy + 7.500 km del aceite Bajaj 20W50 4T) y tres preguntas para comprobar lo aprendido.

**Nombres de piezas corregidos**
- Por ejemplo: «Cárter del motor» (antes «Carcasa del motor»), «Culata», «Tapa de válvulas», «Tanque de gasolina», «Basculante (tijera)», «Monoamortiguador trasero (Nitrox)», «Corona (piñón trasero)», «Piñón de salida», «Buje (manzana)», «Caliper (pinza) de freno», «Manubrio», «Manijas de freno y clutch», «Motor de arranque (burro)», «Llanta» y «Rin (aleación)».
- Cilindrada corregida a 199,5 cc.
- La revisión preventiva usa los mismos datos del resto del simulador: llantas 25 psi adelante y 28 psi atrás (32 psi con pasajero), cadena con 15 a 25 mm de holgura y bujía con 0,8 a 0,9 mm.

### Simulador v21 (cambio de aceite, herramientas más reales y arreglos del taller)

Solo cambia el simulador (carpeta `simulador`). No hay cambios en la base de datos ni en el backend.

**Arreglos del modo taller**
- Al volver a poner una pieza, la tarjeta ya no se queda en «Poner pieza / ¿Qué pasa si quitas esta pieza?»: vuelve sola a la tarjeta normal de la pieza (con «Quitar pieza»). Ya no hay que cerrarla y abrirla.
- La bandeja de piezas se acomoda según el tamaño real de cada pieza, sin que se encimen. Cuando una pieza vuelve a la moto, las demás se corren para cerrar el hueco. Antes, al poner una y quitar otra, dos piezas podían caer en el mismo lugar.
- La cadena ahora se mide por la posición real de sus eslabones: en la bandeja ya no se hunde en el piso ni se mete en las demás piezas.

**Herramientas más parecidas a la vida real**
- Cada pieza tiene sus pernos reales (2 a 4 según la pieza: tapas del motor 4, pinzas de freno 2, etc.). La herramienta los afloja uno por uno sin volver al tablero entre perno y perno.
- Al montar, los pernos se ponen primero con el trinquete y después el torquímetro los repasa **en cruz** hasta el «clic», como en un taller.
- En pantalla se ve qué perno se está trabajando («perno 2 de 4 · en cruz»).

**Cambio de aceite paso a paso**
- En el panel **Revisión** (tecla R) hay una pestaña nueva, **Aceite**. Ahí está el botón «¿Cuándo se debe hacer un cambio de aceite?», con el contexto: por kilometraje (por ejemplo, los 7.500 km que indica el aceite Bajaj 20W50 4T), por tiempo, uso severo, señales de que ya toca y qué aceite usar.
- Con «Hacer el cambio de aceite paso a paso» la moto entra al modo taller y se hacen 11 pasos: preparar, calentar el motor, nivelar, quitar la tapa de llenado, aflojar el tapón de drenaje (con la llave del tablero), escurrir (chorro y bandeja), cambiar el filtro (llave Allen), poner el tapón con arandela nueva (llave y torquímetro), echar el aceite nuevo (con la botella Bajaj 20W50), revisar el nivel en la mirilla y reciclar el aceite usado.
- Cada paso explica qué se hace y por qué. También se llega desde la tarjeta del carter o de la mirilla del aceite, y desde el punto «Aceite del motor» de la inspección.

### Simulador v20 (sistema eléctrico más claro y revisión preventiva)

Solo cambia el simulador (carpeta `simulador`). No hay cambios en la base de datos ni en el backend.

**Taller**
- Se quitó el carro de herramientas azul que estaba junto a la moto (y los trapos que tenía encima).

**Sistema eléctrico**
- Al elegir «Sistema eléctrico», todo lo que no es eléctrico queda casi invisible y las carcasas negras (faro, direccionales, piloto, tablero y la funda del arnés) se vuelven transparentes. Ya no tapan los cables.
- Se agregaron los circuitos que faltaban: masa al chasis y al motor, carga (estator → regulador), caja de fusibles, relé de arranque, llave de encendido, pito, cables de las cuatro direccionales y sensor de neutro.
- Unos puntos de luz recorren cada cable en el sentido de la corriente. Los cables amarillos de carga solo funcionan con el motor encendido.
- Cada componente tiene su nombre en la pantalla y la tarjeta trae la leyenda de colores. Los botones «Ver la corriente» y «Nombres» las encienden o apagan.
- Estas piezas nuevas son solo para ver: no se desmontan y no cambian el modo taller ni los desafíos.

**Revisión preventiva (botón nuevo «Revisión» o tecla R)**
- **Inspección:** llega una moto con un estado distinto cada vez (entre 3 y 5 fallas escondidas). El estudiante revisa 10 puntos: presión y labrado de llantas, cadena, frenos, aceite, refrigerante, batería y carga, bujía, luces y suspensión. Al tocar cada punto la cámara muestra la pieza y aparecen cómo se revisa, el valor de referencia y la medición de esa moto. El estudiante decide «Está bien» o «Necesita mantenimiento».
- Al terminar se ve el puntaje, la orden de trabajo y, punto por punto, qué falla se evitó o se pasó por alto. El mejor puntaje queda guardado en el navegador.
- **Plan:** cada cuánto se revisa cada cosa (antes de salir, cada 500 km, cada mes, por kilometraje y cada 2 años).
- **¿Qué es?:** diferencia entre mantenimiento correctivo, preventivo y predictivo.
- Los valores son de referencia para aprender; los oficiales están en el manual de la Pulsar NS200.

## Historial de la versión de la plataforma DER

### Plataforma v22 (logo, video de la Pulsar y tablero del piloto)

**Logo**
- Se usa el logo de DER: la moto de pista y la palabra DER con las tres barras rojas. Está en la portada, el acceso y las barras de estudiante y docente, y es el ícono de la pestaña del navegador.
- Se quitó el eslogan «Desarma · Entiende · Repara» que iba junto al logo, porque ya lo dice el título.

**Portada**
- De fondo va ahora el **video de la Pulsar NS200** (de Grupo UMA), en bucle y con la calidad original, sin volver a comprimirlo. Abajo a la derecha hay un botón de pausa y el crédito del video.
- Se quitaron los rótulos y la barra de capítulos.
- El texto de bienvenida ya no repite «DER». El título sigue deletreando D-E-R.
- «El método DER» ahora se llama **«Aprende como en el taller»**: son tres clips del simulador en 3D (despiece, motor en rayos X y freno al rojo) con una sola línea de texto cada uno. Solo se reproducen cuando están en pantalla.

**Acceso: tablero del piloto más fuerte**
- La velocidad es mucho más grande e inclinada, y brilla en rojo cuanto más rápido va.
- Hay una barra de rpm de 20 luces (blancas, ámbar y rojas) que parpadea al acercarse al corte.
- La marcha va en un recuadro que «salta» en cada cambio.
- La inclinación tiene una motico que se inclina con el video y se pone roja pasando 35°.

### Plataforma v21 (DER, portada en 1080p y acceso con tomas reales)

**El programa ahora se llama DER: Desarma · Entiende · Repara**
- Tiene logo propio: letras inclinadas, la barra central de la E en rojo y tres franjas de velocidad. Aparece en la portada, el acceso, las barras de estudiante y docente y el simulador, y como ícono de la pestaña del navegador.
- En la portada, el título **deletrea D-E-R**: las iniciales salen primero y en rojo, y luego cada palabra se despliega desde su letra.
- La sección «Cómo funciona» ahora es **El método DER**: una tarjeta por letra que dice qué se hace en la plataforma en ese paso. Debajo sigue la ruta de cada módulo: Estudia → Practica → Evalúate → Repara.
- En inglés el acrónimo se mantiene: *Disassemble · Examine · Repair*.

**Portada en 1080p**
- Los cinco cortos se renderizaron de nuevo a 1920 × 1080, con menos grano y más calidad de compresión.

**Acceso con tomas reales**
- Se quitó la animación 3D de la carretera. Ahora pasan las **dos tomas reales**: el piloto de frente en carretera y la curva de pista en cámara lenta, coloreadas con el estilo de DER.
- Arriba a la izquierda aparece el lema **«Antes de acelerar, entiende tu máquina.»**
- El tacómetro, los km/h, la marcha y la inclinación siguen el video con valores aproximados.

### Plataforma v20 (portada y acceso de cine)

**Portada**
- De fondo pasan **cinco cortos de la Pulsar NS200 del simulador**: el motor por dentro (en rayos X, con el pistón moviendo el cigüeñal), el despiece, el freno de disco poniéndose al rojo, la transmisión con la cadena en movimiento y la moto completa.
- Arriba a la derecha, un rótulo explica lo que se está viendo.
- La barra de abajo muestra los cinco capítulos: se puede saltar a uno o pausar el video.
- El motor de cuatro tiempos animado pasó a una sección más abajo («Cuatro tiempos, una explosión»).

**Acceso**
- La moto con su piloto recorre una carretera de montaña al atardecer: se inclina en las curvas, las ruedas giran, el faro alumbra la vía y el sol se cuela entre los pinos.
- El **tacómetro de la esquina** y los datos de km/h, marcha e inclinación van sincronizados con el video, cuadro por cuadro.
- El formulario quedó a la derecha, semitransparente, para que se vea la moto.

**Cómo se hicieron**
- Los videos son propios: se renderizaron con un motor 3D escrito para este proyecto (`herramientas/videos/`) a partir del mismo modelo del simulador. No usan imágenes ni videos de internet.
- Están en `assets/cine/` (unos 10 MB en total). Solo hay que copiar la carpeta: no requieren instalar nada.
- Si en el sistema está activado «reducir movimiento», se muestra la imagen fija.

## Versión 19 (evaluación cerrada y guías editables)

**Evaluación: ahora sí es un examen**
- No se puede pasar a la siguiente pregunta sin elegir una respuesta. El botón «Siguiente» está apagado y aparece «Elige una respuesta para continuar».
- Las bolitas de arriba solo dejan volver a preguntas ya respondidas, no saltar hacia adelante.
- «Finalizar evaluación» solo se activa cuando todas las preguntas tienen respuesta. El servidor también lo revisa y rechaza un envío con preguntas en blanco.
- Al pulsar «Comenzar» desaparecen «Mi curso», «Historial», «Guías», «Mi cuenta» y «Cerrar sesión», y arriba aparece «📝 Evaluación en curso». La única salida es enviar la evaluación.
- Si el estudiante recarga la página o cierra la pestaña, el navegador le avisa. Al volver a entrar, la evaluación se retoma con las respuestas que ya llevaba.

**Guías editables por el docente**
- Hay una pestaña nueva, **Guías**, en el panel del docente y del administrador. Ahí se crean, editan, ordenan y eliminan guías.
- Cada guía puede tener:
  - una explicación completa (una línea en blanco separa párrafos; una línea que empieza con «- » se muestra como lista),
  - hasta 6 enlaces para saber más (un manual, un informe, un artículo, una carpeta de Drive…),
  - un video (subido o de YouTube) y una imagen.
- El botón «👁 Vista del estudiante» muestra cómo quedará la guía antes de guardarla.
- El estudiante abre cada guía para ver todo el material.
- Las 9 guías de siempre se cargan solas la primera vez. La tabla `guias` se crea sola al iniciar el servidor, así que no hace falta `db:setup`.

## Versión 18 (el tutor usa modelos «lite»)

- `gemini-2.5-flash` ya no está disponible para cuentas nuevas. A `gemini-3.5-flash` y `gemini-flash-latest` les llega tanta demanda que Google responde «high demand» (error 503) o tarda más de 25 s.
- Ahora el tutor usa primero los modelos **lite**: `gemini-3.5-flash-lite`, luego `gemini-3.1-flash-lite` y luego `gemini-flash-lite-latest`. Son más rápidos y tienen menos demanda.
- Si en tu `backend\.env` escribiste una línea `GEMINI_MODELO=...`, **bórrala** para que se use la lista nueva.
- Si Google está saturado, el estudiante ve «Inténtalo otra vez en un minuto» y la pregunta no se le descuenta.
- Si ninguno de tus modelos responde, `npm run tutor:probar` prueba también otros modelos lite que permita tu clave.

## Versión 17 (el tutor ya no se queda esperando)

**Si el tutor decía «tardó demasiado en responder»:**

1. Revisa la línea de la clave en `backend\.env`. Debe estar **en mayúsculas**, sin espacios ni comillas:
   ```
   GEMINI_API_KEY=AIza...tu-clave...
   ```
   Si tu clave empieza por `AQ.` o la pegaste en algún chat, crea una nueva en https://aistudio.google.com/apikey («Create API key») y borra la anterior.
2. Reinicia el servidor (**Ctrl + C** y `npm start`).
3. Si sigue fallando, en la carpeta `backend` ejecuta:
   ```bash
   npm run tutor:probar
   ```
   Revisa paso a paso tu Node, la clave, la conexión con Google, qué modelos permite tu clave y cuánto tarda cada uno. Al final te dice qué escribir en el `.env` (por ejemplo `GEMINI_MODELO=gemini-2.5-flash`).

**Mejoras internas:**
- Node se conecta a Google por IPv4. En Windows, IPv6 a veces deja la conexión «colgada».
- Los modelos nuevos de Gemini «piensan» antes de responder, y eso los hacía lentos. Ahora se les pide pensar poco, así que responden más rápido.
- Si un modelo no responde en 25 s, se prueba el siguiente de `GEMINI_MODELO` en vez de rendirse.
- Para ver en la terminal cuánto tarda cada pregunta, agrega `TUTOR_DEPURAR=1` al `.env`.

## Versión 16 (cuentas de docente y tutor con IA)

### 1. Crear cuenta: estudiante o docente
- En «Crear cuenta» ahora se elige **Estudiante** o **Docente**.
- **Estudiante:** igual que antes, entra de una vez.
- **Docente:** escribe quién es (institución y materia) y queda como **solicitud**. Ve la pantalla «Solicitud enviada» y no puede entrar hasta que el administrador la apruebe.
- **Administrador:** en «Gestión de usuarios» aparece el recuadro **Solicitudes de cuenta docente** (y un número junto a la pestaña). Con «Aprobar docente» la persona ya puede entrar; con «Rechazar» la solicitud se borra y el correo queda libre.

### 2. Tutor con inteligencia artificial (Gemini)
- El estudiante ve el botón **«¿Dudas? Pregúntale al tutor»**. El tutor sabe en qué lección está y le propone preguntas.
- **Explica y da pistas, pero no entrega respuestas** de actividades ni evaluaciones.
- Se **pausa** mientras el estudiante tiene una evaluación abierta y desaparece en el simulador.
- **Ajustes** (docente/administrador): encender o apagar el tutor, elegir cuántas preguntas puede hacer cada estudiante cada 24 horas, y «Probar el tutor».
- **Reportes de uso:** lista de las dudas que hacen los estudiantes y cuántas por módulo.

#### Cómo activar el tutor (una sola vez)
1. Entra a **https://aistudio.google.com/apikey** con una cuenta de Google.
2. Pulsa **«Create API key»** y copia la clave (empieza por `AIza…`).
3. Abre `backend\.env` y agrega esta línea (con tu clave):
   ```
   GEMINI_API_KEY=AIza...tu-clave...
   ```
4. Reinicia el servidor (**Ctrl + C** y `npm start`). En «Ajustes» debe decir **Conectado a Gemini**.

> No subas el archivo `.env` a GitHub ni le pases la clave a nadie. Sin la clave la plataforma funciona igual; solo no aparece el tutor.
> La clave gratuita de Google tiene un límite de preguntas por minuto y por día. Si se pasa, el tutor avisa «espera un minuto».

`npm run db:setup` agrega lo nuevo (columnas de solicitudes y tablas del tutor). Si se te olvida, el servidor lo crea solo al arrancar.

## Versión 15 (montaje claro en la escena de enfoque)
- **Se ve exactamente dónde va la pieza:** ya no aparece la esfera verde gigante que pintaba toda la pantalla. Ahora hay:
  - la **silueta** de la pieza en su lugar exacto, con un borde luminoso;
  - un **anillo verde** en la boca por donde entra (perpendicular a su eje);
  - **puntos verdes que avanzan** desde la pieza hasta el anillo, mostrando el camino.
- **Rayos X:** lo que tapa el lugar (por ejemplo la pipa de la bujía o la culata) se vuelve transparente solo alrededor de la pieza, así nunca se esconde entre las texturas.
- **Encaja sola:** al acercarla al anillo, la pieza se alinea con su eje («imán»), la silueta se ilumina y suena un clic. Si la sueltas lejos, vuelve a esperar a su lado.
- **Animación de montaje nueva:** la pieza se alinea en la entrada, hace una pausa y entra derecho por su eje. La bujía y la tapa del radiador entran **enroscándose**. La cámara se queda quieta (ya no salta ni aparece la llave por detrás del motor).
- Al terminar, la pieza **brilla en su lugar** con la etiqueta «✓ Aquí va: Bujía» y luego vuelve la moto completa con un **fundido** (la cámara ya no atraviesa la moto).
- Si el siguiente paso es otra pieza (piñón → cadena), espera a que termine la presentación y pasa directo a su escena.
- «Ver moto completa» ahora deja un botón **🎯 Volver al enfoque**.
- En la escena solo responden las piezas que esperan: no se puede quitar sin querer una pieza del conjunto.

## Versión 14 (escena de enfoque)
- **Al instalar una pieza en los desafíos, la moto «se va al fondo».** Desaparecen el taller y todo lo que no tiene que ver, y queda solo el **conjunto donde va la pieza** sobre un fondo limpio con dos círculos de color:
  - Bujía → la culata del motor con la bobina.
  - Piñón y cadena → la transmisión (motor, corona, basculante).
  - Regulador → el sistema de carga (batería, ECU y cables).
  - Tapa del radiador → el sistema de refrigeración.
- La pieza nueva espera **al lado de su lugar, en grande**, con una etiqueta «Arrástrala a la silueta verde». Si hay otras piezas por poner (por ejemplo la cadena mientras pones el piñón), esperan justo debajo.
- Arriba aparece «Enfoque: Transmisión» con el botón **Ver moto completa** por si quieres mirar la moto entera.
- Al quedar instalada se ve encajar y, unos segundos después, vuelve la moto completa (para probarla).
- **Corrección importante del desafío 3:** el servidor aún exigía los tiempos viejos (25 s de batería y 15 s de prueba) y habría rechazado a quien lo terminara rápido. Ya está sincronizado; se actualiza solo al arrancar el servidor.
- Se quitaron los «casos de cliente» de la versión de prueba anterior.

## Versión 13 (imágenes y desafíos pulidos)
- **Imágenes en el curso:** en el editor de lecciones hay un botón **«Subir imágenes»** que abre el explorador de archivos (puedes elegir varias a la vez, o arrastrarlas). Acepta cualquier tipo: JPG, PNG, GIF, WEBP, BMP, SVG, AVIF… Las muy pesadas o raras se convierten solas a un formato liviano antes de subir. Cada imagen puede llevar un pie de foto.
  - En la lección aparecen en la sección **«Observa»**; al tocarlas se abren en grande (con flechas para pasar).
  - Las preguntas de evaluación y las actividades también pueden llevar una imagen.
  - Se guardan en `assets\imagenes\` (máximo 20 MB por imagen; se cambia con `IMAGEN_MAX_MB` en `.env`). Si olvidas `npm run db:setup`, el servidor agrega las columnas solo al arrancar.
- **Desafío 2:** el piñón ahora es una pieza real (14 dientes, estrías, placa de retención con tornillos) y la cadena tiene eslabones de verdad (placas, rodillos y pasadores). Ya no queda **volando**: en el puesto de reparación se coloca al lado de la moto, a la altura de la rueda.
- **Desafío 3:** la tapa del radiador es nueva y detallada (cromada, moleteada, con etiqueta de advertencia, resorte y empaques).
  - **Más rápido:** la batería se descarga en unos 10 s (antes 25), el motor se calienta en unos 10 s y la prueba final dura 8 s (antes 15).
  - **Se ve dónde calienta:** la culata, el escape y el radiador brillan de rojo según la temperatura, sale **vapor** por el cuello del radiador y aparecen indicadores 🌡 y 🔋 flotando sobre el motor y la batería.
  - La misión muestra **medidores en vivo** de temperatura y batería, y cuántos segundos faltan en la verificación final.

- **Vista explosionada:** las ruedas y las piezas de abajo ya no atraviesan el piso; se separan hacia los lados.

## Versión 12 (reparación de cerca)
- **Misión a la derecha:** el panel del desafío va arriba a la derecha, con borde dorado y el título «Misión del módulo»; brilla al pasar de paso. La información de la pieza queda justo debajo. La izquierda queda libre para la barra y los paneles.
- **Puesto de reparación:** al llegar al paso de instalar (o con «Llevar a su lugar»), la pieza sale de la bandeja y queda flotando junto a su sitio en la moto, en tamaño grande. La cámara se acerca, lo demás se vuelve transparente y una silueta verde muestra dónde va. Se instala con el botón o arrastrándola a la silueta: al acercarse vuelve a su tamaño real.
- **Bandeja más cómoda:** las piezas pequeñas (bujía, ECU, regulador…) se ven hasta 3 veces más grandes en la bandeja para agarrarlas fácil.
- **Cámara más cerca** en el montaje y el desmontaje.
- **Sistema eléctrico detallado** (`simulador/js/electrico.js`): batería con bornes, tapones y etiqueta; ECU con conector; regulador con aletas; bobina con capuchón; motor de arranque; y una bujía real con porcelana, hexágono y rosca (más grande y visible).
- **Detección rápida de piezas** con la librería three-mesh-bvh (se carga desde internet; si no carga, todo funciona igual).

## Versión 11 (desafíos y montaje)
- **Panel del desafío** a la izquierda, compacto: muestra solo el paso actual (los demás en «Ver todos los pasos»). La moto se centra en el espacio libre. En celular va arriba y se puede plegar.
- **Primero la zona, después la pieza:** en el paso de identificar, el estudiante elige en qué sistema está la falla (eléctrico, transmisión, refrigeración…). Al acertar, la moto muestra solo ese sistema.
- **Montaje que se ve:** al poner o quitar una pieza, todo lo demás se vuelve transparente (su sistema queda tenue como referencia). La pieza llega por fuera de la moto, entra despacio en línea recta, encaja con un «clic» y la herramienta la aprieta. La cámara se queda fuera de la moto.
- **Silueta verde de destino:** al elegir una pieza de la bandeja se ve dónde va. También con el botón «Ver dónde va».
- **Gamificación:** puntos por paso (+50 si sale a la primera), racha 🔥 que multiplica, −15 por pista, −25 por error, hasta 3 estrellas, logros (Sin errores, Sin pistas, Rápido, Racha perfecta), récord personal, confeti y resumen «Lo que aprendiste».
- **Más fluido:** sombras que solo se recalculan cuando algo se mueve, resolución limitada en pantallas grandes, menos cálculos al mover el mouse, calidad «media» por defecto y bajada automática de calidad si el equipo va lento (se puede cambiar en Ajustes).
- La validación del servidor no cambió: los pasos de cada desafío son los mismos.

## Versión anterior (simulador 3D)
- **Interfaz limpia:** al abrir solo se ve la moto y una barra de íconos (Piezas, Taller, Simulador, Interior, Vista, Otro lado, Ajustes, Ayuda). Cada botón abre y cierra su panel; se cierran con el mismo botón, con ✕ o con **Esc**. El simulador de funcionamiento se pliega en una mini barra. Se recuerda qué paneles dejaste abiertos.
- **Celular:** la barra de íconos va abajo y los paneles suben como hojas.
- **Piezas:** buscador, sistemas que se pliegan y **vista explosionada**.
- **Cámara:** se mueve en arco, encuadra la pieza según su tamaño, busca el ángulo donde se ve mejor, gira un poco alrededor de ella y no queda tapada por los paneles. Doble clic o doble toque para enfocar.
- **Modo taller:** botón «Quitar / Poner pieza», menú con clic derecho o manteniendo pulsado, línea guía y sombra al arrastrar, «clic» al encajar, etiquetas sobre la bandeja, **Ctrl+Z** y **Supr**.
- **Herramientas reales:** llaves combinadas, Allen, trinquete, torquímetro de clic, destornilladores, llave de cruz, llave de bujías, alicate, martillo y multímetro. Cada pieza usa la herramienta correcta; se ve el tornillo salir y caer en el plato magnético, con sonido y el paso escrito en pantalla. Toca una herramienta del tablero para ver una demostración.
- **Taller más real:** luces LED de techo, sombras, caballete trasero, calza delantera, bandeja de aceite, gato, compresor, letreros de seguridad, polvo en el aire y sonido de fondo (se apaga en Ajustes). Ajustes → **Calidad gráfica** (alta/media/baja) para equipos lentos.
- Archivos nuevos: `simulador/js/herramientas.js` y `simulador/js/taller-ambiente.js`.

## Cambios anteriores
- Las pestañas *Contenido del curso* y *Banco de preguntas* se unieron en una sola: **Módulos del curso**.
- Cada módulo se arma en una sola pantalla: lecciones, actividades, evaluación y desafío, en el orden del estudiante.
- Los formularios se abren en un panel lateral con **Vista del estudiante**.
