/* =====================================================================
   errores.js — Respuestas de error uniformes: { "error": "mensaje" }
   ===================================================================== */
const { ApiError } = require("../utils/http");
const { produccion } = require("../config/env");

const noEncontrado = (req, res) => res.status(404).json({ error: `No existe la ruta ${req.method} ${req.originalUrl}` });

// eslint-disable-next-line no-unused-vars
function manejarErrores(err, req, res, _next) {
  if (err instanceof ApiError) return res.status(err.estado).json({ error: err.message });
  if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Ese registro ya existe." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "El cuerpo de la petición no es JSON válido." });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "La petición es demasiado grande." });
  console.error("[ERROR]", req.method, req.originalUrl, "\n", err);
  res.status(500).json({ error: produccion ? "Ocurrió un error en el servidor." : `Error del servidor: ${err.message}` });
}

module.exports = { noEncontrado, manejarErrores };
