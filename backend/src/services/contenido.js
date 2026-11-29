/* =====================================================================
   contenido.js — Edición del curso por el docente o el administrador:
   módulos, lecciones (texto, ideas clave y videos) y actividades.

   Reglas para no romper el avance de los estudiantes:
   - Un módulo nuevo nace como BORRADOR (activo = 0): los estudiantes no lo
     ven hasta que se publica. Para publicarlo necesita al menos 1 lección
     y 1 pregunta en el banco.
   - Solo se puede eliminar un módulo en borrador que ningún estudiante usó.
   - El progreso se calcula desde las tablas (ver progreso.js): agregar una
     lección a un módulo en curso la vuelve obligatoria para quien no ha
     presentado la evaluación; un módulo ya completado sigue completado.
   ===================================================================== */
const { consultar, uno, transaccion } = require("../db/pool");
const { error, validar } = require("../utils/http");
const { umbral } = require("./curso");

const NIVELES = ["basico", "intermedio", "avanzado"];
const TIPOS_ACTIVIDAD = ["relacionar", "ordenar"];
const MAX_VIDEOS = 20, MAX_IDEAS = 20, MAX_ITEMS = 20, MAX_IMAGENES = 30;
const json = (t) => { try { return JSON.parse(t) || []; } catch { return []; } };

const texto = (v, nombre, max, opcional) => {
  const s = String(v == null ? "" : v).trim();
  if (!s) { if (opcional) return ""; throw error(400, `Escribe ${nombre}.`); }
  if (s.length > max) throw error(400, `${nombre[0].toUpperCase() + nombre.slice(1)} es demasiado largo (máximo ${max} caracteres).`);
  return s;
};

async function moduloExiste(idModulo) {
  const m = await uno("SELECT id_modulo AS id, activo FROM modulos WHERE id_modulo = ?", [idModulo]);
  if (!m) throw error(404, "No existe ese módulo.");
  return m;
}

/* ---------------- Lectura completa (incluye respuestas, solo para personal) ---------------- */
async function obtenerModulo(idModulo) {
  const m = await uno(
    `SELECT m.id_modulo AS id, m.nombre, m.descripcion, m.nivel, m.orden, m.activo,
            (SELECT COUNT(*) FROM desafios d WHERE d.id_modulo = m.id_modulo AND d.activo = 1) AS desafios,
            (SELECT COUNT(*) FROM preguntas p JOIN evaluaciones e ON e.id_evaluacion = p.id_evaluacion WHERE e.id_modulo = m.id_modulo AND p.activa = 1) AS preguntas
       FROM modulos m WHERE m.id_modulo = ?`, [idModulo]);
  if (!m) throw error(404, "No existe ese módulo.");
  const [lecs, acts, items, [{ usado }]] = await Promise.all([
    consultar("SELECT id_leccion AS id, titulo, contenido, ideas_clave, videos, imagenes FROM lecciones WHERE id_modulo = ? ORDER BY orden, id_leccion", [idModulo]),
    consultar("SELECT id_actividad AS id, titulo, descripcion, tipo, video_url AS video, imagen_url AS imagen FROM actividades WHERE id_modulo = ? ORDER BY orden, id_actividad", [idModulo]),
    consultar(`SELECT i.id_actividad AS actividad, i.termino, i.respuesta FROM actividad_items i JOIN actividades a ON a.id_actividad = i.id_actividad
                WHERE a.id_modulo = ? ORDER BY i.id_actividad, i.orden, i.id_item`, [idModulo]),
    consultar(`SELECT (SELECT COUNT(*) FROM progreso_modulo WHERE id_modulo = ?) + (SELECT COUNT(*) FROM intentos_evaluacion ie JOIN evaluaciones e
                 ON e.id_evaluacion = ie.id_evaluacion WHERE e.id_modulo = ?) AS usado`, [idModulo, idModulo])
  ]);
  return {
    modulo: { id: m.id, nombre: m.nombre, descripcion: m.descripcion || "", nivel: m.nivel || "basico", orden: m.orden, publicado: !!m.activo,
      tieneDesafio: m.desafios > 0, preguntas: m.preguntas, usadoPorEstudiantes: usado > 0 },
    lecciones: lecs.map((l) => ({ id: l.id, titulo: l.titulo, contenido: l.contenido || "", claves: json(l.ideas_clave), videos: json(l.videos), imagenes: json(l.imagenes) })),
    actividades: acts.map((a) => ({ id: a.id, titulo: a.titulo, instrucciones: a.descripcion || "", tipo: a.tipo, video: a.video, imagen: a.imagen || "",
      items: items.filter((i) => i.actividad === a.id).sort((x, y) => (a.tipo === "ordenar" ? Number(x.respuesta) - Number(y.respuesta) : 0))
        .map((i) => ({ termino: i.termino, respuesta: i.respuesta })) }))
  };
}

