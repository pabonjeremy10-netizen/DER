/* =====================================================================
   http.js — Errores controlados de la API y utilidades de validación.
   ===================================================================== */
class ApiError extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
const error = (estado, mensaje) => new ApiError(estado, mensaje);

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validar = {
  texto(valor, nombre, { min = 1, max = 5000 } = {}) {
    if (typeof valor !== "string" || valor.trim().length < min) throw error(400, `Falta ${nombre}.`);
    if (valor.trim().length > max) throw error(400, `${nombre[0].toUpperCase() + nombre.slice(1)} es demasiado largo (máximo ${max} caracteres).`);
    return valor.trim();
  },
  correo(valor) {
    const v = String(valor || "").trim().toLowerCase();
    if (!CORREO.test(v) || v.length > 100) throw error(400, "El correo no es válido.");
    return v;
  },
  /** Enlace de video opcional: vacío → null. Acepta enlaces http(s) (YouTube, Vimeo, Google Drive,
      archivos .mp4/.webm) o un archivo local dentro de assets/videos/. */
  video(valor) {
    const v = String(valor == null ? "" : valor).trim();
    if (!v) return null;
    if (v.length > 500) throw error(400, "El enlace del video es demasiado largo (máximo 500 caracteres).");
    if (/^https?:\/\/[^\s<>"']+$/i.test(v)) return v;
    if (/^assets\/videos\/[\w\-. ()áéíóúñÁÉÍÓÚÑ/]+\.(mp4|webm|ogg|m4v)$/i.test(v) && !v.includes("..")) return v;
    throw error(400, "El enlace del video no es válido. Pega un enlace que empiece por https:// o un archivo como assets/videos/nombre.mp4.");
  },
  /** Imagen opcional: vacío → null. Acepta enlaces http(s) o un archivo local dentro de assets/imagenes/. */
  imagen(valor) {
    const v = String(valor == null ? "" : valor).trim();
    if (!v) return null;
    if (v.length > 500) throw error(400, "El enlace de la imagen es demasiado largo (máximo 500 caracteres).");
    if (/^https?:\/\/[^\s<>"']+$/i.test(v)) return v;
    if (/^assets\/imagenes\/[\w\-. ()áéíóúñÁÉÍÓÚÑ/]+\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(v) && !v.includes("..")) return v;
    throw error(400, "La imagen no es válida. Súbela desde tu computador o pega un enlace que empiece por https://.");
  },
  entero(valor, nombre) {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 1) throw error(400, `${nombre} no es válido.`);
    return n;
  }
};

const barajar = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

module.exports = { ApiError, error, validar, barajar };
