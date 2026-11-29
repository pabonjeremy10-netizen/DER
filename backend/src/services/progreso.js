/* =====================================================================
   progreso.js — Estado del estudiante y reglas de desbloqueo (FUENTE ÚNICA).
   Nada de esto se guarda como bandera: se calcula desde las tablas:
     evaluación aprobada  = existe un intento_evaluacion con aprobado = 1
     desafío superado     = existe un intento_desafio con completado = 1
                            (un módulo SIN desafío en el simulador no lo exige)
     módulo completado    = ambas cosas
     módulo desbloqueado  = es el primero, o el anterior está completado
   ===================================================================== */
const { consultar, uno } = require("../db/pool");
const { error } = require("../utils/http");

/** Devuelve { modulos: [estado por módulo], intentos: [...], desafios: [...] } de un estudiante. */
async function estadoUsuario(idUsuario) {
  const [mods, lecs, acts, intentos, desafios, cerrados, conDesafio] = await Promise.all([
    consultar("SELECT id_modulo AS id, orden FROM modulos WHERE activo = 1 ORDER BY orden, id_modulo"),
    consultar(`SELECT l.id_leccion AS id, l.id_modulo AS modulo, COALESCE(pl.completado, 0) AS hecha
                 FROM lecciones l LEFT JOIN progreso_leccion pl ON pl.id_leccion = l.id_leccion AND pl.id_usuario = ?`, [idUsuario]),
    consultar(`SELECT a.id_actividad AS id, a.id_modulo AS modulo, COALESCE(pa.completado, 0) AS hecha
                 FROM actividades a LEFT JOIN progreso_actividad pa ON pa.id_actividad = a.id_actividad AND pa.id_usuario = ?`, [idUsuario]),
    consultar(`SELECT ie.id_intento AS id, e.id_modulo AS modulo, ie.fecha_fin AS fecha, ie.puntaje AS correctas,
                      ie.total_preguntas AS total, ie.porcentaje, ie.porcentaje_requerido AS umbral, ie.aprobado, ie.duracion_segundos AS duracionSeg
                 FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id_evaluacion = ie.id_evaluacion
                WHERE ie.id_usuario = ? AND ie.fecha_fin IS NOT NULL ORDER BY ie.fecha_fin, ie.id_intento`, [idUsuario]),
    consultar(`SELECT i.id_intento_desafio AS id, d.id_modulo AS modulo, d.codigo AS desafio, i.fecha_fin AS fecha, i.errores,
                      i.pistas_utilizadas AS pistas, i.duracion_segundos AS duracionSeg,
                      (SELECT COUNT(*) FROM acciones_desafio a WHERE a.id_intento_desafio = i.id_intento_desafio) AS acciones
                 FROM intentos_desafio i JOIN desafios d ON d.id_desafio = i.id_desafio
                WHERE i.id_usuario = ? AND i.completado = 1 ORDER BY i.fecha_fin, i.id_intento_desafio`, [idUsuario]),
    consultar("SELECT id_modulo, fecha_completado FROM progreso_modulo WHERE id_usuario = ? AND estado = 'Completado'", [idUsuario]),
    consultar("SELECT DISTINCT id_modulo AS id FROM desafios WHERE activo = 1")
  ]);

  intentos.forEach((i) => { i.aprobado = !!i.aprobado; });
  desafios.forEach((d) => { d.ok = true; });

  const modulos = [];
  let anteriorCompleto = true;
  for (const m of mods) {
    const L = lecs.filter((x) => x.modulo === m.id), A = acts.filter((x) => x.modulo === m.id);
    const lecHechas = L.filter((x) => x.hecha), actHechas = A.filter((x) => x.hecha);
    const intM = intentos.filter((x) => x.modulo === m.id);
    const evalAprobada = intM.some((x) => x.aprobado);
    const tieneDesafio = conDesafio.some((d) => d.id === m.id);
    const desafioAprobado = !tieneDesafio || desafios.some((x) => x.modulo === m.id);
    const estudioCompleto = lecHechas.length === L.length && actHechas.length === A.length;
    const bloqueado = !anteriorCompleto;

    let codigo;
    if (bloqueado) codigo = "bloqueado";
    else if (evalAprobada && desafioAprobado) codigo = "completado";
    else if (evalAprobada) codigo = "desafio";
    else if (estudioCompleto) codigo = "evaluacion";
    else if (lecHechas.length + actHechas.length > 0 || intM.length) codigo = "progreso";
    else codigo = "disponible";

    const total = L.length + A.length + 1 + (tieneDesafio ? 1 : 0);
    const cerrado = cerrados.find((c) => c.id_modulo === m.id);
    modulos.push({
      modulo: m.id, orden: m.orden, codigo, bloqueado, estudioCompleto, evalAprobada, desafioAprobado,
      tieneDesafio,
      pct: Math.round(((lecHechas.length + actHechas.length + (evalAprobada ? 1 : 0) + (tieneDesafio && desafioAprobado ? 1 : 0)) / total) * 100),
      lecciones: { total: L.length, hechas: lecHechas.length, ids: lecHechas.map((x) => x.id) },
      actividades: { total: A.length, hechas: actHechas.length, ids: actHechas.map((x) => x.id) },
      mejor: intM.length ? Math.max(...intM.map((x) => x.porcentaje)) : null,
      intentos: intM.length,
      completadoEn: cerrado ? cerrado.fecha_completado : null
    });
    anteriorCompleto = evalAprobada && desafioAprobado;
  }
  return { modulos, intentos, desafios };
}

