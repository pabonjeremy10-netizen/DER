/* ==================================================================
 *  electrico.js — Piezas detalladas: sistema eléctrico y piezas de los desafíos
 *  (bujía, regulador, piñón de salida, tapa del radiador y eslabón de la cadena)
 *
 *  En el modelo 3D original la batería, la ECU, el regulador, la bobina,
 *  el motor de arranque y la bujía eran cajas o cilindros simples.
 *  Aquí se reemplaza SOLO su forma (geometría) por una versión detallada,
 *  ocupando el mismo lugar y tamaño. El nombre de la pieza, la lógica del
 *  taller y de los desafíos no cambian.
 *
 *  Para no complicar el resto del simulador cada pieza usa un solo material
 *  y los colores van "pintados" en los vértices (vertexColors).
 * ================================================================== */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const C = (hex) => new THREE.Color(hex);
/* Agrega una parte: geometría + color + posición/rotación */
function parte(lista, geo, color, p = [0, 0, 0], r = [0, 0, 0]) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = C(color);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  Object.keys(g.attributes).forEach((k) => { if (!["position", "normal", "uv", "color"].includes(k)) g.deleteAttribute(k); });
  lista.push(g);
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (r1, r2, h, s = 24) => new THREE.CylinderGeometry(r1, r2, h, s);   // a lo largo de Y
const RX = [Math.PI / 2, 0, 0], RZ = [0, 0, Math.PI / 2];

/* ---------- Batería 12 V (largo en X, alto en Y) ---------- */
function bateria() {
  const L = [];
  parte(L, box(0.13, 0.078, 0.07), "#3b3f45", [0, -0.006, 0]);                  // caja
  parte(L, box(0.133, 0.012, 0.073), "#1b1c1f", [0, 0.039, 0]);                 // tapa
  parte(L, box(0.09, 0.004, 0.04), "#26282c", [0, 0.047, -0.006]);              // relieve de la tapa
  for (const z of [0.0356, -0.0356]) {                                          // etiqueta en ambas caras
    const s = Math.sign(z);
    parte(L, box(0.112, 0.052, 0.002), "#f2c230", [0, -0.008, z]);
    parte(L, box(0.072, 0.03, 0.002), "#f4f4f0", [-0.012, -0.006, z + s * 0.0012]);
    for (let i = 0; i < 3; i++) parte(L, box(0.05 - i * 0.012, 0.0028, 0.002), "#2a2a2a", [-0.018 + i * 0.006, 0.002 - i * 0.007, z + s * 0.0022]);
    parte(L, box(0.022, 0.022, 0.002), "#c9352b", [0.04, -0.006, z + s * 0.0012]);   // símbolo de advertencia
  }
  for (let i = 0; i < 6; i++) parte(L, cyl(0.0042, 0.0042, 0.004, 12), "#111214", [-0.035 + i * 0.014, 0.0465, 0.022]);   // tapones de celdas
  [[0.05, "#c62a1f"], [-0.05, "#1d1f22"]].forEach(([x, cap]) => {               // bornes + (rojo) y − (negro)
    parte(L, cyl(0.0058, 0.0068, 0.012, 16), "#9aa0a6", [x, 0.05, 0.02]);
    parte(L, cyl(0.0035, 0.0035, 0.006, 6), "#d6dade", [x, 0.059, 0.02]);
    parte(L, cyl(0.0095, 0.009, 0.006, 16), cap, [x, 0.048, 0.02]);
  });
  parte(L, box(0.004, 0.002, 0.012), "#f2f2f2", [0.05, 0.0515, 0.006]);         // signo +
  parte(L, box(0.012, 0.002, 0.004), "#f2f2f2", [0.05, 0.0515, 0.006]);
  parte(L, box(0.012, 0.002, 0.004), "#f2f2f2", [-0.05, 0.0515, 0.006]);        // signo −
  return { L, rough: 0.45, metal: 0.15, ajuste: "caja" };
}

