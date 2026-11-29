/* =====================================================================
   videos.js — Videos subidos desde el computador del docente.
   El archivo llega como cuerpo de la petición (sin formularios) y se
   escribe por partes en assets/videos/, sin cargarlo entero en memoria.
   Solo se aceptan MP4, WebM y OGG, y se revisa la "firma" del archivo
   (sus primeros bytes) para no guardar otra cosa con nombre de video.
   ===================================================================== */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { raizFrontend, videoMaxMb } = require("../config/env");
const { error } = require("../utils/http");

const CARPETA = path.join(raizFrontend, "assets", "videos");
const MAX_BYTES = videoMaxMb * 1024 * 1024;
const EXTENSIONES = { ".mp4": "mp4", ".m4v": "mp4", ".webm": "webm", ".ogg": "ogg", ".ogv": "ogg" };

// Primeros bytes de cada formato: MP4 tiene "ftyp" en la posición 4; WebM empieza con 1A 45 DF A3; OGG con "OggS".
function formatoReal(buf) {
  if (buf.length >= 8 && buf.toString("latin1", 4, 8) === "ftyp") return "mp4";
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3) return "webm";
  if (buf.length >= 4 && buf.toString("latin1", 0, 4) === "OggS") return "ogg";
  return null;
}

// "Clase 3: Motor (final).MP4" → "clase-3-motor-final"
function limpiarNombre(nombre) {
  return String(nombre || "video").replace(/\.[^.]*$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "video";
}

/** Guarda el video que viene en la petición. Devuelve { url, nombre, bytes }. */
function guardar(req, nombreOriginal) {
  const ext = path.extname(String(nombreOriginal || "")).toLowerCase();
  if (!EXTENSIONES[ext]) return Promise.reject(error(400, "Solo se pueden subir videos MP4, WebM u OGG. Si tu video es .mov o .avi, conviértelo a MP4."));
  const largo = Number(req.headers["content-length"] || 0);
  if (largo > MAX_BYTES) return Promise.reject(error(413, `El video pesa más de ${videoMaxMb} MB. Comprímelo o súbelo a YouTube y pega el enlace.`));

  fs.mkdirSync(CARPETA, { recursive: true });
  const final = `${limpiarNombre(nombreOriginal)}-${crypto.randomBytes(3).toString("hex")}${ext === ".m4v" ? ".mp4" : ext === ".ogv" ? ".ogg" : ext}`;
  const temporal = path.join(CARPETA, `.subiendo-${crypto.randomBytes(6).toString("hex")}`);

  return new Promise((resolve, reject) => {
    const salida = fs.createWriteStream(temporal);
    let bytes = 0, inicio = Buffer.alloc(0), terminado = false;
    const fallar = (e) => {
      if (terminado) return;
      terminado = true;
      req.unpipe(salida);
      // El archivo temporal se borra cuando el flujo terminó de cerrarse (si no, podría crearse después de borrarlo).
      const borrar = () => fs.rm(temporal, { force: true }, () => {});
      if (salida.closed) borrar(); else { salida.once("close", borrar); salida.destroy(); }
      req.resume();   // descarta lo que falte por llegar
      reject(e);
    };
    req.on("data", (trozo) => {
      bytes += trozo.length;
      if (bytes > MAX_BYTES) return fallar(error(413, `El video pesa más de ${videoMaxMb} MB. Comprímelo o súbelo a YouTube y pega el enlace.`));
      if (inicio.length < 16) {
        inicio = Buffer.concat([inicio, trozo]).subarray(0, 16);
        if (inicio.length >= 8 && formatoReal(inicio) !== EXTENSIONES[ext]) return fallar(error(400, "El archivo no es un video válido (o su extensión no coincide con su formato)."));
      }
    });
    req.on("aborted", () => fallar(error(400, "La subida se interrumpió.")));
    req.on("error", fallar);
    salida.on("error", () => fallar(error(500, "No se pudo guardar el video en el servidor.")));
    salida.on("finish", () => {
      if (terminado) return;
      if (bytes === 0 || formatoReal(inicio) !== EXTENSIONES[ext]) return fallar(error(400, "El archivo no es un video válido."));
      fs.rename(temporal, path.join(CARPETA, final), (e) => {
        if (e) return fallar(error(500, "No se pudo guardar el video en el servidor."));
        terminado = true;
        resolve({ url: "assets/videos/" + final, nombre: final, bytes });
      });
    });
    req.pipe(salida);
  });
}

/** Videos ya subidos (para reutilizarlos en otras preguntas). */
function listar() {
  let archivos = [];
  try { archivos = fs.readdirSync(CARPETA); } catch (e) { return []; }
  return archivos.filter((f) => !f.startsWith(".") && /\.(mp4|webm|ogg)$/i.test(f))
    .map((f) => { const st = fs.statSync(path.join(CARPETA, f)); return { url: "assets/videos/" + f, nombre: f, bytes: st.size, fecha: st.mtime }; })
    .sort((a, b) => b.fecha - a.fecha);
}

module.exports = { guardar, listar, MAX_BYTES, formatoReal, limpiarNombre };