async function estadoModulo(idUsuario, idModulo) {
  const est = (await estadoUsuario(idUsuario)).modulos.find((m) => m.modulo === Number(idModulo));
  if (!est) throw error(404, "No existe ese módulo.");
  return est;
}

/** Lanza 403 si el estudiante todavía no puede entrar al módulo. */
async function exigirDisponible(idUsuario, idModulo) {
  const est = await estadoModulo(idUsuario, idModulo);
  if (est.bloqueado) throw error(403, "Este módulo está bloqueado. Completa primero el módulo anterior.");
  return est;
}

const iniciarModulo = (idUsuario, idModulo) =>
  consultar("INSERT IGNORE INTO progreso_modulo (id_usuario, id_modulo) VALUES (?, ?)", [idUsuario, idModulo]);

/** Si ya están aprobadas la evaluación y el desafío, marca el módulo como Completado. */
async function actualizarCierre(idUsuario, idModulo) {
  const est = await estadoModulo(idUsuario, idModulo);
  await iniciarModulo(idUsuario, idModulo);
  if (est.evalAprobada && est.desafioAprobado) {
    await consultar(
      `UPDATE progreso_modulo SET estado = 'Completado', fecha_completado = COALESCE(fecha_completado, UTC_TIMESTAMP())
        WHERE id_usuario = ? AND id_modulo = ?`, [idUsuario, idModulo]);
  }
  const sig = (await consultar("SELECT id_modulo FROM modulos WHERE activo = 1 AND orden > (SELECT orden FROM modulos WHERE id_modulo = ?) ORDER BY orden LIMIT 1", [idModulo]))[0];
  return { completado: est.evalAprobada && est.desafioAprobado, siguiente: est.evalAprobada && est.desafioAprobado && sig ? sig.id_modulo : null };
}

async function completarLeccion(idUsuario, idLeccion) {
  const l = await uno("SELECT id_leccion, id_modulo FROM lecciones WHERE id_leccion = ?", [idLeccion]);
  if (!l) throw error(404, "No existe esa lección.");
  await exigirDisponible(idUsuario, l.id_modulo);
  await iniciarModulo(idUsuario, l.id_modulo);
  await consultar(
    `INSERT INTO progreso_leccion (id_usuario, id_leccion, completado, fecha_completado) VALUES (?, ?, 1, UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE completado = 1, fecha_completado = COALESCE(fecha_completado, UTC_TIMESTAMP())`, [idUsuario, idLeccion]);
  return estadoModulo(idUsuario, l.id_modulo);
}

/** Para el panel del docente: todos los estudiantes con su progreso. */
async function resumenEstudiantes() {
  const alumnos = await consultar(
    `SELECT u.id_usuario AS id, u.nombre, u.correo, u.activo FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol
      WHERE r.nombre = 'estudiante' ORDER BY u.nombre`);
  const out = [];
  for (const a of alumnos) out.push({ ...a, activo: !!a.activo, ...(await estadoUsuario(a.id)) });
  return out;
}

module.exports = { estadoUsuario, estadoModulo, exigirDisponible, iniciarModulo, actualizarCierre, completarLeccion, resumenEstudiantes };
