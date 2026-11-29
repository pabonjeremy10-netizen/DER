/* =====================================================================
   diagnostico.js — Casos de cliente: evaluación práctica sin pasos guiados.

   Flujo (igual de seguro que los desafíos):
     1. iniciar():  el SERVIDOR elige la falla al azar, abre un intento y mide el tiempo.
                    El navegador recibe la falla para que el simulador la aplique.
     2. el estudiante trabaja en el simulador y entrega la moto.
     3. registrarResultado(): el servidor revisa el registro de acciones y
        CALIFICA con la rúbrica de simulador/casos/casos.js (la misma que ve el
        estudiante). La nota que diga el navegador se ignora.
   Igual que los desafíos, el simulador corre en el navegador del estudiante:
   esto dificulta mucho la trampa, pero no la hace imposible (ver README).
   ===================================================================== */
const crypto = require("crypto");
const path = require("path");
const { consultar, uno } = require("../db/pool");
const { error } = require("../utils/http");

const CASOS = require(path.join(__dirname, "..", "..", "..", "simulador", "casos", "casos.js"));
const MINIMO_SEG = 20;           // nadie diagnostica y repara una moto en menos de esto

function listar() {
  return CASOS.lista().map((c) => ({ id: c.id, titulo: c.titulo, nivel: c.nivel, icono: c.icono, cliente: c.cliente, resumen: c.resumen, fallas: c.fallas.length }));
}

async function iniciar(idUsuario, idCaso) {
  const caso = CASOS.obtener(idCaso);
  if (!caso) throw error(404, "No existe ese caso de cliente.");
  const falla = caso.fallas[crypto.randomInt(caso.fallas.length)];
  const token = crypto.randomUUID();
  await consultar("INSERT INTO intentos_diagnostico (id_usuario, caso, falla, token, fecha_inicio) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())",
    [idUsuario, caso.id, falla.id, token]);
  return { sesion: token, falla: falla.id };
}

/** Devuelve null si el registro es coherente, o el motivo por el que se rechaza. (Función pura.) */
function verificarRegistro(acciones, transcurrido) {
  if (!Array.isArray(acciones) || acciones.length === 0 || acciones.length > 2000) return "falta el registro de acciones o es demasiado largo";
  let previo = 0;
  for (const a of acciones) {
    if (!a || typeof a.tipo !== "string" || a.tipo.length > 60 || !Number.isFinite(Number(a.t)) || Number(a.t) < 0 ||
        (a.pieza != null && (typeof a.pieza !== "string" || a.pieza.length > 100)) || (a.extra != null && (typeof a.extra !== "string" || a.extra.length > 100)))
      return "el registro de acciones tiene un formato inválido";
    if (Number(a.t) < previo) return "los tiempos del registro no son consecutivos";
    previo = Number(a.t);
  }
  if (acciones[acciones.length - 1].tipo !== "entrega") return "la moto no se entregó al cliente";
  if (previo > transcurrido + 5) return "el tiempo registrado es mayor que el tiempo real transcurrido";
  if (transcurrido < MINIMO_SEG) return "el caso se resolvió más rápido de lo posible";
  return null;
}

async function registrarResultado(idUsuario, token, acciones) {
  const it = await uno(
    `SELECT id_intento_diagnostico AS id, caso, falla, completado, TIMESTAMPDIFF(SECOND, fecha_inicio, UTC_TIMESTAMP()) AS transcurrido
       FROM intentos_diagnostico WHERE token = ? AND id_usuario = ?`, [token, idUsuario]);
  if (!it) throw error(404, "No existe esa sesión del caso.");
  if (it.completado) throw error(409, "El resultado de este caso ya fue registrado.");
  const motivo = verificarRegistro(acciones, it.transcurrido);
  if (motivo) throw error(422, "No se pudo validar el caso: " + motivo + ".");

  const limpio = acciones.map((a) => ({ t: Math.round(Number(a.t)), tipo: a.tipo, pieza: a.pieza || null, extra: a.extra || null }));
  const r = CASOS.calificar(it.caso, it.falla, limpio);
  const detalle = { criterios: r.criterios.map((c) => ({ id: c.id, puntos: c.puntos, max: c.max, detalle: c.detalle })), penalizaciones: r.penalizaciones,
    repuestos: r.repuestos, innecesarias: r.innecesarias, costo: r.costo, reparada: r.reparada, inspecciones: r.inspecciones };
  await consultar(
    `UPDATE intentos_diagnostico SET completado = 1, fecha_fin = UTC_TIMESTAMP(), duracion_segundos = ?, puntos = ?, nota = ?, aprobado = ?, detalle = ?, acciones = ?
      WHERE id_intento_diagnostico = ?`,
    [it.transcurrido, r.puntos, r.nota, r.aprobado, JSON.stringify(detalle), JSON.stringify(limpio), it.id]);
  return { ok: true, caso: it.caso, falla: it.falla, nota: r.nota, puntos: r.puntos, aprobado: r.aprobado, criterios: r.criterios, duracionSeg: it.transcurrido };
}

/** Intentos terminados de un estudiante (los más recientes al final). */
async function intentosDe(idUsuario) {
  const filas = await consultar(
    `SELECT id_intento_diagnostico AS id, caso, falla, fecha_fin AS fecha, duracion_segundos AS duracionSeg, puntos, nota, aprobado, detalle
       FROM intentos_diagnostico WHERE id_usuario = ? AND completado = 1 ORDER BY fecha_fin, id_intento_diagnostico`, [idUsuario]);
  return filas.map((f) => {
    const caso = CASOS.obtener(f.caso), fa = CASOS.falla(f.caso, f.falla);
    let det = null; try { det = JSON.parse(f.detalle || "null"); } catch (e) { det = null; }
    return { id: f.id, caso: f.caso, titulo: caso ? caso.titulo : f.caso, falla: fa ? fa.nombre : f.falla, fecha: f.fecha, duracionSeg: f.duracionSeg,
      puntos: f.puntos, nota: Number(f.nota), aprobado: !!f.aprobado, detalle: det };
  });
}

module.exports = { listar, iniciar, registrarResultado, verificarRegistro, intentosDe, CASOS };
