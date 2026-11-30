/* =====================================================================
   env.js — Lee la configuración del archivo .env (una sola vez).
   Ningún otro archivo debe leer process.env directamente.
   ===================================================================== */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env"), quiet: true });

const env = process.env;
const produccion = env.NODE_ENV === "production";
const SECRETO_POR_DEFECTO = "cambia-esto-por-una-frase-larga-y-secreta";

if (produccion && (!env.JWT_SECRETO || env.JWT_SECRETO === SECRETO_POR_DEFECTO)) {
  throw new Error("En producción debes definir JWT_SECRETO en el archivo .env con una frase larga y secreta.");
}

module.exports = {
  produccion,
  // En la nube (Render, Railway…) la plataforma asigna el puerto en PORT; en el PC se usa PUERTO.
  puerto: Number(env.PORT) || Number(env.PUERTO) || 3000,
  // Detrás del proxy de la nube todos llegan con la misma IP: hay que confiar en él para que el
  // límite de intentos de login sea por persona. Render se detecta solo; en otra nube: CONFIAR_PROXY=1.
  confiarProxy: env.CONFIAR_PROXY !== undefined ? Number(env.CONFIAR_PROXY) || 0 : (env.RENDER ? 1 : 0),
  db: {
    host: env.DB_HOST || "localhost",
    port: Number(env.DB_PUERTO) || 3306,
    user: env.DB_USUARIO || "root",
    password: env.DB_CLAVE || "",
    database: env.DB_NOMBRE || "simulador_motos",
    // Bases en la nube (TiDB Cloud, Aiven…) exigen conexión cifrada: DB_SSL=true
    ssl: /^(1|true|si|sí)$/i.test(env.DB_SSL || "") ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined
  },
  // Primera cuenta de administrador: la crea "npm run db:setup" en una base vacía.
  adminInicial: {
    nombre: (env.ADMIN_NOMBRE || "").trim(),
    correo: (env.ADMIN_CORREO || "").trim().toLowerCase(),
    clave: env.ADMIN_CLAVE || ""
  },
  // Tamaño máximo de un video subido desde el panel (en MB). Se guarda en la base de datos:
  // para videos largos es mejor un enlace de YouTube o Google Drive.
  videoMaxMb: Math.max(1, Number(env.VIDEO_MAX_MB) || 100),
  // Tamaño máximo de una imagen subida desde el panel (en MB).
  imagenMaxMb: Math.max(1, Number(env.IMAGEN_MAX_MB) || 20),
  // Espacio total para imágenes y videos subidos (en MB), dentro de la base de datos.
  // La base gratuita de TiDB tiene 5 GB: si se llena, se bloquea toda la plataforma.
  mediosMaxMb: Math.max(10, Number(env.MEDIOS_MAX_MB) || 2048),
  jwt: { secreto: env.JWT_SECRETO || SECRETO_POR_DEFECTO, expira: env.JWT_EXPIRA || "8h" },
  // Tutor con IA (Google Gemini). La clave se saca gratis en https://aistudio.google.com/apikey
  // y SOLO vive aquí, en el servidor: el navegador nunca la ve.
  /* Entrar con Google: el "ID de cliente" de Google Cloud (no es secreto). Vacío = el botón no aparece. */
  google: { clienteId: String(env.GOOGLE_CLIENT_ID || "").trim() },
  gemini: {
    clave: (env.GEMINI_API_KEY || "").trim(),
    // Modelos a probar en orden (si Google retira uno, se usa el siguiente). Se puede cambiar en .env.
    modelos: (env.GEMINI_MODELO || "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-lite-latest,gemini-3.5-flash,gemini-flash-latest").split(",").map((s) => s.trim()).filter(Boolean)
  },
  corsOrigenes: (env.CORS_ORIGENES || "http://localhost:3000,http://localhost:5500,http://127.0.0.1:5500")
    .split(",").map((s) => s.trim()).filter(Boolean),
  // Carpeta del frontend (la raíz del repositorio) para servirlo desde el mismo servidor.
  raizFrontend: path.join(__dirname, "..", "..", "..")
};
