/* =====================================================================
   app.js — Configura Express: seguridad, CORS, API y frontend estático.
   ===================================================================== */
const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { corsOrigenes, raizFrontend, confiarProxy } = require("./config/env");
const rutas = require("./routes");
const { noEncontrado, manejarErrores } = require("./middleware/errores");
const medios = require("./services/medios");

function crearApp() {
  const app = express();
  app.disable("x-powered-by");
  if (confiarProxy) app.set("trust proxy", confiarProxy);   // en la nube: la IP real del usuario

  // El simulador carga Three.js desde CDN y usa scripts propios, por eso la CSP se desactiva;
  // el resto de cabeceras de seguridad de helmet sí se aplican.
  // "strict-origin-when-cross-origin": los reproductores de YouTube exigen saber desde qué sitio se insertan;
  // con "no-referrer" (el valor por defecto de helmet) muestran un error en vez del video.
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" } }));   // la ventana de «Entrar con Google» necesita hablar con la página
  app.use(cors({
    origin(origen, cb) { cb(null, !origen || corsOrigenes.includes(origen)); },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], allowedHeaders: ["Content-Type", "Authorization"], maxAge: 600
  }));
  app.use(express.json({ limit: "512kb" }));

  app.use("/api", rutas);
  app.use("/api", noEncontrado);

  // Frontend: solo se publican estas carpetas (nunca backend/ ni .env).
  // assets/ guarda archivos de apoyo: assets/videos/ (videos locales de lecciones y preguntas) y assets/cine/ (videos de la portada y del acceso).
  for (const dir of ["css", "js", "simulador", "assets"]) app.use("/" + dir, express.static(path.join(raizFrontend, dir)));
  // Imágenes y videos que subió el docente: si no están en el disco, se entregan desde la base de datos.
  app.get("/assets/imagenes/:nombre", medios.servir("imagen"));
  app.get("/assets/videos/:nombre", medios.servir("video"));
  app.get("/", (_req, res) => res.sendFile(path.join(raizFrontend, "index.html")));
  app.get("/index.html", (_req, res) => res.sendFile(path.join(raizFrontend, "index.html")));

  app.use(noEncontrado);
  app.use(manejarErrores);
  return app;
}

module.exports = { crearApp };
