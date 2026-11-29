/* =====================================================================
   tiempos-desafio.js — Segundos mínimos creíbles de cada condición del simulador.
   El servidor rechaza un desafío si un paso se completó más rápido que esto.
   Si se cambian aquí (porque cambió el simulador), sincronizarTiempos()
   actualiza también las bases que ya estaban creadas, sin borrar nada.
   ===================================================================== */
const SEGUNDOS_MINIMOS = { "apagado-bateria": 9, estable: 7 };

/** q(sql, params) ejecuta una consulta. Devuelve true si cambió algo. */
async function sincronizarTiempos(q) {
  let cambios = 0;
  for (const [cond, seg] of Object.entries(SEGUNDOS_MINIMOS)) {
    const r = await q("UPDATE `pasos_desafio` SET segundos_minimos = ? WHERE condicion = ? AND segundos_minimos <> ?", [seg, cond, seg]);
    cambios += (Array.isArray(r) ? r[0] : r).affectedRows || 0;
  }
  if (cambios) {
    await q(`UPDATE \`desafios\` d SET duracion_minima_segundos = GREATEST(
               6 * (SELECT COUNT(*) FROM \`pasos_desafio\` p WHERE p.id_desafio = d.id_desafio),
               (SELECT COALESCE(SUM(p.segundos_minimos), 0) FROM \`pasos_desafio\` p WHERE p.id_desafio = d.id_desafio) + 5)`, []);
  }
  return cambios > 0;
}

module.exports = { SEGUNDOS_MINIMOS, sincronizarTiempos };