/* ---------- ECU (unidad de control, delgada en Z) ---------- */
function ecu() {
  const L = [];
  parte(L, box(0.084, 0.05, 0.016), "#24262a", [-0.003, 0, 0]);                 // cuerpo de aluminio anodizado
  parte(L, box(0.07, 0.036, 0.002), "#a3a9b0", [-0.006, 0.002, 0.0085]);        // placa de identificación
  for (let i = 0; i < 4; i++) parte(L, box(0.04 - i * 0.006, 0.0025, 0.001), "#2b2d31", [-0.012, 0.012 - i * 0.007, 0.0097]);
  parte(L, box(0.012, 0.012, 0.001), "#2f6fd0", [0.016, 0.01, 0.0097]);          // logotipo
  for (let i = 0; i < 6; i++) parte(L, box(0.074, 0.0015, 0.0015), "#1a1b1e", [-0.006, -0.02 + i * 0.008, -0.0085]);   // aletas traseras
  parte(L, box(0.014, 0.036, 0.018), "#111214", [0.043, -0.002, 0]);            // conector
  for (let i = 0; i < 5; i++) parte(L, box(0.004, 0.003, 0.003), "#c9a24a", [0.05, -0.014 + i * 0.006, 0.004]);   // pines
  parte(L, box(0.006, 0.044, 0.01), "#2a2c30", [0.052, -0.002, -0.002]);        // traba del conector
  return { L, rough: 0.4, metal: 0.45, ajuste: "caja" };
}

/* ---------- Regulador-rectificador (aletas de aluminio) ---------- */
function regulador() {
  const L = [];
  parte(L, box(0.078, 0.058, 0.007), "#aeb4bc", [0, 0, -0.012]);               // base
  for (let i = 0; i < 10; i++) parte(L, box(0.0028, 0.054, 0.022), "#c4c9d0", [-0.035 + i * 0.0078, 0.001, 0.0025]);   // aletas
  for (const x of [-0.044, 0.044]) {                                            // orejas con tornillo
    parte(L, box(0.01, 0.018, 0.006), "#aeb4bc", [x, 0.016, -0.012]);
    parte(L, cyl(0.0035, 0.0035, 0.004, 6), "#6b727a", [x, 0.016, -0.008], RX);
  }
  parte(L, box(0.024, 0.014, 0.014), "#111214", [0.02, -0.03, -0.004]);          // conector
  ["#f2c230", "#f2c230", "#f2c230", "#c62a1f", "#1d1f22"].forEach((c, i) => parte(L, cyl(0.0014, 0.0014, 0.01, 6), c, [0.012 + i * 0.004, -0.038, -0.004]));
  return { L, rough: 0.35, metal: 0.7, ajuste: "caja" };
}

/* ---------- Bobina de encendido (alta en Y) ---------- */
function bobina() {
  const L = [];
  parte(L, cyl(0.0125, 0.0125, 0.048, 24), "#16171a", [0, -0.006, 0]);         // cuerpo
  for (let i = 0; i < 4; i++) parte(L, cyl(0.0138, 0.0138, 0.0025, 24), "#26282c", [0, -0.024 + i * 0.012, 0]);   // anillos
  parte(L, cyl(0.0125, 0.0105, 0.006, 24), "#16171a", [0, 0.021, 0]);           // tapa
  parte(L, cyl(0.0055, 0.0065, 0.012, 16), "#16171a", [0, 0.03, 0]);            // torre de alta tensión
  parte(L, cyl(0.0068, 0.006, 0.007, 16), "#e0662a", [0, 0.033, 0]);            // capuchón naranja
  for (const x of [-0.006, 0.006]) parte(L, box(0.003, 0.006, 0.004), "#c9a24a", [x, 0.024, 0.009]);   // bornes primarios
  parte(L, box(0.03, 0.007, 0.004), "#b8bec6", [0, -0.026, -0.013]);            // soporte
  return { L, rough: 0.5, metal: 0.2, ajuste: "caja" };
}

