/* =====================================================================
   simulador.js — Historial de sesiones en el simulador (práctica y desafíos).
   La duración la calcula el servidor con sus propias fechas.
   ===================================================================== */
const { consultar, uno } = require("../db/pool");
const { error } = require("../utils/http");

const MAX_SEGUNDOS = 4 * 3600;   // una sesión nunca cuenta más de 4 h (por si se queda abierta)

async function iniciar(idUsuario, modo) {
  if (!["practica", "desafio"].includes(modo)) throw error(400, "El modo debe ser practica o desafio.");
  const r = await consultar("INSERT INTO sesiones_simulador (id_usuario, modo, fecha_inicio) VALUES (?, ?, UTC_TIMESTAMP())", [idUsuario, modo]);
  return { id: r.insertId };
}

async function finalizar(idUsuario, idSesion) {
  const s = await uno("SELECT id_sesion FROM sesiones_simulador WHERE id_sesion = ? AND id_usuario = ?", [idSesion, idUsuario]);
  if (!s) throw error(404, "No existe esa sesión.");
  await consultar(
    `UPDATE sesiones_simulador SET fecha_fin = UTC_TIMESTAMP(), duracion_segundos = LEAST(TIMESTAMPDIFF(SECOND, fecha_inicio, UTC_TIMESTAMP()), ?)
      WHERE id_sesion = ? AND fecha_fin IS NULL`, [MAX_SEGUNDOS, idSesion]);
}

const mias = (idUsuario) => consultar(
  `SELECT id_sesion AS id, modo, fecha_inicio AS fecha, duracion_segundos AS duracionSeg FROM sesiones_simulador
    WHERE id_usuario = ? AND fecha_fin IS NOT NULL ORDER BY fecha_inicio DESC, id_sesion DESC LIMIT 200`, [idUsuario]);

module.exports = { iniciar, finalizar, mias };
