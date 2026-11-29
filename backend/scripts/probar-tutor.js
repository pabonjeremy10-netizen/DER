/* =====================================================================
   probar-tutor.js — Diagnóstico del tutor con IA (Gemini).
   Ejecutar en la carpeta backend:   npm run tutor:probar
   Revisa, paso a paso: la versión de Node, la clave del .env, la conexión a
   internet con Google, qué modelos permite tu clave y cuánto tarda en responder.
   ===================================================================== */
const { gemini } = require("../src/config/env");
const tutor = require("../src/services/tutor");      // aplica la preferencia por IPv4 igual que el servidor

const ok = (t) => console.log("  ✔ " + t), mal = (t) => console.log("  ✘ " + t), info = (t) => console.log("    " + t);
const BASE = "https://generativelanguage.googleapis.com/v1beta/";

async function conTiempo(url, opciones, ms) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms), t0 = Date.now();
  try {
    const res = await fetch(url, { ...opciones, signal: ctrl.signal });
    let datos = {}; try { datos = await res.json(); } catch (e) { datos = {}; }
    return { res, datos, ms: Date.now() - t0 };
  } catch (e) {
    return { fallo: e.name === "AbortError" ? `no respondió en ${ms / 1000} s` : (e.cause && (e.cause.code || e.cause.message)) || e.message, ms: Date.now() - t0 };
  } finally { clearTimeout(t); }
}

(async () => {
  console.log("\nDiagnóstico del tutor con IA\n");

  // 1. Node
  const v = Number(process.versions.node.split(".")[0]);
  if (v >= 20) ok("Node " + process.versions.node);
  else if (v >= 18) { ok("Node " + process.versions.node); info("Funciona, pero se recomienda Node 20 o más nuevo (https://nodejs.org)."); }
  else { mal("Node " + process.versions.node + " es muy antiguo: instala Node 20 o más nuevo."); return; }

  // 2. Clave
  const k = gemini.clave;
  if (!k) { mal("No hay clave. En backend\\.env escribe:  GEMINI_API_KEY=tu-clave  (en MAYÚSCULAS, sin espacios ni comillas)."); return; }
  ok(`Clave encontrada (${k.slice(0, 4)}…${k.slice(-4)}, ${k.length} caracteres).`);
  if (/\s|"|'/.test(k)) mal("La clave tiene espacios o comillas: quítalos.");
  if (!k.startsWith("AIza")) info("Las claves de Google AI Studio suelen empezar por «AIza». Si falla, crea una nueva en https://aistudio.google.com/apikey");

  // 3. Conexión y modelos disponibles para esta clave
  console.log("\n  Conectando con Google…");
  const lista = await conTiempo(BASE + "models?pageSize=200", { headers: { "x-goog-api-key": k } }, 15000);
  if (lista.fallo) {
    mal("No se pudo conectar con generativelanguage.googleapis.com: " + lista.fallo);
    info("Revisa: ¿hay internet?, ¿un antivirus o firewall bloquea a Node?, ¿la red de la universidad bloquea Google AI?");
    info("Prueba abrir en el navegador: https://generativelanguage.googleapis.com  (debe responder algo, aunque sea un error 404).");
    return;
  }
  if (!lista.res.ok) {
    mal(`Google rechazó la clave (${lista.res.status}): ${(lista.datos.error && lista.datos.error.message) || lista.res.statusText}`);
    info("Crea una clave nueva en https://aistudio.google.com/apikey y pégala en backend\\.env");
    return;
  }
  ok(`Conexión correcta (${lista.ms} ms). La clave funciona.`);
  const disponibles = (lista.datos.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
    .map((m) => m.name.replace("models/", ""));
  const flash = disponibles.filter((m) => /flash/.test(m) && !/image|tts|live|audio|embed/.test(m));
  info("Modelos «flash» que permite tu clave: " + (flash.slice(0, 12).join(", ") || "(ninguno)"));

  // 4. Probar los modelos configurados (y, si ninguno sirve, otros «lite» de tu lista)
  console.log("\n  Haciendo una pregunta de prueba a cada modelo de GEMINI_MODELO…");
  let alguno = null;
  const probar = [...gemini.modelos];
  const extras = flash.filter((m) => /lite/.test(m) && !/preview/.test(m) && !probar.includes(m)).slice(0, 3);
  for (let i = 0; i < probar.length; i++) {
    const modelo = probar[i];
    const p = tutor.ajustePensamiento(modelo);
    const r = await conTiempo(BASE + "models/" + modelo + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "En una frase: ¿qué hace la bujía de una moto?" }] }],
        generationConfig: { maxOutputTokens: 200, ...(p ? { thinkingConfig: p } : {}) } })
    }, 25000);
    if (r.fallo) { mal(`${modelo}: ${r.fallo}`); continue; }
    if (!r.res.ok) { mal(`${modelo}: error ${r.res.status} — ${(r.datos.error && r.datos.error.message) || ""}`.slice(0, 160) + (r.res.status === 503 ? "  (Google saturado)" : r.res.status === 404 ? "  (modelo retirado)" : "")); continue; }
    const texto = tutor.textoDeRespuesta(r.datos).texto || "(sin texto)";
    ok(`${modelo}: respondió en ${(r.ms / 1000).toFixed(1)} s → ${texto.slice(0, 90)}`);
    if (!alguno) alguno = modelo;
    if (i === probar.length - 1 && !alguno && extras.length) {
      console.log("\n  Ninguno respondió; probando otros modelos de tu lista…");
      probar.push(...extras.splice(0));
    }
  }

  console.log("");
  if (alguno) {
    ok("El tutor debería funcionar. Usará primero: " + alguno);
    if (alguno !== gemini.modelos[0]) info(`Para que sea más rápido, pon en backend\\.env:  GEMINI_MODELO=${alguno}`);
    info("Si alguna vez dice «high demand» (error 503), es Google saturado: espera un minuto o usa otro modelo.");
  } else {
    mal("Ningún modelo respondió.");
    if (flash.length) info(`Prueba con uno de tu lista. En backend\\.env:  GEMINI_MODELO=${flash.find((m) => /lite/.test(m)) || flash[0]}`);
  }
  info("Recuerda reiniciar el servidor (Ctrl + C y npm start) después de cambiar el .env.\n");
})();
