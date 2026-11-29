/* Saca el modelo 3D del simulador (simulador/assets/modelo-moto.js) como moto.glb para el renderizador.
   Uso (en esta carpeta):  node extraer-modelo.js */
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const src = fs.readFileSync(path.join(__dirname, "../../simulador/assets/modelo-moto.js"), "utf8");
const b64 = src.match(/MODEL_B64 = "([^"]+)"/)[1];
fs.writeFileSync(path.join(__dirname, "moto.glb"), zlib.gunzipSync(Buffer.from(b64, "base64")));
console.log("moto.glb listo");
