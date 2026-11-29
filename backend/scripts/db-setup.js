/* =====================================================================
   db-setup.js — Crea la base de datos y la llena la primera vez.

     npm run db:setup    Crea la base y las tablas si no existen. Si la base está vacía carga
                         el curso y crea la PRIMERA cuenta de administrador con los datos
                         ADMIN_NOMBRE / ADMIN_CORREO / ADMIN_CLAVE del archivo .env.
                         Es seguro repetirlo: si ya hay datos no toca nada.
     npm run db:reset    BORRA la base completa (usuarios y progreso incluidos) y la vuelve a crear.

   La base arranca SIN cuentas ni progreso inventados: los docentes y estudiantes los crea
   el administrador desde la plataforma. Las pruebas automáticas (npm test) usan sus propias
   bases y piden datos de ejemplo con la opción { demo: true }; esos datos nunca llegan a la tuya.

   Los datos salen de:
     - database/schema.sql          estructura de tablas
     - database/datos/curso.json    módulos, lecciones, actividades y preguntas
     - ../simulador/desafios/*.js   desafíos (la MISMA fuente que usa el simulador)
   ===================================================================== */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { db, adminInicial } = require("../src/config/env");

const RAIZ = path.join(__dirname, "..");
const CLAVE_COSTO = 10;

/* ---------- Usuarios de ejemplo: SOLO para las pruebas automáticas (demo: true) ---------- */
const USUARIOS_DEMO = [
  ["Laura Gómez", "estudiante@demo.com", "1234", "estudiante", true],
  ["Carlos Pérez", "carlos@demo.com", "1234", "estudiante", true],
  ["Ana Ruiz", "ana@demo.com", "1234", "estudiante", false],
  ["Prof. Martínez", "admin@demo.com", "admin123", "admin", true],
  ["Docente Rojas", "docente@demo.com", "docente123", "docente", true]
];

/* Segundos mínimos que necesita físicamente cada condición del simulador (medidos desde el paso anterior):
   la batería tarda 10 s en agotarse con el motor encendido y la prueba de estabilidad exige 8 s seguidos.
   (Viven en src/config/tiempos-desafio.js: el servidor también los actualiza en bases ya creadas.) */
const { SEGUNDOS_MINIMOS, sincronizarTiempos } = require("../src/config/tiempos-desafio");

/* ---------- Carga las definiciones de desafíos del simulador ---------- */
function cargarDesafios() {
  const dir = path.join(RAIZ, "..", "simulador", "desafios");
  const ctx = { console };
  ctx.window = ctx;                 // en el simulador "window" es el objeto global
  vm.createContext(ctx);
  const correr = (f) => vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f });
  correr("registro.js");
  fs.readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "registro.js").sort().forEach(correr);
  return vm.runInContext("DESAFIOS.todos()", ctx);
}

const mapaPaso = (p, orden) => ({
  codigo: p.id, orden, titulo: "Paso " + orden, instruccion: p.texto,
  pieza: [].concat(p.piezas || p.pieza || []).join(",") || null,
  tipo: p.tipo, condicion: p.cond || null,
  segundos: SEGUNDOS_MINIMOS[p.cond] || 0,
  pistas: JSON.stringify(p.pistas || []), ok: p.ok || null
});

/** Revisa los datos del primer administrador (.env) antes de tocar la base. */
function validarAdminInicial() {
  const { nombre, correo, clave } = adminInicial;
  const faltan = [];
  if (!nombre) faltan.push("ADMIN_NOMBRE");
  if (!/^\S+@\S+\.\S+$/.test(correo)) faltan.push("ADMIN_CORREO (un correo válido)");
  if (clave.length < 8) faltan.push("ADMIN_CLAVE (mínimo 8 caracteres)");
  if (faltan.length) throw new Error("Para crear la primera cuenta de administrador define en el archivo .env: " + faltan.join(", ") + ".");
  return [[nombre, correo, clave, "admin", true]];
}

