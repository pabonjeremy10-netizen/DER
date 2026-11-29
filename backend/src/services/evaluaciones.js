/* =====================================================================
   evaluaciones.js — Armado y calificación de evaluaciones EN EL SERVIDOR.
   Al navegador solo viajan enunciados y opciones; las respuestas
   correctas y las explicaciones se entregan únicamente al calificar.
   ===================================================================== */
const { consultar, uno, transaccion } = require("../db/pool");
const { error, barajar } = require("../utils/http");
const progreso = require("./progreso");

const VENCE_HORAS = 2;   // un intento abierto se puede retomar durante este tiempo

/** Preguntas del intento, sin revelar cuál opción es la correcta. */
async function armarPreguntas(idIntento) {
  const filas = await consultar(
    `SELECT p.id_pregunta AS id, p.tipo, p.enunciado AS texto, p.video_url AS video, p.imagen_url AS imagen FROM respuestas_estudiante re
       JOIN preguntas p ON p.id_pregunta = re.id_pregunta WHERE re.id_intento = ? ORDER BY re.orden`, [idIntento]);
  const ops = await consultar(
    `SELECT id_opcion AS id, id_pregunta AS pregunta, texto_opcion AS texto FROM opciones_respuesta
      WHERE id_pregunta IN (?) ORDER BY id_opcion`, [filas.map((f) => f.id)]);
  return filas.map((f) => {
    const o = ops.filter((x) => x.pregunta === f.id).map(({ id, texto }) => ({ id, texto }));
    return { ...f, opciones: f.tipo === "vf" ? o : barajar(o) };   // verdadero/falso siempre en el mismo orden
  });
}

async function iniciar(idUsuario, idModulo) {
  const ev = await uno("SELECT id_evaluacion, cantidad_preguntas, porcentaje_aprobacion FROM evaluaciones WHERE id_modulo = ? AND activo = 1", [idModulo]);
  if (!ev) throw error(404, "Este módulo no tiene evaluación disponible.");
  const est = await progreso.estadoModulo(idUsuario, idModulo);
  if (est.bloqueado) throw error(403, "Este módulo está bloqueado. Completa primero el módulo anterior.");
  if (!est.estudioCompleto) throw error(403, "Completa todas las lecciones y actividades para habilitar la evaluación.");

  // La evaluación usa TODAS las preguntas activas del banco, en el mismo orden en que aparecen en el banco.
  const banco = (await consultar("SELECT id_pregunta AS id FROM preguntas WHERE id_evaluacion = ? AND activa = 1 ORDER BY orden, id_pregunta", [ev.id_evaluacion])).map((p) => p.id);
  if (!banco.length) throw error(409, "Este módulo todavía no tiene preguntas. Avísale a tu docente.");

  let intento = await uno(
    `SELECT id_intento FROM intentos_evaluacion WHERE id_usuario = ? AND id_evaluacion = ? AND fecha_fin IS NULL
        AND fecha_inicio > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${VENCE_HORAS} HOUR) ORDER BY id_intento DESC LIMIT 1`, [idUsuario, ev.id_evaluacion]);
  let id = intento && intento.id_intento;
  if (id) {
    // Si el docente cambió el banco (agregó, quitó, editó u ordenó preguntas) desde que se abrió este intento,
    // el intento sin enviar se descarta y se arma uno nuevo con las preguntas actuales.
    const delIntento = (await consultar("SELECT id_pregunta AS id FROM respuestas_estudiante WHERE id_intento = ? ORDER BY orden", [id])).map((p) => p.id);
    if (delIntento.join(",") !== banco.join(",")) {
      await transaccion(async (q) => {
        await q("DELETE FROM respuestas_estudiante WHERE id_intento = ?", [id]);
        await q("DELETE FROM intentos_evaluacion WHERE id_intento = ? AND fecha_fin IS NULL", [id]);
      });
      id = null;
    }
  }
  if (!id) {
    id = await transaccion(async (q) => {
      const r = await q("INSERT INTO intentos_evaluacion (id_usuario, id_evaluacion, fecha_inicio, total_preguntas) VALUES (?, ?, UTC_TIMESTAMP(), ?)",
        [idUsuario, ev.id_evaluacion, banco.length]);
      await q("INSERT INTO respuestas_estudiante (id_intento, id_pregunta, orden) VALUES ?", [banco.map((idP, i) => [r.insertId, idP, i + 1])]);
      return r.insertId;
    });
    await progreso.iniciarModulo(idUsuario, idModulo);
  }
  const preguntas = await armarPreguntas(id);
  return { intento: id, total: preguntas.length, umbral: ev.porcentaje_aprobacion, preguntas };
}

