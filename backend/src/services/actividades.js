/* =====================================================================
   actividades.js — Comprobación de actividades de aprendizaje en el servidor.
   ===================================================================== */
const { consultar, uno } = require("../db/pool");
const { error } = require("../utils/http");
const progreso = require("./progreso");

async function comprobar(idUsuario, idActividad, respuestas) {
  const a = await uno("SELECT id_actividad, id_modulo FROM actividades WHERE id_actividad = ?", [idActividad]);
  if (!a) throw error(404, "No existe esa actividad.");
  if (!respuestas || typeof respuestas !== "object" || Array.isArray(respuestas)) throw error(400, "Faltan las respuestas.");
  await progreso.exigirDisponible(idUsuario, a.id_modulo);

  const items = await consultar("SELECT id_item AS id, respuesta FROM actividad_items WHERE id_actividad = ?", [idActividad]);
  const marcas = {};
  items.forEach((i) => { marcas[i.id] = String(respuestas[i.id] ?? "") === i.respuesta; });
  const completada = items.length > 0 && items.every((i) => marcas[i.id]);

  if (completada) {
    await progreso.iniciarModulo(idUsuario, a.id_modulo);
    await consultar(
      `INSERT INTO progreso_actividad (id_usuario, id_actividad, completado, fecha_completado) VALUES (?, ?, 1, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE completado = 1, fecha_completado = COALESCE(fecha_completado, UTC_TIMESTAMP())`, [idUsuario, idActividad]);
  }
  return { marcas, completada };
}

module.exports = { comprobar };