/* ---------------- Módulos ---------------- */
function validarModulo(b) {
  const nivel = String(b.nivel || "basico");
  if (!NIVELES.includes(nivel)) throw error(400, "El nivel no es válido.");
  return { nombre: texto(b.nombre, "el nombre del módulo", 100), descripcion: texto(b.descripcion, "el objetivo del módulo", 1000, true), nivel };
}

async function crearModulo(b) {
  const d = validarModulo(b || {});
  const u = await umbral();
  const id = await transaccion(async (q) => {
    const [{ m }] = await q("SELECT COALESCE(MAX(orden), 0) AS m FROM modulos");
    const r = await q("INSERT INTO modulos (nombre, descripcion, nivel, orden, activo) VALUES (?, ?, ?, ?, 0)", [d.nombre, d.descripcion, d.nivel, m + 1]);
    await q("INSERT INTO evaluaciones (id_modulo, titulo, descripcion, cantidad_preguntas, porcentaje_aprobacion) VALUES (?, ?, ?, 1, ?)",
      [r.insertId, "Evaluación: " + d.nombre, "Evaluación del módulo", u]);
    return r.insertId;
  });
  return obtenerModulo(id);
}

async function actualizarModulo(idModulo, b) {
  await moduloExiste(idModulo);
  const d = validarModulo(b || {});
  await consultar("UPDATE modulos SET nombre = ?, descripcion = ?, nivel = ? WHERE id_modulo = ?", [d.nombre, d.descripcion, d.nivel, idModulo]);
  return obtenerModulo(idModulo);
}

async function publicarModulo(idModulo, publicar) {
  await moduloExiste(idModulo);
  if (publicar) {
    const c = await obtenerModulo(idModulo);
    const falta = [];
    if (!c.lecciones.length) falta.push("al menos 1 lección");
    if (!c.modulo.preguntas) falta.push("al menos 1 pregunta en el banco de preguntas");
    if (falta.length) throw error(400, "Para publicar el módulo necesita " + falta.join(" y ") + ".");
  }
  await consultar("UPDATE modulos SET activo = ? WHERE id_modulo = ?", [publicar ? 1 : 0, idModulo]);
  return obtenerModulo(idModulo);
}

async function eliminarModulo(idModulo) {
  const c = await obtenerModulo(idModulo);
  if (c.modulo.publicado) throw error(409, "Primero oculta el módulo. Solo se pueden eliminar módulos en borrador.");
  if (c.modulo.usadoPorEstudiantes) throw error(409, "Este módulo ya tiene avance de estudiantes: no se puede eliminar, solo ocultar.");
  if (c.modulo.tieneDesafio) throw error(409, "Este módulo tiene un desafío del simulador: no se puede eliminar.");
  await consultar("DELETE FROM modulos WHERE id_modulo = ?", [idModulo]);   // borra en cascada sus lecciones, actividades y preguntas
  return { ok: true };
}

