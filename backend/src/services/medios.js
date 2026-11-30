/* =====================================================================
   medios.js — Imágenes y videos que sube el docente, guardados EN LA BASE DE DATOS.

   Antes se escribían en el disco del servidor (assets/imagenes/ y assets/videos/).
   En Render (plan gratis) ese disco se borra cada vez que el servidor se reinicia
   o se publica una versión nueva, y los archivos se perdían. Ahora cada archivo
   se parte en trozos de 256 KB y se guarda en dos tablas:
     • medios         → un registro por archivo (nombre, tipo, peso, cuántas partes)
     • medios_partes  → los bytes, trozo por trozo
   Así viven en TiDB (o en el MySQL de XAMPP) junto con el resto de los datos
   y no se pierden.

   La dirección del archivo no cambia: sigue siendo assets/imagenes/<nombre> o
   assets/videos/<nombre>. Si el archivo existe en el disco (los que vienen con
   el proyecto), se entrega desde el disco; si no, desde la base de datos.
   Los videos se pueden adelantar y atrasar (peticiones "Range").

   Hay un tope de espacio total (MEDIOS_MAX_MB, 2048 MB por defecto) para no
   llenar la base gratuita de TiDB (5 GB): si se llena, la plataforma entera
   dejaría de conectarse.
   ===================================================================== */
const crypto = require("crypto");
const db = require("../db/pool");
const { mediosMaxMb } = require("../config/env");
const { error } = require("../utils/http");

const TAM_PARTE = 256 * 1024;                 // cabe de sobra en el límite de paquete de XAMPP (1 MB) y de TiDB
const PARTES_POR_LECTURA = 4;                 // al entregar un archivo se leen 1 MB por consulta
const TOTAL_BYTES = mediosMaxMb * 1024 * 1024;
const CARPETA = { imagen: "assets/imagenes/", video: "assets/videos/" };
const MIME = {
  jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", avif: "image/avif",
  mp4: "video/mp4", webm: "video/webm", ogg: "video/ogg"
};
const NOMBRE_VALIDO = /^[a-z0-9][a-z0-9-]{0,80}\.(jpg|png|gif|webp|bmp|avif|mp4|webm|ogg)$/;

/* ---- Tablas: se crean solas la primera vez (también las crea npm run db:setup) ---- */
const TABLAS = [
  `CREATE TABLE IF NOT EXISTS \`medios\` (
    \`id_medio\`   INT          NOT NULL AUTO_INCREMENT,
    \`tipo\`       VARCHAR(10)  NOT NULL,
    \`nombre\`     VARCHAR(120) NOT NULL,
    \`mime\`       VARCHAR(40)  NOT NULL,
    \`bytes\`      BIGINT       NOT NULL DEFAULT 0,
    \`partes\`     INT          NOT NULL DEFAULT 0,
    \`tam_parte\`  INT          NOT NULL,
    \`completo\`   BOOLEAN      NOT NULL DEFAULT FALSE,
    \`id_usuario\` INT          NULL,
    \`creado_en\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id_medio\`),
    UNIQUE KEY \`uq_medios_nombre\` (\`tipo\`, \`nombre\`)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS \`medios_partes\` (
    \`id_medio\` INT        NOT NULL,
    \`n\`        INT        NOT NULL,
    \`datos\`    MEDIUMBLOB NOT NULL,
    PRIMARY KEY (\`id_medio\`, \`n\`)
  ) ENGINE=InnoDB`
];
let listas = null;
function asegurar() {
  if (!listas) listas = (async () => { for (const sql of TABLAS) await db.consultar(sql); })().catch((e) => { listas = null; throw e; });
  return listas;
}

/* ---- Espacio ---- */
async function espacio() {
  await asegurar();
  const f = await db.uno("SELECT COALESCE(SUM(bytes), 0) AS usados FROM medios WHERE completo = 1");
  return { usados: Number(f ? f.usados : 0), total: TOTAL_BYTES };
}
const mb = (b) => Math.round(b / 1048576) + " MB";
const errorEspacio = () => error(413, `Se llenó el espacio para archivos (${mb(TOTAL_BYTES)}). Usa un enlace de YouTube o Google Drive para los videos largos.`);

async function borrar(id) {
  await db.ejecutar("DELETE FROM medios_partes WHERE id_medio = ?", [id]);
  await db.ejecutar("DELETE FROM medios WHERE id_medio = ?", [id]);
}