/* ---------- Motor de arranque (largo en Z) ---------- */
function arranque() {
  const L = [];
  parte(L, cyl(0.0255, 0.0255, 0.068, 32), "#2b2e33", [0, 0, -0.002], RX);       // carcasa
  parte(L, cyl(0.0235, 0.0235, 0.012, 32), "#b9bec5", [0, 0, -0.042], RX);       // tapa trasera de aluminio
  for (let i = 0; i < 2; i++) parte(L, cyl(0.0022, 0.0022, 0.01, 6), "#6b727a", [i ? -0.016 : 0.016, 0.012, -0.046], RX);   // tornillos pasantes
  parte(L, cyl(0.027, 0.027, 0.008, 32), "#c4c9d0", [0, 0, 0.036], RX);          // brida delantera
  parte(L, box(0.056, 0.012, 0.006), "#c4c9d0", [0, -0.01, 0.036]);              // orejas de montaje
  parte(L, cyl(0.008, 0.008, 0.012, 10), "#8a9098", [0, 0, 0.046], RX);          // piñón
  parte(L, cyl(0.0042, 0.0042, 0.01, 12), "#c9a24a", [0, 0.028, -0.02]);         // borne
  parte(L, cyl(0.0072, 0.006, 0.009, 16), "#c62a1f", [0, 0.031, -0.02]);         // capuchón rojo
  return { L, rough: 0.4, metal: 0.55, ajuste: "caja" };
}

/* ---------- Bujía (más grande que en el modelo original para que se vea y se agarre bien) ---------- */
function bujia() {
  const L = [];
  parte(L, cyl(0.0026, 0.0026, 0.006, 12), "#d6dade", [0, 0.0245, 0]);            // tuerca terminal
  parte(L, cyl(0.0048, 0.006, 0.024, 20), "#f3f0e8", [0, 0.01, 0]);                // aislante de porcelana
  for (let i = 0; i < 4; i++) parte(L, cyl(0.0063, 0.0063, 0.0016, 20), "#ebe7dd", [0, 0.004 + i * 0.0045, 0]);   // nervaduras
  parte(L, cyl(0.0085, 0.0085, 0.009, 6), "#b8bec6", [0, -0.006, 0]);              // hexágono 16 mm
  parte(L, cyl(0.0082, 0.0082, 0.0016, 20), "#c9a24a", [0, -0.0112, 0]);            // arandela
  parte(L, cyl(0.006, 0.006, 0.013, 16), "#9aa0a6", [0, -0.018, 0]);               // rosca
  for (let i = 0; i < 5; i++) parte(L, cyl(0.0064, 0.0064, 0.0008, 16), "#7d838a", [0, -0.0125 - i * 0.0024, 0]);
  parte(L, cyl(0.0009, 0.0009, 0.004, 6), "#d6dade", [0, -0.026, 0]);              // electrodo central
  parte(L, box(0.0016, 0.004, 0.0016), "#8a9098", [0.0032, -0.0262, 0]);           // electrodo de masa
  parte(L, box(0.004, 0.0014, 0.0016), "#8a9098", [0.0016, -0.0282, 0]);
  return { L, rough: 0.3, metal: 0.35, ajuste: "centro" };
}