/* ---------------- Lecciones ---------------- */
function validarLeccion(b) {
  const titulo = texto(b.titulo, "el título de la lección", 150);
  // El contenido se escribe en párrafos separados por una línea en blanco.
  const contenido = texto(b.contenido, "el contenido de la lección", 20000)
    .replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).join("\n\n");
  const claves = (Array.isArray(b.claves) ? b.claves : []).map((c) => String(c || "").trim()).filter(Boolean);
  if (claves.length > MAX_IDEAS) throw error(400, `Máximo ${MAX_IDEAS} ideas clave por lección.`);
  if (claves.some((c) => c.length > 300)) throw error(400, "Cada idea clave puede tener máximo 300 caracteres.");
  const videos = [];
  for (const v of Array.isArray(b.videos) ? b.videos : []) {
    const url = validar.video(v && v.url), t = String((v && v.titulo) || "").trim();
    if (!url) { if (t) throw error(400, `Falta el enlace del video "${t.slice(0, 40)}".`); continue; }
    if (t.length > 150) throw error(400, "El título de un video es demasiado largo (máximo 150 caracteres).");
    videos.push({ titulo: t, url });
  }
  if (videos.length > MAX_VIDEOS) throw error(400, `Máximo ${MAX_VIDEOS} videos por lección.`);
  const imagenes = [];
  for (const im of Array.isArray(b.imagenes) ? b.imagenes : []) {
    const url = validar.imagen(im && im.url), t = String((im && im.titulo) || "").trim();
    if (!url) { if (t) throw error(400, `Falta la imagen "${t.slice(0, 40)}".`); continue; }
    if (t.length > 200) throw error(400, "La descripción de una imagen es demasiado larga (máximo 200 caracteres).");
    imagenes.push({ titulo: t, url });
  }
  if (imagenes.length > MAX_IMAGENES) throw error(400, `Máximo ${MAX_IMAGENES} imágenes por lección.`);
  return { titulo, contenido, claves: JSON.stringify(claves), videos: JSON.stringify(videos), imagenes: JSON.stringify(imagenes) };
}

