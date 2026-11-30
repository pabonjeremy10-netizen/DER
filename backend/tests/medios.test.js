/* =====================================================================
   medios.test.js — Imágenes y videos guardados en la base de datos, SIN base real:
   se reemplazan las consultas por una base en memoria.
   Revisa que el archivo se parta y se vuelva a armar igual, que los videos
   se puedan adelantar (Range), que se rechace lo que no es imagen o video,
   que se respete el tope de espacio y que no queden restos si algo falla.
   Ejecutar solo este archivo:  node --test tests/medios.test.js
   ===================================================================== */
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.VIDEO_MAX_MB = "1";               // en la prueba, "video demasiado grande" = más de 1 MB
process.env.MEDIOS_MAX_MB = "10";             // y el espacio total, 10 MB

/* ---- Base de datos en memoria ---- */
const mem = { medios: [], partes: new Map(), sig: 1, extra: 0 };
const db = require("../src/db/pool");
const clave = (id, n) => id + ":" + n;
db.consultar = async (sql, p = []) => {
  if (/^\s*CREATE TABLE/i.test(sql)) return {};
  if (/SELECT id_medio FROM medios WHERE completo = 0/.test(sql)) return [];
  if (/SELECT nombre, bytes, creado_en FROM medios/.test(sql))
    return mem.medios.filter((m) => m.tipo === p[0] && m.completo).reverse().map((m) => ({ nombre: m.nombre, bytes: m.bytes, creado_en: m.creado_en }));
  if (/SELECT n, datos FROM medios_partes/.test(sql)) {
    const filas = [];
    for (let n = p[1]; n <= p[2]; n++) { const d = mem.partes.get(clave(p[0], n)); if (d) filas.push({ n, datos: d }); }
    return filas;
  }
  throw new Error("consulta no prevista: " + sql);
};
db.uno = async (sql, p = []) => {
  if (/SUM\(bytes\)/.test(sql)) return { usados: mem.extra + mem.medios.filter((m) => m.completo).reduce((s, m) => s + m.bytes, 0) };
  if (/FROM medios WHERE tipo = \? AND nombre = \?/.test(sql)) return mem.medios.find((m) => m.tipo === p[0] && m.nombre === p[1] && m.completo) || null;
  throw new Error("consulta no prevista: " + sql);
};
db.ejecutar = async (sql, p = []) => {
  if (/^INSERT INTO medios \(/.test(sql)) {
    const m = { id_medio: mem.sig++, tipo: p[0], nombre: p[1], mime: p[2], bytes: 0, partes: 0, tam_parte: p[3], completo: 0, creado_en: new Date() };
    mem.medios.push(m);
    return { insertId: m.id_medio };
  }
  if (/^INSERT INTO medios_partes/.test(sql)) {
    assert.ok(Buffer.isBuffer(p[2]) && p[2].length <= 256 * 1024, "cada parte pesa 256 KB o menos");
    mem.partes.set(clave(p[0], p[1]), Buffer.from(p[2]));
    return {};
  }
  if (/^UPDATE medios SET nombre/.test(sql)) {
    const m = mem.medios.find((x) => x.id_medio === p[4]);
    Object.assign(m, { nombre: p[0], mime: p[1], bytes: p[2], partes: p[3], completo: 1 });
    return {};
  }
  if (/^DELETE FROM medios_partes/.test(sql)) { for (const k of [...mem.partes.keys()]) if (k.startsWith(p[0] + ":")) mem.partes.delete(k); return {}; }
  if (/^DELETE FROM medios WHERE/.test(sql)) { mem.medios = mem.medios.filter((m) => m.id_medio !== p[0]); return {}; }
  throw new Error("sentencia no prevista: " + sql);
};

/* ---- Servidor de prueba ---- */
const express = require("express");
const videos = require("../src/services/videos");
const imagenes = require("../src/services/imagenes");
const { manejarErrores } = require("../src/middleware/errores");
const { crearApp } = require("../src/app");

let subida, plataforma, baseSubida, basePlataforma;
before(async () => {
  // Las rutas reales piden sesión de docente; aquí se prueba solo cómo se guarda el archivo.
  const app = express();
  app.post("/videos", async (req, res) => res.status(201).json(await videos.guardar(req, req.query.nombre)));
  app.post("/imagenes", async (req, res) => res.status(201).json(await imagenes.guardar(req, req.query.nombre)));
  app.use(manejarErrores);
  const abrir = (a) => new Promise((ok) => { const s = a.listen(0, () => ok(s)); });
  subida = await abrir(app);
  plataforma = await abrir(crearApp());   // la plataforma completa: así se prueba que entrega los archivos de la base
  baseSubida = `http://localhost:${subida.address().port}`;
  basePlataforma = `http://localhost:${plataforma.address().port}`;
});
after(() => { subida.close(); plataforma.close(); });
beforeEach(() => { mem.medios = []; mem.partes.clear(); mem.extra = 0; });

const mp4 = (bytes) => {
  const b = Buffer.alloc(bytes);
  Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom")]).copy(b);
  for (let i = 12; i < bytes; i++) b[i] = (i * 31) % 251;        // contenido que cambia, para notar si una parte queda mal armada
  return b;
};
const subir = (ruta, cuerpo, nombre, opciones = {}) =>
  fetch(`${baseSubida}/${ruta}?nombre=${encodeURIComponent(nombre)}`, { method: "POST", body: cuerpo, ...opciones });

test("un video se parte en trozos, queda en la base y se entrega idéntico", async () => {
  const archivo = mp4(700 * 1024);
  const r = await subir("videos", archivo, "Clase 3: Motor (final).MP4");
  assert.equal(r.status, 201);
  const sub = await r.json();
  assert.match(sub.url, /^assets\/videos\/clase-3-motor-final-[0-9a-f]{6}\.mp4$/);
  assert.equal(sub.bytes, archivo.length);
  const m = mem.medios[0];
  assert.equal(m.completo, 1);
  assert.equal(m.partes, 3, "700 KB = 3 partes de 256 KB");

  const g = await fetch(`${basePlataforma}/${sub.url}`);
  assert.equal(g.status, 200);
  assert.equal(g.headers.get("content-type"), "video/mp4");
  assert.equal(g.headers.get("accept-ranges"), "bytes");
  assert.ok(Buffer.from(await g.arrayBuffer()).equals(archivo), "el archivo vuelve exactamente igual");

  const lista = await videos.listar();
  assert.ok(lista.some((v) => v.url === sub.url), "aparece en la lista de videos subidos");
});

test("el video se puede adelantar: rangos que cruzan partes, el final y fuera de rango", async () => {
  const archivo = mp4(600 * 1024);
  const sub = await (await subir("videos", archivo, "rango.mp4")).json();
  const url = `${basePlataforma}/${sub.url}`;

  const a = await fetch(url, { headers: { Range: "bytes=262000-262300" } });   // cruza de la parte 0 a la 1
  assert.equal(a.status, 206);
  assert.equal(a.headers.get("content-range"), `bytes 262000-262300/${archivo.length}`);
  assert.ok(Buffer.from(await a.arrayBuffer()).equals(archivo.subarray(262000, 262301)));

  const b = await fetch(url, { headers: { Range: "bytes=-100" } });
  assert.equal(b.status, 206);
  assert.ok(Buffer.from(await b.arrayBuffer()).equals(archivo.subarray(archivo.length - 100)));

  const c = await fetch(url, { headers: { Range: "bytes=500000-" } });
  assert.ok(Buffer.from(await c.arrayBuffer()).equals(archivo.subarray(500000)));

  const d = await fetch(url, { headers: { Range: `bytes=${archivo.length}-` } });
  assert.equal(d.status, 416);

  const h = await fetch(url, { method: "HEAD" });
  assert.equal(h.status, 200);
  assert.equal(h.headers.get("content-length"), String(archivo.length));
});

test("imágenes: se guardan con la extensión de su formato real", async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 9)]);
  const r = await subir("imagenes", jpg, "Bujía nueva (NGK).png");
  assert.equal(r.status, 201);
  const sub = await r.json();
  assert.match(sub.url, /^assets\/imagenes\/bujia-nueva-ngk-[0-9a-f]{6}\.jpg$/);
  const g = await fetch(`${basePlataforma}/${sub.url}`);
  assert.equal(g.headers.get("content-type"), "image/jpeg");
  assert.ok(Buffer.from(await g.arrayBuffer()).equals(jpg));
  assert.ok((await imagenes.listar()).some((x) => x.url === sub.url));
});