async function finalizar(idUsuario, idIntento, respuestas) {
  if (!respuestas || typeof respuestas !== "object" || Array.isArray(respuestas)) throw error(400, "Faltan las respuestas.");
  const it = await uno(
    `SELECT ie.id_intento, ie.fecha_fin, e.id_modulo, e.porcentaje_aprobacion AS umbral
       FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id_evaluacion = ie.id_evaluacion
      WHERE ie.id_intento = ? AND ie.id_usuario = ?`, [idIntento, idUsuario]);
  if (!it) throw error(404, "No existe ese intento.");
  if (it.fecha_fin) throw error(409, "Esta evaluación ya fue enviada.");
  await progreso.exigirDisponible(idUsuario, it.id_modulo);

  const filas = await consultar(
    `SELECT re.id_respuesta, p.id_pregunta AS pregunta, p.explicacion,
            (SELECT o.id_opcion FROM opciones_respuesta o WHERE o.id_pregunta = p.id_pregunta AND o.es_correcta = 1 LIMIT 1) AS correcta
       FROM respuestas_estudiante re JOIN preguntas p ON p.id_pregunta = re.id_pregunta
      WHERE re.id_intento = ? ORDER BY re.orden`, [idIntento]);

  // La opción elegida debe existir y pertenecer a esa pregunta del intento
  const validas = new Set((await consultar("SELECT id_opcion, id_pregunta FROM opciones_respuesta WHERE id_pregunta IN (?)", [filas.map((f) => f.pregunta)]))
    .map((o) => `${o.id_pregunta}:${o.id_opcion}`));
  const permitidas = new Set(filas.map((f) => String(f.pregunta)));
  for (const [idP, idO] of Object.entries(respuestas)) {
    if (!permitidas.has(idP)) throw error(400, "Hay respuestas de preguntas que no son de este intento.");
    if (idO !== null && !validas.has(`${idP}:${idO}`)) throw error(400, "Hay una opción que no pertenece a su pregunta.");
  }

  // Hay que responder TODAS las preguntas: no se puede enviar la evaluación con preguntas en blanco.
  const sinResponder = filas.filter((f) => respuestas[f.pregunta] == null).length;
  if (sinResponder) throw error(400, `Te falta${sinResponder === 1 ? "" : "n"} ${sinResponder} pregunta${sinResponder === 1 ? "" : "s"} por responder. Responde todas antes de enviar.`);

  const detalle = filas.map((f) => {
    const elegida = respuestas[f.pregunta] != null ? Number(respuestas[f.pregunta]) : null;
    return { pregunta: f.pregunta, id_respuesta: f.id_respuesta, elegida, correcta: f.correcta, ok: elegida !== null && elegida === f.correcta, explicacion: f.explicacion };
  });
  const correctas = detalle.filter((d) => d.ok).length;
  const total = detalle.length;
  const porcentaje = total ? Math.round((correctas / total) * 100) : 0;
  const aprobado = porcentaje >= it.umbral;

  await transaccion(async (q) => {
    for (const d of detalle) await q("UPDATE respuestas_estudiante SET id_opcion = ?, es_correcta = ? WHERE id_respuesta = ?", [d.elegida, d.ok, d.id_respuesta]);
    await q(
      `UPDATE intentos_evaluacion SET fecha_fin = UTC_TIMESTAMP(), puntaje = ?, porcentaje = ?, aprobado = ?, total_preguntas = ?,
              porcentaje_requerido = ?, duracion_segundos = TIMESTAMPDIFF(SECOND, fecha_inicio, UTC_TIMESTAMP()) WHERE id_intento = ?`,
      [correctas, porcentaje, aprobado, total, it.umbral, idIntento]);
  });
  const cierre = await progreso.actualizarCierre(idUsuario, it.id_modulo);
  const dur = (await uno("SELECT duracion_segundos AS d FROM intentos_evaluacion WHERE id_intento = ?", [idIntento])).d;

  return {
    intento: { id: idIntento, modulo: it.id_modulo, correctas, total, porcentaje, umbral: it.umbral, aprobado, duracionSeg: dur, fecha: new Date().toISOString() },
    detalle: detalle.map(({ pregunta, elegida, correcta, ok, explicacion }) => ({ pregunta, elegida, correcta, ok, explicacion })),
    cierre
  };
}

module.exports = { iniciar, finalizar };