async function sembrar(conn, demo) {
  const USUARIOS = demo ? USUARIOS_DEMO : validarAdminInicial();
  const q = async (sql, params = []) => (await conn.query(sql, params))[0];
  const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, "database", "datos", "curso.json"), "utf8"));

  // Roles y usuarios
  for (const r of ["estudiante", "docente", "admin"]) await q("INSERT INTO roles (nombre) VALUES (?)", [r]);
  const roles = Object.fromEntries((await q("SELECT id_rol, nombre FROM roles")).map((r) => [r.nombre, r.id_rol]));
  const ids = {};
  for (const [nombre, correo, clave, rol, activo] of USUARIOS) {
    const r = await q("INSERT INTO usuarios (nombre, correo, clave, activo, id_rol) VALUES (?,?,?,?,?)",
      [nombre, correo, bcrypt.hashSync(clave, CLAVE_COSTO), activo, roles[rol]]);
    ids[correo] = r.insertId;
  }

  // Contenido del curso
  const mod = {}, lec = {}, act = {}, ev = {};
  for (const m of curso.modulos) {
    mod[m.id] = (await q("INSERT INTO modulos (nombre, descripcion, nivel, orden) VALUES (?,?,?,?)", [m.nombre, m.descripcion, m.nivel, m.orden])).insertId;
    lec[m.id] = []; act[m.id] = [];
    for (const l of m.lecciones)
      lec[m.id].push((await q("INSERT INTO lecciones (id_modulo, titulo, contenido, ideas_clave, videos, orden) VALUES (?,?,?,?,?,?)",
        [mod[m.id], l.titulo, l.texto.join("\n\n"), JSON.stringify(l.claves), JSON.stringify(l.videos || []), l.orden])).insertId);
    for (const a of m.actividades) {
      const id = (await q("INSERT INTO actividades (id_modulo, titulo, descripcion, tipo, orden) VALUES (?,?,?,?,?)", [mod[m.id], a.titulo, a.instrucciones, a.tipo, a.orden])).insertId;
      act[m.id].push(id);
      let n = 0;
      for (const it of a.items) await q("INSERT INTO actividad_items (id_actividad, orden, termino, respuesta) VALUES (?,?,?,?)", [id, ++n, it.termino, it.respuesta]);
    }
    ev[m.id] = (await q("INSERT INTO evaluaciones (id_modulo, titulo, descripcion, cantidad_preguntas, porcentaje_aprobacion) VALUES (?,?,?,?,?)",
      [mod[m.id], "Evaluación del Módulo " + m.id + ": " + m.nombre, "Diez preguntas sobre los contenidos del módulo.", 10, 70])).insertId;
    for (const p of m.preguntas) {
      const pid = (await q("INSERT INTO preguntas (id_evaluacion, enunciado, explicacion, orden, tipo, video_url) VALUES (?,?,?,?,?,?)", [ev[m.id], p.enunciado, p.explicacion, p.orden, p.tipo, p.video || null])).insertId;
      for (const o of p.opciones) await q("INSERT INTO opciones_respuesta (id_pregunta, texto_opcion, es_correcta) VALUES (?,?,?)", [pid, o.texto, o.correcta]);
    }
  }

  // Desafíos (misma definición que usa el simulador)
  const des = {}, pasos = {};
  for (const d of cargarDesafios()) {
    const ps = d.pasos.map((p, i) => mapaPaso(p, i + 1));
    const minimo = Math.max(6 * ps.length, ps.reduce((s, p) => s + p.segundos, 0) + 5);
    des[d.modulo] = (await q(
      "INSERT INTO desafios (id_modulo, titulo, descripcion, instrucciones, codigo, nivel, piezas_iniciales, duracion_minima_segundos) VALUES (?,?,?,?,?,?,?,?)",
      [mod[d.modulo], d.titulo, d.situacion, d.objetivo, d.id, d.nivel, JSON.stringify(d.inicial.faltantes), minimo])).insertId;
    pasos[d.modulo] = {};
    for (const p of ps) {
      pasos[d.modulo][p.codigo] = (await q(
        "INSERT INTO pasos_desafio (id_desafio, titulo, instruccion, orden, pieza_objetivo, accion_esperada, pista, retroalimentacion, codigo, condicion, segundos_minimos) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [des[d.modulo], p.titulo, p.instruccion, p.orden, p.pieza, p.tipo, p.pistas, p.ok, p.codigo, p.condicion, p.segundos])).insertId;
    }
  }

  if (!demo) return;   // una instalación real empieza sin progreso ni historial

  // Datos de ejemplo para las pruebas: Carlos terminó el Módulo 1 y empezó el 2; Laura empieza de cero.
  const carlos = ids["carlos@demo.com"], hace = (d) => [d];
  const DESDE = "DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)";
  for (const id of lec[1]) await q(`INSERT INTO progreso_leccion (id_usuario, id_leccion, completado, fecha_completado) VALUES (?,?,1,${DESDE})`, [carlos, id, 5]);
  for (const id of act[1]) await q(`INSERT INTO progreso_actividad (id_usuario, id_actividad, completado, fecha_completado) VALUES (?,?,1,${DESDE})`, [carlos, id, 5]);
  for (const id of lec[2].slice(0, 3)) await q(`INSERT INTO progreso_leccion (id_usuario, id_leccion, completado, fecha_completado) VALUES (?,?,1,${DESDE})`, [carlos, id, 1]);
  for (const [pct, correctas, ok, dias] of [[60, 6, 0, 4], [80, 8, 1, 3]])
    await q(`INSERT INTO intentos_evaluacion (id_usuario, id_evaluacion, fecha_inicio, fecha_fin, puntaje, porcentaje, aprobado, duracion_segundos, total_preguntas, porcentaje_requerido)
             VALUES (?,?,${DESDE},${DESDE},?,?,?,?,10,70)`, [carlos, ev[1], dias, dias, correctas, pct, ok, 340]);
  const ic = (await q(`INSERT INTO intentos_desafio (id_usuario, id_desafio, fecha_inicio, fecha_fin, completado, duracion_segundos, errores, pistas_utilizadas)
                       VALUES (?,?,${DESDE},${DESDE},1,410,1,1)`, [carlos, des[1], 2, 2])).insertId;
  const log = [[4, "intento-arranque", null], [5, "paso:p1", "p1"], [9, "pista", null], [12, "seleccion:ok", "Motor_Bujia"], [12, "paso:p2", "p2"],
    [15, "error:retirar", "Freno_Delantero_Pastillas"], [20, "instalar", "Motor_Bujia"], [20, "paso:p3", "p3"], [30, "paso:p4", "p4"]];
  let orden = 0;
  for (const [t, tipo, extra] of log) {
    const paso = tipo.startsWith("paso:") ? pasos[1][extra] : null;
    await q("INSERT INTO acciones_desafio (id_intento_desafio, id_paso, tipo_accion, pieza, correcta, orden, segundo) VALUES (?,?,?,?,?,?,?)",
      [ic, paso, tipo, paso ? null : extra, !tipo.startsWith("error:"), ++orden, t]);
  }
  await q(`INSERT INTO progreso_modulo (id_usuario, id_modulo, estado, fecha_inicio, fecha_completado) VALUES (?,?, 'Completado', ${DESDE}, ${DESDE})`, [carlos, mod[1], 6, 2]);
  await q(`INSERT INTO progreso_modulo (id_usuario, id_modulo, estado, fecha_inicio) VALUES (?,?, 'En progreso', ${DESDE})`, [carlos, mod[2], 1]);

  // Historial del simulador (práctica libre)
  const sesiones = [["estudiante@demo.com", 6, 1260], ["estudiante@demo.com", 3, 840], ["estudiante@demo.com", 1, 1500], ["carlos@demo.com", 4, 600], ["carlos@demo.com", 2, 960], ["ana@demo.com", 9, 300]];
  for (const [correo, dias, seg] of sesiones)
    await q(`INSERT INTO sesiones_simulador (id_usuario, modo, fecha_inicio, fecha_fin, duracion_segundos) VALUES (?, 'practica', ${DESDE}, DATE_ADD(${DESDE}, INTERVAL ? SECOND), ?)`, [ids[correo], dias, dias, seg, seg]);
}

async function configurar({ reset = false, silencioso = false, demo = false } = {}) {
  if (!demo) validarAdminInicial();   // falla aquí, antes de borrar o crear nada
  const log = (...a) => { if (!silencioso) console.log(...a); };
  if (!/^[A-Za-z0-9_]+$/.test(db.database)) throw new Error("DB_NOMBRE solo puede tener letras, números y guion bajo.");
  const conn = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password, ssl: db.ssl, multipleStatements: true, charset: "utf8mb4", timezone: "Z" });
  try {
    await conn.query("SET time_zone = '+00:00'");
    if (reset) { await conn.query(`DROP DATABASE IF EXISTS \`${db.database}\``); log(`• Base "${db.database}" eliminada.`); }
    const sql = fs.readFileSync(path.join(RAIZ, "database", "schema.sql"), "utf8").replace(/`simulador_motos`/g, "`" + db.database + "`");
    await conn.query(sql);
    // Actualización de bases creadas con una versión anterior: agrega las columnas que falten, SIN borrar datos.
    const COLUMNAS_NUEVAS = [
      ["usuarios", "pregunta_seguridad", "VARCHAR(40) NULL", "recuperación de contraseña"],
      ["usuarios", "respuesta_hash", "VARCHAR(255) NULL", "recuperación de contraseña"],
      ["lecciones", "videos", "TEXT NULL", "videos en las lecciones"],
      ["preguntas", "video_url", "VARCHAR(500) NULL", "video opcional en las preguntas"],
      ["actividades", "video_url", "VARCHAR(500) NULL", "video opcional en las actividades"],
      ["lecciones", "imagenes", "TEXT NULL", "imágenes en las lecciones"],
      ["preguntas", "imagen_url", "VARCHAR(500) NULL", "imagen opcional en las preguntas"],
      ["actividades", "imagen_url", "VARCHAR(500) NULL", "imagen opcional en las actividades"],
      ["usuarios", "estado_cuenta", "VARCHAR(20) NULL", "solicitudes de cuenta docente"],
      ["usuarios", "solicitud_nota", "VARCHAR(300) NULL", "solicitudes de cuenta docente"],
      ["tutor_consultas", "respuesta", "TEXT NULL", "historial del tutor"]
    ];
    const agregadas = new Set();
    for (const [tabla, columna, tipo, motivo] of COLUMNAS_NUEVAS) {
      const [[{ n }]] = await conn.query(
        "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?", [db.database, tabla, columna]);
      if (n) continue;
      await conn.query(`ALTER TABLE \`${db.database}\`.\`${tabla}\` ADD COLUMN \`${columna}\` ${tipo}`);
      agregadas.add(motivo);
    }
    for (const motivo of agregadas) log(`• Base actualizada: se agregó ${motivo}.`);
    log(`• Tablas listas en "${db.database}".`);
    const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM roles");
    if (n === 0) {
      await sembrar(conn, demo);
      log(demo ? "• Curso, desafíos y datos de ejemplo cargados." : `• Curso y desafíos cargados. Administrador creado: ${adminInicial.correo}`);
      if (!demo) log("  Entra con ese correo y la clave ADMIN_CLAVE de tu .env; después crea docentes y estudiantes desde la plataforma.");
    }
    else {
      if (await sincronizarTiempos((sql, p) => conn.query(sql.replace(/`(pasos_desafio|desafios)`/g, "`" + db.database + "`.`$1`"), p))) log("• Tiempos mínimos de los desafíos actualizados.");
      log("• La base ya tenía datos: no se tocó el contenido. (Usa  npm run db:reset  para empezar de cero.)");
    }
  } finally {
    await conn.end();
  }
}

module.exports = { configurar };

if (require.main === module) {
  configurar({ reset: process.argv.includes("--reset") })
    .then(() => { console.log("Listo."); })
    .catch((e) => { console.error("\nNo se pudo preparar la base de datos:\n ", e.code ? `${e.code}: ${e.message}` : e.message, "\n\nRevisa que MySQL esté encendido y que DB_USUARIO / DB_CLAVE del archivo .env sean correctos."); process.exit(1); });
}
