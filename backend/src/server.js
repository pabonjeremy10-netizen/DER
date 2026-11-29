/* =====================================================================
   server.js — Punto de entrada:  npm start   (o  npm run dev  para recargar solo)
   ===================================================================== */
const { puerto, db } = require("./config/env");
const { pool } = require("./db/pool");
const { crearApp } = require("./app");
const { sincronizarTiempos } = require("./config/tiempos-desafio");
const fs = require("fs");
const path = require("path");

/* Si la base se creó con una versión anterior, agrega las columnas nuevas (no borra nada).
   Es lo mismo que hace  npm run db:setup , pero así no se olvida. */
async function asegurarColumnas() {
  const NUEVAS = [
    ["lecciones", "imagenes", "TEXT NULL"],
    ["preguntas", "imagen_url", "VARCHAR(500) NULL"],
    ["actividades", "imagen_url", "VARCHAR(500) NULL"],
    ["usuarios", "estado_cuenta", "VARCHAR(20) NULL"],
    ["usuarios", "solicitud_nota", "VARCHAR(300) NULL"],
    ["tutor_consultas", "respuesta", "TEXT NULL"]
  ];
  for (const [tabla, columna, tipo] of NUEVAS) {
    try {
      const [[{ n }]] = await pool.query(
        "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?", [db.database, tabla, columna]);
      if (n) continue;
      await pool.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${tipo}`);
      console.log(`• Base actualizada: columna ${tabla}.${columna} agregada.`);
    } catch (e) {
      console.warn(`No se pudo revisar la columna ${tabla}.${columna}: ejecuta  npm run db:setup  una vez. (${e.message})`);
    }
  }
}

/* Bases creadas con una versión anterior: tablas del tutor con IA y de las guías */
async function asegurarTablas() {
  try {
    const sql = fs.readFileSync(path.join(__dirname, "config", "tablas-tutor.sql"), "utf8");
    for (const sentencia of sql.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await pool.query(sentencia);
  } catch (e) { console.warn("No se pudieron crear las tablas del tutor: ejecuta  npm run db:setup  una vez. (" + e.message + ")"); }
}

/* Bases creadas con una versión anterior: tiempos mínimos de los desafíos (si cambió el simulador) */
async function asegurarTiempos() {
  try {
    if (await sincronizarTiempos((sql, p) => pool.query(sql, p))) console.log("• Base actualizada: tiempos mínimos de los desafíos.");
  } catch (e) { console.warn("No se pudieron revisar los tiempos de los desafíos: " + e.message); }
}

async function iniciar() {
  try {
    await pool.query("SELECT 1");
  } catch (e) {
    console.error(`\nNo se pudo conectar a la base de datos "${db.database}" en ${db.host}:${db.port}.\n  ${e.code || ""} ${e.message}\n`);
    console.error("Revisa que MySQL esté encendido, que hayas ejecutado  npm run db:setup  y que el archivo .env tenga los datos correctos.");
    process.exit(1);
  }
  await asegurarTablas();
  await asegurarColumnas();
  await asegurarTiempos();
  const servidor = crearApp().listen(puerto, () => {
    console.log(`\n✔ Servidor listo.  Abre la plataforma en:  http://localhost:${puerto}`);
    console.log(`  API en http://localhost:${puerto}/api   (prueba: /api/salud)\n`);
  });
  // Subir un video grande por una red lenta puede tardar más que los 5 minutos que Node permite por defecto.
  servidor.requestTimeout = 30 * 60 * 1000;
}

iniciar();
