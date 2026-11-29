/* =====================================================================
   curso.js — Contenido del curso para el estudiante (módulos, lecciones,
   actividades). NUNCA incluye respuestas correctas de actividades ni
   preguntas: esas se verifican en el servidor.
   ===================================================================== */
const { consultar } = require("../db/pool");
const { barajar } = require("../utils/http");

const NIVELES = { basico: "Nivel básico", intermedio: "Nivel intermedio", avanzado: "Nivel avanzado" };
const json = (t) => { try { return JSON.parse(t) || []; } catch { return []; } };

async function umbral() {
  const f = (await consultar("SELECT porcentaje_aprobacion AS p FROM evaluaciones ORDER BY id_modulo LIMIT 1"))[0];
  return f ? f.p : 70;
}

/** incluirBorradores: el personal también ve los módulos sin publicar (para prepararlos). */
async function obtener(incluirBorradores = false) {
  const [mods, lecs, acts, items] = await Promise.all([
    consultar(`SELECT m.id_modulo AS id, m.nombre, m.descripcion AS objetivo, m.nivel, m.orden,
                      (SELECT COUNT(*) FROM preguntas p JOIN evaluaciones e ON e.id_evaluacion = p.id_evaluacion
                        WHERE e.id_modulo = m.id_modulo AND p.activa = 1) AS numPreguntas,
                      (SELECT e.cantidad_preguntas FROM evaluaciones e WHERE e.id_modulo = m.id_modulo) AS cantidadPreguntas,
                      (SELECT COUNT(*) FROM desafios d WHERE d.id_modulo = m.id_modulo AND d.activo = 1) AS desafios, m.activo
                 FROM modulos m ${incluirBorradores ? "" : "WHERE m.activo = 1"} ORDER BY m.orden, m.id_modulo`),
    consultar("SELECT id_leccion AS id, id_modulo AS modulo, titulo, contenido, ideas_clave, videos, imagenes FROM lecciones ORDER BY id_modulo, orden, id_leccion"),
    consultar("SELECT id_actividad AS id, id_modulo AS modulo, titulo, descripcion AS instrucciones, tipo, video_url AS video, imagen_url AS imagen FROM actividades ORDER BY id_modulo, orden, id_actividad"),
    consultar("SELECT id_item AS id, id_actividad AS actividad, termino, respuesta FROM actividad_items ORDER BY id_actividad, orden, id_item")
  ]);

  return {
    umbral: await umbral(),
    modulos: mods.map((m) => ({
      id: m.id, orden: m.orden, titulo: m.nombre, nivel: m.nivel, nivelEtiqueta: NIVELES[m.nivel] || m.nivel, clase: m.nivel,
      objetivo: m.objetivo, numPreguntas: m.numPreguntas, cantidadPreguntas: m.cantidadPreguntas,
      publicado: !!m.activo, tieneDesafio: m.desafios > 0,
      lecciones: lecs.filter((l) => l.modulo === m.id).map((l) => ({
        id: l.id, titulo: l.titulo, texto: String(l.contenido || "").split(/\n\n/).filter(Boolean), claves: json(l.ideas_clave), videos: json(l.videos), imagenes: json(l.imagenes)
      })),
      actividades: acts.filter((a) => a.modulo === m.id).map((a) => {
        const its = items.filter((i) => i.actividad === a.id);
        const base = { id: a.id, titulo: a.titulo, tipo: a.tipo, instrucciones: a.instrucciones, video: a.video || null, imagen: a.imagen || null };
        if (a.tipo === "relacionar")
          return { ...base, items: its.map((i) => ({ id: i.id, texto: i.termino })), opciones: barajar([...new Set(its.map((i) => i.respuesta))]) };
        // ordenar: se envían desordenados para no revelar el orden correcto
        return { ...base, items: barajar(its.map((i) => ({ id: i.id, texto: i.termino }))), total: its.length };
      })
    }))
  };
}

module.exports = { obtener, umbral };
