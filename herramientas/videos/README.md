# Videos de la plataforma

| Archivo en `assets/cine/` | Qué es |
|---|---|
| `portada.mp4` | Video de la Pulsar NS200 de **Grupo UMA**, en bucle y sin audio. Es el video original copiado tal cual, sin volver a comprimir, para no perder calidad. |
| `metodo-desarma.mp4`, `metodo-entiende.mp4`, `metodo-repara.mp4` | Los clips de «Cómo funciona». Salen del render propio que se describe abajo. |
| `acceso.mp4` + `acceso.json` | Montaje de las dos tomas reales del acceso y la telemetría aproximada del tablero. |

Para la portada, `ffmpeg -i video-original.mp4 -map 0:v:0 -c:v copy -an -movflags +faststart portada.mp4`.

## Render propio de la moto (clips de «Cómo funciona»)

Son cinco cortos de estudio de 4,5 s cada uno: el motor por dentro, el despiece, los frenos, la transmisión y la moto completa. Se renderizaron con este renderizador propio, escrito en WebGL2 y sin librerías, a partir del **mismo modelo 3D del simulador**. Después, `cortar-metodo.sh` saca de ese render los tres clips de «Cómo funciona».

| Archivo | Qué hace |
|---|---|
| `motor.js` | El motor de render: sombreado físico (GGX), sombras suaves, estudio procedural, reflejo en el piso, desenfoque de movimiento y profundidad de campo por acumulación, bloom y tonemapping ACES. |
| `moto.js` | Carga la moto y anima sus mecanismos con las mismas medidas del simulador: ruedas, piñones, cadena, pistón, biela y cigüeñal, luces, calor del disco, despiece y rayos X. |
| `escena-trailer.js` | Los cinco cortos: cámaras, luces y tiempos. |
| `render.html` | Página que usa el grabador. |
| `grabar.mjs` | Abre Chrome sin ventana, dibuja cada cuadro y lo guarda como imagen. Si se interrumpe, retoma donde iba. |
| `empaquetar.py` | Une los cuadros en un MP4 (H.264) y saca la imagen fija. |

Para volver a generarla necesitas Node 20 o más nuevo, Google Chrome, Python 3, ffmpeg y `npm i puppeteer`:

```bash
node extraer-modelo.js                     # crea moto.glb a partir del simulador
python3 -m http.server 8790                # en otra terminal, dentro de esta carpeta
node grabar.mjs trailer 1920 1080 24 4 fr-trailer 0 9999
python3 empaquetar.py portada              # (opcional) el tráiler completo en un MP4
sh cortar-metodo.sh                        # los tres clips de «Cómo funciona»
```

Con una tarjeta de video cada cuadro tarda menos de un segundo. Sin tarjeta de video tarda varios segundos.

## Acceso: `assets/cine/acceso.mp4` (1920 × 1080)

Es un montaje de **dos tomas reales** sin derechos de autor:
- `animacion.mp4`: un piloto de frente en carretera, en 4K.
- `animacion2.mp4`: una moto inclinada en una curva de pista, a 60 cuadros por segundo. La curva va en cámara lenta.

Las tomas se cortan, se colorean (contraste, sombras frías, luces cálidas y viñeta), se enfocan y se exportan con `editar-acceso.sh`:

```bash
sh editar-acceso.sh carpeta-con-las-dos-tomas ../../assets/cine/acceso.mp4
```

El tacómetro del acceso lee `assets/cine/acceso.json`: velocidad, marcha e inclinación de cada cuadro. Son valores **aproximados**, ajustados a lo que se ve en cada toma; no son mediciones reales. Si cambias el montaje, ajusta también ese archivo.