/* ---------- Piñón de salida de 14 dientes (plano en XY, cara exterior hacia −Z) ---------- */
function pinon() {
  const L = [], N = 14, Rt = 0.04, Rr = 0.0335, sh = new THREE.Shape();
  /* Perfil de diente: valle redondeado (asiento del rodillo de la cadena) y punta achaflanada */
  const M = N * 16;
  for (let i = 0; i <= M; i++) {
    const a = (i / M) * Math.PI * 2, f = ((i / 16) % 1), d = Math.abs(f - 0.5) * 2;   // d = 0 en la punta, 1 en el valle
    const k = d < 0.35 ? 1 : d > 0.8 ? 0 : 0.5 + 0.5 * Math.cos(((d - 0.35) / 0.45) * Math.PI);
    const r = Rr + (Rt - Rr) * k;
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const hueco = new THREE.Path();                                                   // estriado central (20 estrías)
  for (let i = 0; i <= 80; i++) { const a = (i / 80) * Math.PI * 2, r = (Math.floor(i / 2) % 2) ? 0.0105 : 0.0118; i ? hueco.lineTo(Math.cos(a) * r, Math.sin(a) * r) : hueco.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  sh.holes.push(hueco);
  const cuerpo = new THREE.ExtrudeGeometry(sh, { depth: 0.0065, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0005, bevelSegments: 1, curveSegments: 4 });
  cuerpo.translate(0, 0, -0.00325);
  parte(L, cuerpo, "#5a6069");
  parte(L, cyl(0.026, 0.026, 0.0012, 48), "#3e434a", [0, 0, -0.0042], RX);          // cubo rebajado
  const placa = new THREE.Shape(); placa.absarc(0, 0, 0.0185, 0, Math.PI * 2, false);
  const hp = new THREE.Path(); hp.absarc(0, 0, 0.0108, 0, Math.PI * 2, true); placa.holes.push(hp);
  const gp = new THREE.ExtrudeGeometry(placa, { depth: 0.0014, bevelEnabled: false, curveSegments: 32 }); gp.translate(0, 0, -0.0062);
  parte(L, gp, "#c4c9d0");                                                           // placa de retención
  for (const a of [0, Math.PI]) {                                                    // 2 tornillos de la placa
    parte(L, cyl(0.0032, 0.0032, 0.0028, 6), "#9aa0a6", [Math.cos(a) * 0.0148, Math.sin(a) * 0.0148, -0.0074], RX);
  }
  parte(L, cyl(0.0102, 0.0102, 0.004, 24), "#2a2d31", [0, 0, -0.0052], RX);          // punta del eje de salida
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; parte(L, box(0.0016, 0.0016, 0.004), "#3b3f45", [Math.cos(a) * 0.0102, Math.sin(a) * 0.0102, -0.0052], [0, 0, a]); }
  return { L, rough: 0.38, metal: 0.8, ajuste: "caja" };
}

/* ---------- Tapa del radiador (eje en X: la parte de arriba mira hacia +X) ---------- */
function tapaRadiador() {
  const L = [], g = [];                       // se arma con el eje en Y y al final se gira
  parte(g, cyl(0.0255, 0.026, 0.006, 48), "#d4d9df", [0, 0.011, 0]);                // cuerpo cromado
  const domo = new THREE.SphereGeometry(0.0255, 48, 10, 0, Math.PI * 2, 0, 0.55); domo.scale(1, 0.22, 1);
  parte(g, domo, "#e3e7ec", [0, 0.0138, 0]);
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; parte(g, box(0.0016, 0.0058, 0.0028), "#a9afb7", [Math.cos(a) * 0.0262, 0.011, Math.sin(a) * 0.0262], [0, -a, 0]); }   // moleteado para agarrarla
  parte(g, cyl(0.0135, 0.0135, 0.0009, 40), "#f2c230", [0, 0.0196, 0]);             // etiqueta de advertencia
  parte(g, cyl(0.0105, 0.0105, 0.001, 40), "#c62a1f", [0, 0.0199, 0]);
  parte(g, box(0.012, 0.0012, 0.0022), "#f4f4f0", [0, 0.0206, 0.002]);              // «1.1 bar»
  parte(g, box(0.008, 0.0012, 0.0016), "#f4f4f0", [0, 0.0206, -0.0025]);
  for (const s of [-1, 1]) {                                                         // orejas de bayoneta
    parte(g, box(0.011, 0.0035, 0.016), "#b8bec6", [s * 0.031, 0.0072, 0]);
    parte(g, box(0.004, 0.0035, 0.012), "#9aa0a6", [s * 0.036, 0.0098, 0]);
  }
  parte(g, cyl(0.021, 0.021, 0.006, 40), "#8e949c", [0, 0.004, 0]);                  // falda
  parte(g, cyl(0.0175, 0.0175, 0.0035, 40), "#141416", [0, -0.0005, 0]);             // sello de goma superior
  parte(g, cyl(0.0035, 0.0035, 0.022, 12), "#9aa0a6", [0, -0.013, 0]);               // vástago
  for (let i = 0; i < 5; i++) parte(g, new THREE.TorusGeometry(0.0085, 0.0011, 6, 22).rotateX(Math.PI / 2), "#c8ccd2", [0, -0.006 - i * 0.0036, 0]);   // resorte de presión
  parte(g, cyl(0.0125, 0.0125, 0.0025, 32), "#c9a24a", [0, -0.0245, 0]);             // platillo de la válvula
  parte(g, cyl(0.0118, 0.011, 0.003, 32), "#141416", [0, -0.0272, 0]);               // sello inferior
  const m = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);
  g.forEach((x) => { x.applyMatrix4(m); L.push(x); });
  return { L, rough: 0.28, metal: 0.65, ajuste: "caja" };
}