test("se rechaza lo que no es imagen o video, y no quedan restos en la base", async () => {
  assert.equal((await subir("videos", Buffer.alloc(5000, 65), "falso.mp4")).status, 400);
  assert.equal((await subir("imagenes", Buffer.from("<svg onload=alert(1)>"), "falsa.png")).status, 400);
  assert.equal((await subir("videos", mp4(2000), "virus.exe")).status, 400);
  assert.equal(mem.medios.length, 0);
  assert.equal(mem.partes.size, 0);
  assert.equal((await fetch(`${basePlataforma}/assets/videos/no-existe-abc123.mp4`)).status, 404);
});

test("video demasiado grande: se corta durante la subida y se borra lo que alcanzó a guardar", async () => {
  // Sin "Content-Length" el servidor no sabe el tamaño de antemano: debe cortar al pasar de 1 MB.
  const archivo = mp4(1.5 * 1024 * 1024);
  const flujo = new ReadableStream({
    start(c) { for (let i = 0; i < archivo.length; i += 64 * 1024) c.enqueue(archivo.subarray(i, i + 64 * 1024)); c.close(); }
  });
  const r = await subir("videos", flujo, "largo.mp4", { duplex: "half" });
  assert.equal(r.status, 413);
  assert.match((await r.json()).error, /más de 1 MB/);
  assert.equal(mem.medios.length, 0, "no queda el registro");
  assert.equal(mem.partes.size, 0, "no quedan partes");

  // Con "Content-Length" se rechaza antes de empezar
  assert.equal((await subir("videos", archivo, "largo.mp4")).status, 413);
});

test("tope de espacio: si la base de archivos está llena, se avisa y no se guarda", async () => {
  mem.extra = 10 * 1024 * 1024 - 100 * 1024;      // quedan 100 KB libres
  const r = await subir("videos", mp4(300 * 1024), "lleno.mp4");
  assert.equal(r.status, 413);
  assert.match((await r.json()).error, /Se llenó el espacio/);
  assert.equal(mem.medios.length, 0);
});

test("subida interrumpida (se cae el internet): no quedan restos en la base", async () => {
  const http = require("http");
  await new Promise((listo) => {
    const rq = http.request(`${baseSubida}/videos?nombre=corte.mp4`, { method: "POST", headers: { "Transfer-Encoding": "chunked" } });
    rq.on("error", () => {});
    rq.write(mp4(600 * 1024));                     // alcanza a guardar partes…
    setTimeout(() => { rq.destroy(); listo(); }, 150); // …y se corta antes de terminar
  });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(mem.medios.length, 0, "no queda el registro");
  assert.equal(mem.partes.size, 0, "no quedan partes");
});
