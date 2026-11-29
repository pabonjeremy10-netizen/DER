/* =====================================================================
   preguntas.js — Banco de preguntas (docente y administrador lo consultan y lo editan).
   Para no perder el historial de los estudiantes:
     - eliminar = desactivar (activa = 0), no borrar;
     - editar una pregunta que ya fue respondida crea una versión nueva y
       desactiva la anterior, así los intentos viejos conservan su texto.
   ===================================================================== */
const { consultar, uno, transaccion } = require("../db/pool");
const { error, validar } = require("../utils/http");

const TIPOS = ["opcion", "vf", "situacion"];

async function cargar(ids) {
  if (!ids.length) return [];
  const ps = await consultar("SELECT id_pregunta AS id, tipo, enunciado, explicacion, orden, video_url AS video, imagen_url AS imagen FROM preguntas WHERE id_pregunta IN (?) ORDER BY orden, id_pregunta", [ids]);
  const ops = await consultar("SELECT id_opcion AS id, id_pregunta AS pregunta, texto_opcion AS texto, es_correcta AS correcta FROM opciones_respuesta WHERE id_pregunta IN (?) ORDER BY id_opcion", [ids]);
  return ps.map((p) => ({ ...p, opciones: ops.filter((o) => o.pregunta === p.id).map((o) => ({ id: o.id, texto: o.texto, correcta: !!o.correcta })) }));
}

async function listar(idModulo) {
  const filas = await consultar(
    `SELECT p.id_pregunta AS id FROM preguntas p JOIN evaluaciones e ON e.id_evaluacion = p.id_evaluacion
      WHERE e.id_modulo = ? AND p.activa = 1 ORDER BY p.orden, p.id_pregunta`, [idModulo]);
  return cargar(filas.map((f) => f.id));
}

function validarPregunta(b) {
  const tipo = String(b.tipo || "");
  if (!TIPOS.includes(tipo)) throw error(400, "El tipo de pregunta no es válido.");
  const enunciado = validar.texto(b.enunciado, "el enunciado", { max: 2000 });
  const explicacion = validar.texto(b.explicacion, "la retroalimentación", { max: 2000 });
  let opciones = Array.isArray(b.opciones) ? b.opciones.map((o) => ({ texto: String(o && o.texto || "").trim(), correcta: !!(o && o.correcta) })) : [];
  if (tipo === "vf") {
    if (opciones.length !== 2) throw error(400, "Una pregunta de verdadero o falso tiene exactamente dos opciones.");
    opciones[0].texto = "Verdadero"; opciones[1].texto = "Falso";
  }
  if (opciones.length < 2 || opciones.length > 6) throw error(400, "Agrega entre 2 y 6 opciones.");
  if (opciones.some((o) => !o.texto || o.texto.length > 500)) throw error(400, "Todas las opciones deben tener texto (máximo 500 caracteres).");
  if (opciones.filter((o) => o.correcta).length !== 1) throw error(400, "Marca exactamente una opción como correcta.");
  return { tipo, enunciado, explicacion, opciones, video: validar.video(b.video), imagen: validar.imagen(b.imagen) };
}

const insertarOpciones = (q, idPregunta, opciones) =>
  q("INSERT INTO opciones_respuesta (id_pregunta, texto_opcion, es_correcta) VALUES ?", [opciones.map((o) => [idPregunta, o.texto, o.correcta])]);

async function evaluacionDe(idModulo) {
  const ev = await uno("SELECT id_evaluacion FROM evaluaciones WHERE id_modulo = ?", [idModulo]);
  if (!ev) throw error(404, "Ese módulo no tiene evaluación.");
  return ev.id_evaluacion;
}

async function crear(idModulo, body) {
  const d = validarPregunta(body);
  const ev = await evaluacionDe(idModulo);
  const id = await transaccion(async (q) => {
    const [{ m }] = await q("SELECT COALESCE(MAX(orden), 0) AS m FROM preguntas WHERE id_evaluacion = ?", [ev]);
    const r = await q("INSERT INTO preguntas (id_evaluacion, enunciado, explicacion, orden, tipo, video_url, imagen_url) VALUES (?, ?, ?, ?, ?, ?, ?)", [ev, d.enunciado, d.explicacion, m + 1, d.tipo, d.video, d.imagen]);
    await insertarOpciones(q, r.insertId, d.opciones);
    return r.insertId;
  });
  return (await cargar([id]))[0];
}

async function actualizar(idPregunta, body) {
  const d = validarPregunta(body);
  const p = await uno("SELECT id_pregunta, id_evaluacion, orden FROM preguntas WHERE id_pregunta = ? AND activa = 1", [idPregunta]);
  if (!p) throw error(404, "No existe esa pregunta.");
  const [{ n }] = await consultar("SELECT COUNT(*) AS n FROM respuestas_estudiante WHERE id_pregunta = ? AND id_opcion IS NOT NULL", [idPregunta]);
  const id = await transaccion(async (q) => {
    if (n === 0) {   // nadie la ha respondido: se edita en el sitio
      await q("UPDATE preguntas SET enunciado = ?, explicacion = ?, tipo = ?, video_url = ?, imagen_url = ? WHERE id_pregunta = ?", [d.enunciado, d.explicacion, d.tipo, d.video, d.imagen, idPregunta]);
      await q("DELETE FROM opciones_respuesta WHERE id_pregunta = ?", [idPregunta]);
      await insertarOpciones(q, idPregunta, d.opciones);
      return idPregunta;
    }
    await q("UPDATE preguntas SET activa = 0 WHERE id_pregunta = ?", [idPregunta]);   // versión nueva
    const r = await q("INSERT INTO preguntas (id_evaluacion, enunciado, explicacion, orden, tipo, video_url, imagen_url) VALUES (?, ?, ?, ?, ?, ?, ?)", [p.id_evaluacion, d.enunciado, d.explicacion, p.orden, d.tipo, d.video, d.imagen]);
    await insertarOpciones(q, r.insertId, d.opciones);
    return r.insertId;
  });
  return (await cargar([id]))[0];
}

async function eliminar(idPregunta) {
  const r = await consultar("UPDATE preguntas SET activa = 0 WHERE id_pregunta = ? AND activa = 1", [idPregunta]);
  if (!r.affectedRows) throw error(404, "No existe esa pregunta.");
}

/** Cambia el orden del banco de un módulo. ids: las preguntas activas del módulo en el orden deseado. */
async function ordenar(idModulo, ids) {
  if (!Array.isArray(ids) || !ids.length) throw error(400, "Envía las preguntas en el orden deseado.");
  ids = ids.map((x) => validar.entero(x, "La pregunta"));
  const actuales = (await consultar(
    `SELECT p.id_pregunta AS id FROM preguntas p JOIN evaluaciones e ON e.id_evaluacion = p.id_evaluacion
      WHERE e.id_modulo = ? AND p.activa = 1`, [idModulo])).map((p) => p.id);
  if (ids.length !== actuales.length || new Set(ids).size !== ids.length || ids.some((x) => !actuales.includes(x)))
    throw error(409, "El banco cambió mientras lo ordenabas. Recarga la lista e inténtalo de nuevo.");
  await transaccion(async (q) => { for (const [i, idP] of ids.entries()) await q("UPDATE preguntas SET orden = ? WHERE id_pregunta = ?", [i + 1, idP]); });
  return listar(idModulo);
}

module.exports = { listar, crear, actualizar, eliminar, ordenar, validarPregunta };
