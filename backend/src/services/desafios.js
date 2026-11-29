/* =====================================================================
   desafios.js — Sesiones y verificación de resultados de desafíos.

   El navegador NO decide si un desafío se superó. El flujo es:
     1. iniciar():  el servidor abre un intento y empieza a medir el tiempo.
     2. el simulador valida el juego y envía el registro de acciones.
     3. registrarResultado(): el servidor comprueba que
          - la sesión es del estudiante y sigue abierta,
          - se completaron TODOS los pasos, en orden, con sus acciones de soporte
            (la pieza correcta seleccionada, instalada, etc.),
          - el tiempo registrado cabe en el tiempo real transcurrido,
          - el desafío no se resolvió en menos del tiempo mínimo creíble.
        Errores y pistas se calculan desde el registro, no desde lo que diga el navegador.
   Esto eleva mucho la dificultad de hacer trampa, pero no es infalible: el
   simulador corre en el navegador del estudiante (ver README).
   ===================================================================== */
const crypto = require("crypto");
const { consultar, uno, transaccion } = require("../db/pool");
const { error } = require("../utils/http");
const progreso = require("./progreso");

async function iniciar(idUsuario, codigo) {
  const d = await uno("SELECT id_desafio, id_modulo FROM desafios WHERE codigo = ? AND activo = 1", [codigo]);
  if (!d) throw error(404, "No existe ese desafío.");
  const est = await progreso.estadoModulo(idUsuario, d.id_modulo);
  if (est.bloqueado) throw error(403, "Este módulo está bloqueado. Completa primero el módulo anterior.");
  if (!est.evalAprobada) throw error(403, "Aprueba la evaluación para desbloquear el desafío práctico.");
  const token = crypto.randomUUID();
  await consultar("INSERT INTO intentos_desafio (id_usuario, id_desafio, fecha_inicio, token) VALUES (?, ?, UTC_TIMESTAMP(), ?)", [idUsuario, d.id_desafio, token]);
  await progreso.iniciarModulo(idUsuario, d.id_modulo);
  return { sesion: token };
}

/** Devuelve null si el registro es coherente, o el motivo por el que se rechaza. (Función pura: se puede probar sola.) */
function verificarRegistro(pasos, acciones, transcurrido, minimoTotal) {
  if (!Array.isArray(acciones) || acciones.length === 0 || acciones.length > 1000) return "falta el registro de acciones o es demasiado largo";
  for (const a of acciones) {
    if (!a || typeof a.tipo !== "string" || a.tipo.length > 100 || !Number.isFinite(Number(a.t)) || Number(a.t) < 0 || (a.pieza != null && typeof a.pieza !== "string"))
      return "el registro de acciones tiene un formato inválido";
  }
  const idx = [];
  acciones.forEach((a, i) => { if (a.tipo.startsWith("paso:")) idx.push(i); });
  const codigos = idx.map((i) => acciones[i].tipo.slice(5));
  if (codigos.length !== pasos.length || codigos.some((c, i) => c !== pasos[i].codigo)) return "no se completaron todos los pasos del desafío, en orden";

  let previoIdx = -1, previoT = 0;
  for (let k = 0; k < pasos.length; k++) {
    const p = pasos[k], i = idx[k], t = Number(acciones[i].t);
    if (t < previoT) return "los tiempos del registro no son consecutivos";
    const ventana = acciones.slice(previoIdx + 1, i);
    const piezas = String(p.pieza_objetivo || "").split(",").filter(Boolean);
    const hay = (tipo) => ventana.some((a) => a.tipo === tipo && (!piezas.length || piezas.includes(a.pieza)));
    const necesita = { "intento-arranque": "intento-arranque", seleccionar: "seleccion:ok", instalar: "instalar", retirar: "retirar" }[p.accion_esperada];
    if (necesita && !hay(necesita)) return `falta la acción requerida del ${p.codigo}`;
    if (t - previoT < p.segundos_minimos - 1) return `el ${p.codigo} se completó más rápido de lo posible`;
    previoIdx = i; previoT = t;
  }
  if (previoT > transcurrido + 5) return "el tiempo registrado es mayor que el tiempo real transcurrido";
  if (transcurrido < minimoTotal) return "el desafío se resolvió más rápido de lo posible";
  return null;
}

async function registrarResultado(idUsuario, token, acciones) {
  const it = await uno(
    `SELECT i.id_intento_desafio AS id, i.completado, i.id_desafio, d.id_modulo, d.duracion_minima_segundos AS minimo,
            TIMESTAMPDIFF(SECOND, i.fecha_inicio, UTC_TIMESTAMP()) AS transcurrido
       FROM intentos_desafio i JOIN desafios d ON d.id_desafio = i.id_desafio
      WHERE i.token = ? AND i.id_usuario = ?`, [token, idUsuario]);
  if (!it) throw error(404, "No existe esa sesión de desafío.");
  if (it.completado) throw error(409, "El resultado de este desafío ya fue registrado.");

  const pasos = await consultar(
    "SELECT id_paso, codigo, pieza_objetivo, accion_esperada, segundos_minimos FROM pasos_desafio WHERE id_desafio = ? ORDER BY orden", [it.id_desafio]);
  const motivo = verificarRegistro(pasos, acciones, it.transcurrido, it.minimo);
  if (motivo) throw error(422, "No se pudo validar el desafío: " + motivo + ".");

  const errores = acciones.filter((a) => a.tipo.startsWith("error:")).length;
  const pistas = acciones.filter((a) => a.tipo === "pista").length;
  const idPaso = Object.fromEntries(pasos.map((p) => [p.codigo, p.id_paso]));
  await transaccion(async (q) => {
    await q("INSERT INTO acciones_desafio (id_intento_desafio, id_paso, tipo_accion, pieza, correcta, orden, segundo) VALUES ?",
      [acciones.map((a, i) => [it.id, a.tipo.startsWith("paso:") ? idPaso[a.tipo.slice(5)] || null : null, a.tipo, a.pieza || null, !a.tipo.startsWith("error:"), i + 1, Math.round(Number(a.t))])]);
    await q(
      `UPDATE intentos_desafio SET completado = 1, fecha_fin = UTC_TIMESTAMP(), duracion_segundos = ?, errores = ?, pistas_utilizadas = ? WHERE id_intento_desafio = ?`,
      [it.transcurrido, errores, pistas, it.id]);
  });
  const cierre = await progreso.actualizarCierre(idUsuario, it.id_modulo);
  return { ok: true, errores, pistas, duracionSeg: it.transcurrido, ...cierre };
}

module.exports = { iniciar, registrarResultado, verificarRegistro };
