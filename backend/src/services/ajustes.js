/* =====================================================================
   ajustes.js — Configuración del curso (la edita el docente o el administrador).
   ===================================================================== */
const { consultar } = require("../db/pool");
const { error } = require("../utils/http");

/** Porcentaje mínimo para aprobar (aplica a todas las evaluaciones). */
async function fijarUmbral(valor) {
  const v = Number(valor);
  if (!Number.isFinite(v) || v < 1 || v > 100) throw error(400, "Escribe un porcentaje entre 1 y 100.");
  await consultar("UPDATE evaluaciones SET porcentaje_aprobacion = ?", [Math.round(v)]);
  return Math.round(v);
}

module.exports = { fijarUmbral };
