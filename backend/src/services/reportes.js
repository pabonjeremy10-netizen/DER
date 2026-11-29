/* =====================================================================
   reportes.js — Reportes para docentes y administradores.
   ===================================================================== */
const { consultar } = require("../db/pool");

/** Uso del simulador por estudiante (sesiones terminadas). */
const uso = () => consultar(
  `SELECT u.id_usuario AS id, u.nombre, u.correo, u.activo, COUNT(s.id_sesion) AS cantidad,
          COALESCE(SUM(s.duracion_segundos), 0) AS segundos, MAX(s.fecha_inicio) AS ultima
     FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol AND r.nombre = 'estudiante'
     LEFT JOIN sesiones_simulador s ON s.id_usuario = u.id_usuario AND s.fecha_fin IS NOT NULL
    GROUP BY u.id_usuario, u.nombre, u.correo, u.activo ORDER BY cantidad DESC, u.nombre`
).then((f) => f.map((x) => ({ ...x, activo: !!x.activo })));

module.exports = { uso };