const PIEZAS = {
  Bateria: bateria, Componente_Electrico_ECU: ecu, Componente_Electrico_Regulador: regulador,
  Componente_Electrico_Bobina: bobina, Componente_Electrico_Motor_Arranque: arranque, Motor_Bujia: bujia,
  Cadena_Pinon_Delantero: pinon, Refrig_Tapa_Radiador: tapaRadiador,
};

/* ---------- Eslabón de cadena de rodillos (para la cadena hecha con instancias) ----------
   Largo en X = paso de la cadena (12,7 mm). Placas a los lados (Z), rodillo y pasador en cada unión. */
export function eslabonCadena(paso = 0.0127) {
  const L = [];
  const plato = new THREE.Shape(), r = 0.0045, w = 0.0034, x0 = -paso / 2, x1 = paso / 2;
  plato.absarc(x1, 0, r, -Math.PI / 2, Math.PI / 2, false);
  plato.quadraticCurveTo(0, w * 0.75, x0, r); plato.absarc(x0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  plato.quadraticCurveTo(0, -w * 0.75, x1, -r);
  for (const z of [-0.0052, 0.0052]) {
    const gp = new THREE.ExtrudeGeometry(plato, { depth: 0.0011, bevelEnabled: false, curveSegments: 8 }); gp.translate(0, 0, z - 0.00055);
    parte(L, gp, "#ffffff");                                                         // placas (el color lo pone cada instancia)
  }
  parte(L, cyl(0.0038, 0.0038, 0.0093, 14), "#d9d9d9", [x1, 0, 0], RX);              // rodillo
  parte(L, cyl(0.0019, 0.0019, 0.0128, 10), "#f0f0f0", [x1, 0, 0], RX);              // pasador
  return mergeGeometries(L, false);
}

/* Reemplaza la forma de cada pieza eléctrica y la ajusta a su caja original */
export function mejorarElectrico(raiz) {
  let n = 0;
  raiz.traverse((m) => {
    const hacer = m.isMesh && !m.isInstancedMesh && PIEZAS[m.name];
    if (!hacer) return;
    try {
      const { L, rough, metal, ajuste } = PIEZAS[m.name]();
      const g = mergeGeometries(L, false);
      if (!g) return;
      m.geometry.computeBoundingBox();
      const dest = m.geometry.boundingBox, dc = dest.getCenter(new THREE.Vector3()), ds = dest.getSize(new THREE.Vector3());
      g.computeBoundingBox();
      const b = g.boundingBox, bc = b.getCenter(new THREE.Vector3()), bs = b.getSize(new THREE.Vector3());
      g.translate(-bc.x, -bc.y, -bc.z);
      if (ajuste === "caja") g.scale(ds.x / bs.x, ds.y / bs.y, ds.z / bs.z);   // ocupa exactamente el mismo espacio
      g.translate(dc.x, dc.y, dc.z);
      g.computeBoundingBox(); g.computeBoundingSphere();
      m.geometry.dispose();
      m.geometry = g;
      m.material = new THREE.MeshStandardMaterial({ name: (m.material && m.material.name) || m.name, vertexColors: true, color: 0xffffff, roughness: rough, metalness: metal });
      n++;
    } catch (e) { console.warn("No se pudo mejorar", m.name, e); }
  });
  return n;
}
