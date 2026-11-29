// Graba cuadros: node grabar.mjs escena ancho alto fps subimagenes carpeta desde hasta [opcionesJSON]
// Variable OBT: fracción del cuadro con el obturador abierto (0.5 = 180°).
import fs from "fs";
import puppeteer from "puppeteer";          // npm i puppeteer
const [esc, W, H, FPS, K, dir, desde, hasta, opj = "{}"] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const b = await puppeteer.launch({ headless: "new", protocolTimeout: 900000, args: ["--ignore-gpu-blocklist"] });
const p = await b.newPage(); p.on("pageerror", (e) => console.log("E", e.message));
await p.goto("http://localhost:8790/render.html");
const r = await p.evaluate((a, w, h, o) => window.preparar(a, w, h, o), esc, +W, +H, JSON.parse(opj));
if (!r.ok) { console.log(r.error); process.exit(1); }
const NF = Math.round(r.duracion * +FPS), dt = r.duracion / NF;
fs.writeFileSync(dir + "/info.json", JSON.stringify({ duracion: r.duracion, frames: NF, fps: NF / r.duracion }));
const fin = Math.min(+hasta, NF - 1);
const t0 = Date.now(); let hechos = 0;
for (let f = +desde; f <= fin; f++) {
  const nom = `${dir}/f${String(f).padStart(4, "0")}.jpg`;
  if (fs.existsSync(nom) && fs.existsSync(nom + ".json")) continue;
  const x = await p.evaluate((t, k, o) => window.render(t, k, o), f * dt, +K, (+(process.env.OBT || 0.5)) / +FPS);
  const d = await p.evaluate(() => window.jpg(0.95));
  fs.writeFileSync(nom, Buffer.from(d.split(",")[1], "base64"));
  fs.writeFileSync(nom + ".json", JSON.stringify(x.tel || {}));
  hechos++;
  if (hechos % 10 === 0) console.log(`f${f}/${NF - 1}  ${((Date.now() - t0) / hechos / 1000).toFixed(2)} s/cuadro`);
}
console.log("listo", desde, "→", fin, "de", NF);
await b.close();
