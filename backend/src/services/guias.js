/* =====================================================================
   guias.js — Guías de mecánica y taller (sección «Guías» del estudiante).
   El docente puede editarlas: texto completo, enlaces a más información,
   un video y una imagen de apoyo.
   ===================================================================== */
const { consultar, uno } = require("../db/pool");
const { validar, error } = require("../utils/http");

// Las 9 guías básicas con las que empieza la plataforma.
const SEMILLA = [
  ["Motor", "Convierte la combustión en movimiento: pistón, biela y cigüeñal."],
  ["Aire, combustible y escape", "Mezcla el aire con combustible y expulsa los gases quemados."],
  ["Transmisión", "Embrague, caja de cambios y cadena llevan la fuerza a la rueda trasera."],
  ["Frenos", "Disco, pinza y pastillas detienen la moto por fricción."],
  ["Suspensión", "Horquilla y amortiguador trasero absorben las irregularidades."],
  ["Sistema eléctrico", "Batería, bobina y bujía generan la chispa y alimentan las luces."],
  ["Refrigeración", "Mantiene el motor a su temperatura de trabajo."],
  ["Ruedas", "Neumático, rin y radios transmiten la tracción y soportan la carga."],
  ["Chasis y dirección", "Estructura que une todos los sistemas y permite girar."]
];
const MAX_ENLACES = 6;

/** La primera vez se cargan las guías básicas. Si después el docente las borra todas, no vuelven a aparecer. */
async function sembrar() {
  const hecho = await uno("SELECT valor FROM ajustes_generales WHERE clave = 'guias_sembradas'");
  if (hecho) return;
  const n = (await uno("SELECT COUNT(*) AS n FROM guias")).n;
  if (!n) for (let i = 0; i < SEMILLA.length; i++) await consultar("INSERT INTO guias (titulo, resumen, orden) VALUES (?, ?, ?)", [SEMILLA[i][0], SEMILLA[i][1], i + 1]);
  await consultar("INSERT INTO ajustes_generales (clave, valor) VALUES ('guias_sembradas', '1') ON DUPLICATE KEY UPDATE valor = '1'");
}

function leerEnlaces(t) { try { const a = JSON.parse(t || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
const aCliente = (f) => ({
  id: f.id_guia, titulo: f.titulo, resumen: f.resumen, contenido: f.contenido || "", enlaces: leerEnlaces(f.enlaces),
  video: f.video_url || "", imagen: f.imagen_url || "", orden: f.orden, actualizado: f.actualizado_en, autor: f.autor || null
});

async function listar() {
  await sembrar();
  const filas = await consultar(
    `SELECT g.*, u.nombre AS autor FROM guias g LEFT JOIN usuarios u ON u.id_usuario = g.actualizado_por ORDER BY g.orden, g.id_guia`);
  return filas.map(aCliente);
}

function validarGuia(b) {
  b = b || {};
  const titulo = validar.texto(b.titulo, "el título", { min: 2, max: 120 });
  const resumen = validar.texto(b.resumen, "el resumen", { min: 2, max: 300 });
  const contenido = typeof b.contenido === "string" && b.contenido.trim() ? validar.texto(b.contenido, "el contenido", { max: 8000 }) : null;
  const lista = Array.isArray(b.enlaces) ? b.enlaces.filter((e) => e && String(e.url || "").trim()) : [];
  if (lista.length > MAX_ENLACES) throw error(400, `Máximo ${MAX_ENLACES} enlaces por guía.`);
  const enlaces = lista.map((e) => {
    const url = String(e.url).trim();
    if (url.length > 500 || !/^https?:\/\/[^\s<>"']+$/i.test(url)) throw error(400, `El enlace «${url.slice(0, 60)}» no es válido: debe empezar por https://`);
    const t = String(e.titulo || "").trim();
    if (t.length > 120) throw error(400, "El nombre de un enlace es demasiado largo (máximo 120 caracteres).");
    return { titulo: t, url };
  });
  return { titulo, resumen, contenido, enlaces: enlaces.length ? JSON.stringify(enlaces) : null, video: validar.video(b.video), imagen: validar.imagen(b.imagen) };
}

async function obtener(id) {
  const f = await uno("SELECT g.*, u.nombre AS autor FROM guias g LEFT JOIN usuarios u ON u.id_usuario = g.actualizado_por WHERE g.id_guia = ?", [id]);
  if (!f) throw error(404, "Esa guía no existe.");
  return aCliente(f);
}

async function crear(b, idUsuario) {
  const g = validarGuia(b);
  const orden = ((await uno("SELECT MAX(orden) AS m FROM guias")).m || 0) + 1;
  const r = await consultar(
    "INSERT INTO guias (titulo, resumen, contenido, enlaces, video_url, imagen_url, orden, actualizado_por) VALUES (?,?,?,?,?,?,?,?)",
    [g.titulo, g.resumen, g.contenido, g.enlaces, g.video, g.imagen, orden, idUsuario]);
  return obtener(r.insertId);
}

async function actualizar(id, b, idUsuario) {
  await obtener(id);
  const g = validarGuia(b);
  await consultar("UPDATE guias SET titulo = ?, resumen = ?, contenido = ?, enlaces = ?, video_url = ?, imagen_url = ?, actualizado_por = ? WHERE id_guia = ?",
    [g.titulo, g.resumen, g.contenido, g.enlaces, g.video, g.imagen, idUsuario, id]);
  return obtener(id);
}

async function eliminar(id) {
  await obtener(id);
  await consultar("DELETE FROM guias WHERE id_guia = ?", [id]);
  return { ok: true };
}

async function ordenar(ids) {
  if (!Array.isArray(ids) || !ids.length) throw error(400, "Falta el orden de las guías.");
  const actuales = (await consultar("SELECT id_guia AS id FROM guias")).map((f) => f.id).sort((a, b) => a - b);
  const nuevos = ids.map(Number);
  if ([...nuevos].sort((a, b) => a - b).join(",") !== actuales.join(",")) throw error(400, "El orden no coincide con las guías actuales. Recarga la página.");
  for (let i = 0; i < nuevos.length; i++) await consultar("UPDATE guias SET orden = ? WHERE id_guia = ?", [i + 1, nuevos[i]]);
  return listar();
}

module.exports = { listar, crear, actualizar, eliminar, ordenar, validarGuia, SEMILLA };