async function crearLeccion(idModulo, b) {
  await moduloExiste(idModulo);
  const d = validarLeccion(b || {});
  const [{ m }] = await consultar("SELECT COALESCE(MAX(orden), 0) AS m FROM lecciones WHERE id_modulo = ?", [idModulo]);
  const r = await consultar("INSERT INTO lecciones (id_modulo, titulo, contenido, ideas_clave, videos, imagenes, orden) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [idModulo, d.titulo, d.contenido, d.claves, d.videos, d.imagenes, m + 1]);
  return { id: r.insertId };
}

async function actualizarLeccion(idLeccion, b) {
  if (!(await uno("SELECT 1 FROM lecciones WHERE id_leccion = ?", [idLeccion]))) throw error(404, "No existe esa lección.");
  const d = validarLeccion(b || {});
  await consultar("UPDATE lecciones SET titulo = ?, contenido = ?, ideas_clave = ?, videos = ?, imagenes = ? WHERE id_leccion = ?", [d.titulo, d.contenido, d.claves, d.videos, d.imagenes, idLeccion]);
  return { id: idLeccion };
}

async function eliminarLeccion(idLeccion) {
  const r = await consultar("DELETE FROM lecciones WHERE id_leccion = ?", [idLeccion]);
  if (!r.affectedRows) throw error(404, "No existe esa lección.");
  return { ok: true };
}

/* ---------------- Actividades ---------------- */
function validarActividad(b) {
  const tipo = String(b.tipo || "");
  if (!TIPOS_ACTIVIDAD.includes(tipo)) throw error(400, "El tipo de actividad no es válido.");
  const titulo = texto(b.titulo, "el título de la actividad", 150);
  const instrucciones = texto(b.instrucciones, "las instrucciones", 1000, true);
  const crudos = (Array.isArray(b.items) ? b.items : []).map((i) => ({ termino: String((i && i.termino) || "").trim(), respuesta: String((i && i.respuesta) || "").trim() }))
    .filter((i) => i.termino || i.respuesta);
  if (crudos.length < 2) throw error(400, tipo === "ordenar" ? "Escribe al menos 2 pasos para ordenar." : "Escribe al menos 2 parejas para relacionar.");
  if (crudos.length > MAX_ITEMS) throw error(400, `Máximo ${MAX_ITEMS} elementos por actividad.`);
  if (crudos.some((i) => i.termino.length > 500)) throw error(400, "Cada elemento puede tener máximo 500 caracteres.");
  let items;
  if (tipo === "ordenar") {
    if (crudos.some((i) => !i.termino)) throw error(400, "Hay un paso vacío.");
    items = crudos.map((i, k) => ({ termino: i.termino, respuesta: String(k + 1) }));   // el orden en que se escriben es el correcto
  } else {
    if (crudos.some((i) => !i.termino || !i.respuesta)) throw error(400, "Cada pareja necesita el elemento y su respuesta.");
    if (crudos.some((i) => i.respuesta.length > 255)) throw error(400, "Cada respuesta puede tener máximo 255 caracteres.");
    if (new Set(crudos.map((i) => i.respuesta)).size < 2) throw error(400, "Usa al menos 2 respuestas distintas; si todas son iguales no hay nada que relacionar.");
    items = crudos;
  }
  return { tipo, titulo, instrucciones, items, video: validar.video(b.video), imagen: validar.imagen(b.imagen) };
}

async function guardarItems(q, idActividad, items) {
  await q("DELETE FROM actividad_items WHERE id_actividad = ?", [idActividad]);
  await q("INSERT INTO actividad_items (id_actividad, orden, termino, respuesta) VALUES ?", [items.map((i, k) => [idActividad, k + 1, i.termino, i.respuesta])]);
}

async function crearActividad(idModulo, b) {
  await moduloExiste(idModulo);
  const d = validarActividad(b || {});
  const id = await transaccion(async (q) => {
    const [{ m }] = await q("SELECT COALESCE(MAX(orden), 0) AS m FROM actividades WHERE id_modulo = ?", [idModulo]);
    const r = await q("INSERT INTO actividades (id_modulo, titulo, descripcion, tipo, orden, video_url, imagen_url) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [idModulo, d.titulo, d.instrucciones, d.tipo, m + 1, d.video, d.imagen]);
    await guardarItems(q, r.insertId, d.items);
    return r.insertId;
  });
  return { id };
}

async function actualizarActividad(idActividad, b) {
  if (!(await uno("SELECT 1 FROM actividades WHERE id_actividad = ?", [idActividad]))) throw error(404, "No existe esa actividad.");
  const d = validarActividad(b || {});
  await transaccion(async (q) => {
    await q("UPDATE actividades SET titulo = ?, descripcion = ?, tipo = ?, video_url = ?, imagen_url = ? WHERE id_actividad = ?", [d.titulo, d.instrucciones, d.tipo, d.video, d.imagen, idActividad]);
    await guardarItems(q, idActividad, d.items);
  });
  return { id: idActividad };
}

async function eliminarActividad(idActividad) {
  const r = await consultar("DELETE FROM actividades WHERE id_actividad = ?", [idActividad]);
  if (!r.affectedRows) throw error(404, "No existe esa actividad.");
  return { ok: true };
}

/* ---------------- Orden de lecciones y actividades ---------------- */
async function ordenar(tabla, idModulo, ids) {
  const col = tabla === "lecciones" ? "id_leccion" : "id_actividad";
  if (!Array.isArray(ids) || !ids.length) throw error(400, "Envía los elementos en el orden deseado.");
  ids = ids.map((x) => validar.entero(x, "El elemento"));
  const actuales = (await consultar(`SELECT ${col} AS id FROM ${tabla} WHERE id_modulo = ?`, [idModulo])).map((r) => r.id);
  if (ids.length !== actuales.length || new Set(ids).size !== ids.length || ids.some((x) => !actuales.includes(x)))
    throw error(409, "La lista cambió mientras la ordenabas. Recarga e inténtalo de nuevo.");
  await transaccion(async (q) => { for (const [i, id] of ids.entries()) await q(`UPDATE ${tabla} SET orden = ? WHERE ${col} = ?`, [i + 1, id]); });
  return obtenerModulo(idModulo);
}

module.exports = {
  obtenerModulo, crearModulo, actualizarModulo, publicarModulo, eliminarModulo,
  crearLeccion, actualizarLeccion, eliminarLeccion, crearActividad, actualizarActividad, eliminarActividad,
  ordenarLecciones: (m, ids) => ordenar("lecciones", m, ids), ordenarActividades: (m, ids) => ordenar("actividades", m, ids)
};
