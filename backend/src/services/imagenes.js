/* =====================================================================
   imagenes.js — Imágenes subidas desde el computador del docente.
   Igual que los videos: el archivo llega como cuerpo de la petición y se
   guarda por partes EN LA BASE DE DATOS (ver medios.js), para que no se
   pierda cuando Render reinicia el servidor. Su dirección sigue siendo
   assets/imagenes/<nombre>.
   Se aceptan JPG, PNG, GIF, WebP, BMP y AVIF, y se revisa la "firma" del
   archivo (sus primeros bytes) para no guardar otra cosa con nombre de imagen.
   Otros formatos (HEIC del celular, TIFF, SVG…) los convierte el navegador
   a JPG/PNG/WebP antes de subirlos (ver js/ui/image-field.js).
   ===================================================================== */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { raizFrontend, imagenMaxMb } = require("../config/env");
const { error } = require("../utils/http");
const { limpiarNombre } = require("./videos");
const medios = require("./medios");

const CARPETA = path.join(raizFrontend, "assets", "imagenes");
const MAX_BYTES = imagenMaxMb * 1024 * 1024;
const EXTENSIONES = { ".jpg": "jpg", ".jpeg": "jpg", ".jfif": "jpg", ".png": "png", ".gif": "gif", ".webp": "webp", ".bmp": "bmp", ".avif": "avif" };
const FINAL = { jpg: ".jpg", png: ".png", gif: ".gif", webp: ".webp", bmp: ".bmp", avif: ".avif" };

// Primeros bytes de cada formato.
function formatoReal(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) return "png";
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.toString("latin1", 0, 6))) return "gif";
  if (buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.length >= 2 && buf.toString("latin1", 0, 2) === "BM") return "bmp";
  if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp" && /^avi[fs]$/.test(buf.toString("latin1", 8, 12))) return "avif";
  return null;
}

/** Guarda la imagen que viene en la petición, en la base de datos (ver medios.js). Devuelve { url, nombre, bytes }. */
function guardar(req, nombreOriginal) {
  const ext = path.extname(String(nombreOriginal || "")).toLowerCase();
  if (!EXTENSIONES[ext]) return Promise.reject(error(400, "Formato de imagen no admitido. Usa JPG, PNG, GIF, WebP, BMP o AVIF."));
  const limpio = limpiarNombre(nombreOriginal);
  const base = `${limpio === "video" ? "imagen" : limpio}-${crypto.randomBytes(3).toString("hex")}`;
  return medios.guardar(req, {
    tipo: "imagen", idUsuario: req.usuario && req.usuario.id, maxBytes: MAX_BYTES,
    mensajeGrande: `La imagen pesa más de ${imagenMaxMb} MB.`,
    revisar: (inicio, alFinal) => (alFinal && !formatoReal(inicio) ? "El archivo no es una imagen válida." : null),
    // Se guarda con la extensión de su formato real (una foto .png que en verdad es JPG queda como .jpg).
    nombrar: (inicio) => { const real = formatoReal(inicio); return { nombre: base + FINAL[real], formato: real }; }
  });
}

/** Imágenes ya subidas (para reutilizarlas): las de la base de datos y las que vienen en la carpeta del proyecto. */
async function listar() {
  let archivos = [];
  try { archivos = fs.readdirSync(CARPETA); } catch (e) { archivos = []; }
  const enDisco = archivos.filter((f) => !f.startsWith(".") && /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(f))
    .map((f) => { const st = fs.statSync(path.join(CARPETA, f)); return { url: "assets/imagenes/" + f, nombre: f, bytes: st.size, fecha: st.mtime }; });
  const enBase = await medios.listar("imagen");
  const vistos = new Set(enBase.map((x) => x.nombre));
  return enBase.concat(enDisco.filter((x) => !vistos.has(x.nombre))).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
}

module.exports = { guardar, listar, MAX_BYTES, formatoReal };
