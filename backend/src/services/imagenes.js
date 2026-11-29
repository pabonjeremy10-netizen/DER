/* =====================================================================
   imagenes.js — Imágenes subidas desde el computador del docente.
   Igual que los videos: el archivo llega como cuerpo de la petición y se
   escribe por partes en assets/imagenes/.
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

/** Guarda la imagen que viene en la petición. Devuelve { url, nombre, bytes }. */
function guardar(req, nombreOriginal) {
  const ext = path.extname(String(nombreOriginal || "")).toLowerCase();
  if (!EXTENSIONES[ext]) return Promise.reject(error(400, "Formato de imagen no admitido. Usa JPG, PNG, GIF, WebP, BMP o AVIF."));
  const largo = Number(req.headers["content-length"] || 0);
  if (largo > MAX_BYTES) return Promise.reject(error(413, `La imagen pesa más de ${imagenMaxMb} MB.`));

  fs.mkdirSync(CARPETA, { recursive: true });
  const base = `${limpiarNombre(nombreOriginal) === "video" ? "imagen" : limpiarNombre(nombreOriginal)}-${crypto.randomBytes(3).toString("hex")}`;
  const temporal = path.join(CARPETA, `.subiendo-${crypto.randomBytes(6).toString("hex")}`);

  return new Promise((resolve, reject) => {
    const salida = fs.createWriteStream(temporal);
    let bytes = 0, inicio = Buffer.alloc(0), terminado = false;
    const fallar = (e) => {
      if (terminado) return;
      terminado = true;
      req.unpipe(salida);
      const borrar = () => fs.rm(temporal, { force: true }, () => {});
      if (salida.closed) borrar(); else { salida.once("close", borrar); salida.destroy(); }
      req.resume();
      reject(e);
    };
    req.on("data", (trozo) => {
      bytes += trozo.length;
      if (bytes > MAX_BYTES) return fallar(error(413, `La imagen pesa más de ${imagenMaxMb} MB.`));
      if (inicio.length < 16) inicio = Buffer.concat([inicio, trozo]).subarray(0, 16);
    });
    req.on("aborted", () => fallar(error(400, "La subida se interrumpió.")));
    req.on("error", fallar);
    salida.on("error", () => fallar(error(500, "No se pudo guardar la imagen en el servidor.")));
    salida.on("finish", () => {
      if (terminado) return;
      const real = formatoReal(inicio);
      if (!bytes || !real) return fallar(error(400, "El archivo no es una imagen válida."));
      // Se guarda con la extensión de su formato real (una foto .png que en verdad es JPG queda como .jpg).
      const final = base + FINAL[real];
      fs.rename(temporal, path.join(CARPETA, final), (e) => {
        if (e) return fallar(error(500, "No se pudo guardar la imagen en el servidor."));
        terminado = true;
        resolve({ url: "assets/imagenes/" + final, nombre: final, bytes });
      });
    });
    req.pipe(salida);
  });
}

/** Imágenes ya subidas (para reutilizarlas). */
function listar() {
  let archivos = [];
  try { archivos = fs.readdirSync(CARPETA); } catch (e) { return []; }
  return archivos.filter((f) => !f.startsWith(".") && /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(f))
    .map((f) => { const st = fs.statSync(path.join(CARPETA, f)); return { url: "assets/imagenes/" + f, nombre: f, bytes: st.size, fecha: st.mtime }; })
    .sort((a, b) => b.fecha - a.fecha);
}

module.exports = { guardar, listar, MAX_BYTES, formatoReal };