/* Subidas que se cortaron a la mitad: se borran a las 2 horas. */
let ultimaLimpieza = 0;
async function limpiarIncompletos() {
  if (Date.now() - ultimaLimpieza < 10 * 60 * 1000) return;
  ultimaLimpieza = Date.now();
  const viejos = await db.consultar("SELECT id_medio FROM medios WHERE completo = 0 AND creado_en < UTC_TIMESTAMP() - INTERVAL 2 HOUR");
  for (const f of viejos || []) await borrar(f.id_medio).catch(() => {});
}

/* Lee el cuerpo de la petición trozo por trozo. Mientras se guarda un trozo en la base,
   la lectura se pausa: el archivo nunca está entero en memoria. */
function recibir(req, alTrozo) {
  return new Promise((resolve, reject) => {
    let fallo = null, cadena = Promise.resolve();
    const fallar = (e) => {
      if (fallo) return;
      fallo = e;
      req.removeListener("data", alLlegar);
      req.resume();                           // descarta lo que falte; la respuesta de error sí alcanza a salir
      reject(e);
    };
    const alLlegar = (trozo) => {
      req.pause();
      cadena = cadena.then(() => alTrozo(trozo)).then(() => { if (!fallo) req.resume(); });
      cadena.catch(fallar);
    };
    req.on("data", alLlegar);
    req.on("end", () => cadena.then(() => { if (!fallo) resolve(); }, () => {}));
    req.on("aborted", () => fallar(error(400, "La subida se interrumpió.")));
    req.on("error", () => fallar(error(400, "La subida se interrumpió.")));
    req.on("close", () => { if (!req.complete) fallar(error(400, "La subida se interrumpió.")); });
  });
}

/**
 * Guarda el archivo que viene en la petición.
 * op: { tipo: "imagen"|"video", maxBytes, mensajeGrande,
 *       revisar(inicio, alFinal) → mensaje de error o null   (revisa la "firma" del archivo),
 *       nombrar(inicio) → { nombre, formato }                 (nombre final con su extensión) }
 * Devuelve { url, nombre, bytes }.
 */
async function guardar(req, op) {
  const largo = Number(req.headers["content-length"] || 0);
  if (largo > op.maxBytes) throw error(413, op.mensajeGrande);
  await asegurar();
  await limpiarIncompletos().catch(() => {});
  const { usados } = await espacio();
  if (usados + largo > TOTAL_BYTES) throw errorEspacio();

  const temporal = ".subiendo-" + crypto.randomBytes(8).toString("hex");
  const r = await db.ejecutar(
    "INSERT INTO medios (tipo, nombre, mime, bytes, partes, tam_parte, completo, id_usuario, creado_en) VALUES (?, ?, ?, 0, 0, ?, 0, ?, UTC_TIMESTAMP())",
    [op.tipo, temporal, "application/octet-stream", TAM_PARTE, op.idUsuario || null]);
  const id = r.insertId;

  let pendientes = [], enEspera = 0, n = 0, bytes = 0, inicio = Buffer.alloc(0), revisado = false;
  const escribir = (parte) => db.ejecutar("INSERT INTO medios_partes (id_medio, n, datos) VALUES (?, ?, ?)", [id, n++, parte]);
  try {
    await recibir(req, async (trozo) => {
      bytes += trozo.length;
      if (bytes > op.maxBytes) throw error(413, op.mensajeGrande);
      if (usados + bytes > TOTAL_BYTES) throw errorEspacio();
      if (!revisado) {
        inicio = Buffer.concat([inicio, trozo]).subarray(0, 16);
        if (inicio.length >= 16) {
          revisado = true;
          const malo = op.revisar(inicio, false);
          if (malo) throw error(400, malo);
        }
      }
      pendientes.push(trozo); enEspera += trozo.length;
      if (enEspera >= TAM_PARTE) {
        let todo = Buffer.concat(pendientes);
        while (todo.length >= TAM_PARTE) { await escribir(todo.subarray(0, TAM_PARTE)); todo = todo.subarray(TAM_PARTE); }
        pendientes = todo.length ? [todo] : []; enEspera = todo.length;
      }
    });
    const malo = !bytes ? "El archivo está vacío." : op.revisar(inicio, true);
    if (malo) throw error(400, malo);
    if (enEspera) await escribir(Buffer.concat(pendientes));
    const { nombre, formato } = op.nombrar(inicio);
    await db.ejecutar("UPDATE medios SET nombre = ?, mime = ?, bytes = ?, partes = ?, completo = 1 WHERE id_medio = ?",
      [nombre, MIME[formato], bytes, n, id]);
    return { url: CARPETA[op.tipo] + nombre, nombre, bytes };
  } catch (e) {
    await borrar(id).catch(() => {});
    if (e.estado) throw e;
    console.error("[medios] no se pudo guardar el archivo:", e.message);
    throw error(500, "No se pudo guardar el archivo en la base de datos. Intenta de nuevo.");
  }
}

