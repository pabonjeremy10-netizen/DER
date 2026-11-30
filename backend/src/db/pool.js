/* =====================================================================
   pool.js — Conexión a MySQL/MariaDB (pool de conexiones).
   Todas las consultas usan parámetros (?) para evitar inyección SQL.
   ===================================================================== */
const mysql = require("mysql2/promise");
const { db } = require("../config/env");

function crearPool(opciones = {}) {
  const pool = mysql.createPool({
    host: db.host, port: db.port, user: db.user, password: db.password, database: db.database, ssl: db.ssl,
    charset: "utf8mb4", timezone: "Z", decimalNumbers: true,
    waitForConnections: true, connectionLimit: 10,
    ...opciones
  });
  // Todas las fechas se guardan y calculan en UTC.
  pool.pool.on("connection", (conn) => conn.query("SET time_zone = '+00:00'"));
  return pool;
}

const pool = crearPool();

/** Ejecuta una consulta y devuelve solo las filas. */
async function consultar(sql, params = []) {
  const [filas] = await pool.query(sql, params);
  return filas;
}

/** Devuelve la primera fila o null. */
async function uno(sql, params = []) {
  const filas = await consultar(sql, params);
  return filas[0] || null;
}

/** Igual que consultar, pero como sentencia preparada: los datos binarios (partes de un
    archivo) viajan tal cual, sin convertirlos a texto, y así el paquete pesa la mitad. */
async function ejecutar(sql, params = []) {
  const [r] = await pool.execute(sql, params);
  return r;
}

/** Ejecuta varias operaciones como una sola transacción: o se guardan todas o ninguna. */
async function transaccion(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const q = async (sql, params = []) => (await conn.query(sql, params))[0];
    const resultado = await fn(q);
    await conn.commit();
    return resultado;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { pool, crearPool, consultar, uno, ejecutar, transaccion };
