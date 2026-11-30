/* =====================================================================
   videos.js — Videos subidos desde el computador del docente.
   El archivo llega como cuerpo de la petición (sin formularios) y se
   guarda por partes EN LA BASE DE DATOS (ver medios.js), sin cargarlo
   entero en memoria, para que no se pierda cuando Render reinicia el
   servidor. Su dirección sigue siendo assets/videos/<nombre>.
   Solo se aceptan MP4, WebM y OGG, y se revisa la "firma" del archivo
   (sus primeros bytes) para no guardar otra cosa con nombre de video.
   ===================================================================== */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { raizFrontend, videoMaxMb } = require("../config/env");
const { error } = require("../utils/http");
const medios = require("./medios");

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

/** Guarda el video que viene en la petición, en la base de datos (ver medios.js). Devuelve { url, nombre, bytes }. */
function guardar(req, nombreOriginal) {
  const ext = path.extname(String(nombreOriginal || "")).toLowerCase();
  if (!EXTENSIONES[ext]) return Promise.reject(error(400, "Solo se pueden subir videos MP4, WebM u OGG. Si tu video es .mov o .avi, conviértelo a MP4."));
  const formato = EXTENSIONES[ext];
  const nombre = `${limpiarNombre(nombreOriginal)}-${crypto.randomBytes(3).toString("hex")}.${formato}`;
  return medios.guardar(req, {
    tipo: "video", idUsuario: req.usuario && req.usuario.id, maxBytes: MAX_BYTES,
    mensajeGrande: `El video pesa más de ${videoMaxMb} MB. Comprímelo o súbelo a YouTube y pega el enlace.`,
    revisar: (inicio, alFinal) => ((alFinal || inicio.length >= 8) && formatoReal(inicio) !== formato
      ? (alFinal ? "El archivo no es un video válido." : "El archivo no es un video válido (o su extensión no coincide con su formato).") : null),
    nombrar: () => ({ nombre, formato })
  });
}

/** Videos ya subidos (para reutilizarlos): los de la base de datos y los que vienen en la carpeta del proyecto. */
async function listar() {
  let archivos = [];
  try { archivos = fs.readdirSync(CARPETA); } catch (e) { archivos = []; }
  const enDisco = archivos.filter((f) => !f.startsWith(".") && /\.(mp4|webm|ogg)$/i.test(f))
    .map((f) => { const st = fs.statSync(path.join(CARPETA, f)); return { url: "assets/videos/" + f, nombre: f, bytes: st.size, fecha: st.mtime }; });
  const enBase = await medios.listar("video");
  const vistos = new Set(enBase.map((x) => x.nombre));
  return enBase.concat(enDisco.filter((x) => !vistos.has(x.nombre))).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
}

module.exports = { guardar, listar, MAX_BYTES, formatoReal, limpiarNombre };