/** Archivos ya subidos y guardados en la base (los más nuevos primero). */
async function listar(tipo) {
  await asegurar();
  const filas = await db.consultar(
    "SELECT nombre, bytes, creado_en FROM medios WHERE tipo = ? AND completo = 1 ORDER BY creado_en DESC, id_medio DESC", [tipo]);
  return (filas || []).map((f) => ({ url: CARPETA[tipo] + f.nombre, nombre: f.nombre, bytes: Number(f.bytes), fecha: f.creado_en }));
}

/* "bytes=100-199", "bytes=100-" o "bytes=-50" → { inicio, fin } ; null = pedir todo ; false = fuera de rango */
function leerRango(cabecera, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(cabecera || "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  let inicio, fin;
  if (m[1]) { inicio = Number(m[1]); fin = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1; }
  else { inicio = Math.max(0, total - Number(m[2])); fin = total - 1; }
  if (inicio >= total || inicio > fin) return false;
  return { inicio, fin };
}

/** Entrega un archivo guardado en la base: GET /assets/imagenes/:nombre y /assets/videos/:nombre */
const servir = (tipo) => async (req, res, next) => {
  const nombre = String(req.params.nombre || "");
  if (!NOMBRE_VALIDO.test(nombre)) return next();
  try {
    await asegurar();
    const m = await db.uno("SELECT id_medio, mime, bytes, tam_parte FROM medios WHERE tipo = ? AND nombre = ? AND completo = 1", [tipo, nombre]);
    if (!m) return next();
    const total = Number(m.bytes), tam = Number(m.tam_parte);
    const rango = req.headers.range ? leerRango(req.headers.range, total) : null;
    if (rango === false) { res.status(416).set("Content-Range", `bytes */${total}`).end(); return; }
    const inicio = rango ? rango.inicio : 0, fin = rango ? rango.fin : total - 1;
    res.status(rango ? 206 : 200).set({
      "Content-Type": m.mime, "Content-Length": String(fin - inicio + 1), "Accept-Ranges": "bytes",
      // El nombre lleva una parte al azar y nunca se reutiliza: el navegador lo puede guardar por mucho tiempo.
      "Cache-Control": "public, max-age=31536000, immutable"
    });
    if (rango) res.set("Content-Range", `bytes ${inicio}-${fin}/${total}`);
    if (req.method === "HEAD") return res.end();

    let cerrado = false;
    res.on("close", () => { cerrado = true; });
    const primera = Math.floor(inicio / tam), ultima = Math.floor(fin / tam);
    for (let desde = primera; desde <= ultima && !cerrado; desde += PARTES_POR_LECTURA) {
      const hasta = Math.min(ultima, desde + PARTES_POR_LECTURA - 1);
      const partes = await db.consultar("SELECT n, datos FROM medios_partes WHERE id_medio = ? AND n BETWEEN ? AND ? ORDER BY n", [m.id_medio, desde, hasta]);
      if (!partes || partes.length !== hasta - desde + 1) throw new Error(`faltan partes del archivo ${nombre}`);
      for (const p of partes) {
        const base = Number(p.n) * tam;
        const trozo = p.datos.subarray(Math.max(0, inicio - base), Math.min(p.datos.length, fin - base + 1));
        if (!res.write(trozo)) await new Promise((listo) => { res.once("drain", listo); res.once("close", listo); });
        if (cerrado) break;
      }
    }
    res.end();
  } catch (e) {
    if (!res.headersSent) return next(e);
    console.error("[medios] no se pudo entregar el archivo:", e.message);
    res.destroy();
  }
};

module.exports = { guardar, listar, servir, espacio, borrar, asegurar, leerRango, TAM_PARTE, TOTAL_BYTES, MIME };
