/* ==================================================================
 *  vista-electrica.js — Vista clara del sistema eléctrico
 *
 *  Al elegir «Sistema eléctrico»:
 *  - Las carcasas (faro, direccionales, piloto, tablero y la funda del arnés)
 *    se vuelven transparentes para que no tapen los cables.
 *  - Se agregan los circuitos que faltaban: masa, carga (estator → regulador),
 *    caja de fusibles, relé de arranque, llave de encendido, pito,
 *    direccionales y sensor de neutro.
 *  - Unos puntos de luz recorren cada cable en el sentido de la corriente.
 *    Los cables de carga solo «corren» con el motor encendido.
 *  - Etiquetas con el nombre de cada componente.
 *
 *  Estas piezas extra son solo para ver: no se pueden tocar ni desmontar,
 *  así que no cambian la lógica del taller ni de los desafíos.
 * ================================================================== */
import * as THREE from "three";

/* Piezas eléctricas que son carcasa o funda: en la vista eléctrica quedan transparentes */
export const CARCASAS_ELECTRICAS = /^(Faro_Delantero(_Base|_Carcasa|_Reflector|_Reflector_Interno)?|Direccional_(Delantera|Trasera)_(Caja|Reflector)|Piloto_Trasero_(Soporte|Reflector)|Tablero_(Carcasa|Marco|Aro|Esfera)|Arnes_Electrico)$/;

/* Tipos de circuito: color del cable, color de la corriente y texto de la leyenda */
export const TIPOS = {
  positivo:    { cable: "#e0261c", luz: "#ff6a5c", txt: "Rojo: positivo +12 V de la batería y arranque" },
  masa:        { cable: "#1c1d20", luz: "#c9d3e0", txt: "Negro: masa (la corriente regresa a la batería por el chasis y el motor)" },
  carga:       { cable: "#ffd21f", luz: "#fff07a", txt: "Amarillo: carga, del estator al regulador y a la batería (solo con el motor encendido)" },
  encendido:   { cable: "#f2bf1a", luz: "#ffd866", txt: "Ámbar: encendido, ECU → bobina → bujía" },
  luces:       { cable: "#1a59f2", luz: "#7fb0ff", txt: "Azul: luces y tablero" },
  mandos:      { cable: "#1ccc4d", luz: "#8dffb0", txt: "Verde: mandos del manillar y sensor de neutro" },
  direccional: { cable: "#ff7a1a", luz: "#ffb26b", txt: "Naranja: direccionales" },
  pito:        { cable: "#a35cff", luz: "#d2b0ff", txt: "Morado: pito (claxon)" }
};

/* Cables que ya trae el modelo (recorrido medido sobre el modelo 3D) */
const EXISTENTES = [
  { n: "Arnes_Cable_Bateria_Regulador", tipo: "carga", inv: true, p: [[-0.169, 0.593, 0.028], [-0.211, 0.637, 0.052], [-0.264, 0.621, 0.066]] },
  { n: "Arnes_Cable_Bateria_ECU", tipo: "positivo", p: [[-0.177, 0.598, 0.032], [-0.113, 0.662, 0.048], [-0.055, 0.664, 0.058]] },
  { n: "Arnes_Cable_Arranque", tipo: "positivo", p: [[-0.177, 0.586, -0.027], [-0.113, 0.494, -0.023], [-0.049, 0.43, -0.014], [0.004, 0.41, -0.02]] },
  { n: "Arnes_Cable_Bobina", tipo: "encendido", p: [[-0.065, 0.667, 0.056], [0.055, 0.703, 0.054], [0.147, 0.663, 0.05]] },
  { n: "Arnes_Cable_Faro", tipo: "luces", p: [[-0.065, 0.679, 0.046], [0.105, 0.761, 0.044], [0.304, 0.806, 0.03], [0.465, 0.822, 0.024], [0.527, 0.838, 0.001]] },
  { n: "Arnes_Cable_Tablero", tipo: "luces", p: [[0.526, 0.837, 0.0], [0.494, 0.903, 0.0], [0.488, 0.955, -0.005]] },
  { n: "Arnes_Cable_Mando_Izq", tipo: "mandos", inv: true, p: [[0.492, 0.946, -0.003], [0.398, 0.974, 0.123], [0.325, 1.003, 0.221]] },
  { n: "Arnes_Cable_Mando_Der", tipo: "mandos", inv: true, p: [[0.492, 0.946, 0.003], [0.398, 0.974, -0.123], [0.325, 1.003, -0.221]] },
  { n: "Arnes_Cable_Piloto", tipo: "luces", p: [[-0.055, 0.638, 0.065], [-0.405, 0.702, 0.045], [-0.805, 0.719, 0.034], [-0.934, 0.691, -0.006]] }
];

/* Cables nuevos (curvas suaves). inv: la corriente va del último punto al primero */
const ESTATOR = [0.07, 0.32, -0.158];
const cargaRuta = (dy) => [[0.07, 0.335 + dy, -0.15], [0.02, 0.43 + dy, -0.15], [-0.08, 0.53 + dy, -0.12], [-0.2, 0.585 + dy, -0.03], [-0.255, 0.6 + dy, 0.055]];
const NUEVOS = [
  { tipo: "masa", inv: true, r: 0.0042, p: [[-0.21, 0.655, 0.015], [-0.24, 0.665, -0.03], [-0.28, 0.62, -0.07], [-0.3, 0.56, -0.075]] },
  { tipo: "masa", inv: true, r: 0.0042, p: [[-0.215, 0.65, 0.0], [-0.22, 0.6, -0.05], [-0.15, 0.48, -0.095], [-0.05, 0.4, -0.125], [0.0, 0.36, -0.155]] },
  { tipo: "carga", r: 0.0026, p: cargaRuta(0) },
  { tipo: "carga", r: 0.0026, p: cargaRuta(0.008) },
  { tipo: "carga", r: 0.0026, p: cargaRuta(0.016) },
  { tipo: "positivo", r: 0.0038, p: [[-0.12, 0.655, 0.015], [-0.1, 0.675, -0.03], [-0.07, 0.64, -0.06], [-0.06, 0.62, -0.062]] },
  { tipo: "positivo", r: 0.003, p: [[-0.05, 0.615, -0.062], [0.05, 0.72, -0.085], [0.25, 0.8, -0.075], [0.37, 0.91, -0.04], [0.42, 0.985, 0.045]] },
  { tipo: "luces", r: 0.0025, p: [[0.425, 0.99, 0.06], [0.46, 1.0, 0.04], [0.49, 0.985, 0.01]] },
  { tipo: "positivo", r: 0.0038, p: [[-0.12, 0.65, 0.0], [-0.135, 0.6, -0.04], [-0.128, 0.538, -0.058]] },
  { tipo: "mandos", r: 0.0024, inv: true, p: [[-0.12, 0.52, -0.065], [0.02, 0.66, -0.1], [0.25, 0.83, -0.09], [0.38, 0.95, -0.14], [0.33, 1.0, -0.22]] },
  { tipo: "pito", r: 0.0026, p: [[-0.05, 0.6, -0.068], [0.12, 0.66, -0.1], [0.33, 0.69, -0.07], [0.466, 0.628, -0.008]] },
  { tipo: "direccional", r: 0.0025, p: [[0.527, 0.838, 0.0], [0.575, 0.815, 0.04], [0.6, 0.806, 0.12], [0.615, 0.805, 0.19]] },
  { tipo: "direccional", r: 0.0025, p: [[0.527, 0.838, 0.0], [0.575, 0.815, -0.04], [0.6, 0.806, -0.12], [0.615, 0.805, -0.19]] },
  { tipo: "direccional", r: 0.0025, p: [[-0.06, 0.63, 0.072], [-0.4, 0.712, 0.066], [-0.7, 0.745, 0.05], [-0.745, 0.785, 0.09], [-0.75, 0.795, 0.15]] },
  { tipo: "direccional", r: 0.0025, p: [[-0.06, 0.624, 0.074], [-0.4, 0.705, 0.062], [-0.7, 0.738, 0.03], [-0.74, 0.77, -0.04], [-0.745, 0.785, -0.09], [-0.75, 0.795, -0.15]] },
  { tipo: "mandos", r: 0.0024, p: [[0.03, 0.272, -0.1], [0.0, 0.36, -0.14], [0.06, 0.6, -0.12], [0.3, 0.82, -0.06], [0.49, 0.95, -0.02]] }
];

/* Etiquetas: texto y posición (si hay una pieza con ese nombre, la etiqueta solo sale cuando la pieza está) */
const ETIQUETAS = [
  { t: "Batería 12 V", p: [-0.165, 0.69, -0.005], n: "Bateria" },
  { t: "Regulador", p: [-0.265, 0.665, 0.075], n: "Componente_Electrico_Regulador" },
  { t: "ECU", p: [-0.055, 0.7, 0.07], n: "Componente_Electrico_ECU" },
  { t: "Bobina", p: [0.135, 0.7, 0.055], n: "Componente_Electrico_Bobina" },
  { t: "Bujía", p: [0.17, 0.57, 0.017], n: "Motor_Bujia" },
  { t: "Motor de arranque", p: [0.0, 0.37, 0.0], n: "Componente_Electrico_Motor_Arranque" },
  { t: "Estator (genera la carga)", p: [0.07, 0.25, -0.16] },
  { t: "Caja de fusibles", p: [-0.055, 0.64, -0.065] },
  { t: "Relé de arranque", p: [-0.125, 0.5, -0.06] },
  { t: "Masa al chasis", p: [-0.3, 0.53, -0.075] },
  { t: "Llave de encendido", p: [0.42, 1.02, 0.06] },
  { t: "Pito", p: [0.49, 0.59, 0.0] },
  { t: "Sensor de neutro", p: [0.03, 0.235, -0.1] },
  { t: "Faro", p: [0.62, 0.87, 0.0], n: "Faro_Delantero" },
  { t: "Tablero", p: [0.51, 1.07, 0.0], n: "Tablero_Carcasa" },
  { t: "Piloto", p: [-0.94, 0.74, 0.0], n: "Piloto_Trasero" },
  { t: "Direccional", p: [0.62, 0.83, 0.2], n: "Direccional_Delantera" },
  { t: "Direccional", p: [-0.75, 0.82, 0.16], n: "Direccional_Trasera" }
];

export function crearVistaElectrica({ root, M, camera, renderer, contenedor }) {
  const grupo = new THREE.Group(); grupo.name = "Vista_Electrica"; grupo.visible = false;
  root.add(grupo);
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const mats = {};
  const matCable = (tipo) => mats[tipo] || (mats[tipo] = new THREE.MeshStandardMaterial({
    color: TIPOS[tipo].cable, roughness: 0.45, metalness: 0.1,
    emissive: tipo === "masa" ? "#000000" : TIPOS[tipo].cable, emissiveIntensity: 0.25 }));

  /* ---------- Cables nuevos ---------- */
  const rutas = [];   // { curva, tipo, inv, malla (para saber si se ve) }
  NUEVOS.forEach((c) => {
    const curva = new THREE.CatmullRomCurve3(c.p.map(V), false, "centripetal");
    const geo = new THREE.TubeGeometry(curva, Math.max(16, c.p.length * 12), c.r, 8, false);
    const m = new THREE.Mesh(geo, matCable(c.tipo)); m.renderOrder = 2; grupo.add(m);
    rutas.push({ curva, tipo: c.tipo, inv: !!c.inv, largo: curva.getLength() });
  });
  /* Cables del modelo: la corriente recorre su eje */
  EXISTENTES.forEach((c) => {
    const curva = new THREE.CurvePath();
    for (let i = 1; i < c.p.length; i++) curva.add(new THREE.LineCurve3(V(c.p[i - 1]), V(c.p[i])));
    rutas.push({ curva, tipo: c.tipo, inv: !!c.inv, largo: curva.getLength(), pieza: c.n });
  });

  /* ---------- Componentes que faltaban (simples y solo para ver) ---------- */
  const std = (color, metal = 0.2, rough = 0.5) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
  const poner = (geo, mat, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]); m.rotation.set(r[0], r[1], r[2]); grupo.add(m); return m; };
  const negro = std("#17181b", 0.1, 0.6);
  // Caja de fusibles con cuatro fusibles de colores
  poner(new THREE.BoxGeometry(0.05, 0.03, 0.02), negro, [-0.055, 0.605, -0.065]);
  ["#e0261c", "#1a59f2", "#ffd21f", "#1ccc4d"].forEach((c, i) => poner(new THREE.BoxGeometry(0.007, 0.01, 0.012), std(c, 0, 0.4), [-0.072 + i * 0.011, 0.623, -0.065]));
  // Relé de arranque
  poner(new THREE.BoxGeometry(0.024, 0.026, 0.02), negro, [-0.125, 0.525, -0.06]);
  poner(new THREE.CylinderGeometry(0.004, 0.004, 0.01, 10), std("#c9a24a", 0.7, 0.3), [-0.125, 0.54, -0.06]);
  // Estator (alternador): bobinado de cobre alrededor del eje del cigüeñal
  poner(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 28), std("#3a3f47", 0.6, 0.4), ESTATOR, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    poner(new THREE.BoxGeometry(0.012, 0.016, 0.014), std("#c8742c", 0.75, 0.3), [ESTATOR[0] + Math.cos(a) * 0.038, ESTATOR[1] + Math.sin(a) * 0.038, ESTATOR[2]], [0, 0, a]);
  }
  // Llave de encendido
  poner(new THREE.CylinderGeometry(0.014, 0.016, 0.012, 24), std("#b9bec5", 0.8, 0.3), [0.42, 0.99, 0.06]);
  poner(new THREE.BoxGeometry(0.012, 0.004, 0.003), negro, [0.42, 0.997, 0.06]);
  // Pito (claxon), mira hacia adelante
  poner(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 28), negro, [0.48, 0.625, 0.0], [0, 0, Math.PI / 2]);
  poner(new THREE.ConeGeometry(0.012, 0.012, 20), std("#3a3f47", 0.5, 0.4), [0.492, 0.625, 0.0], [0, 0, -Math.PI / 2]);
  // Sensor de neutro (en el cárter, junto a la caja de cambios)
  poner(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 14), std("#2f7d4a", 0.4, 0.4), [0.03, 0.265, -0.1]);

  /* ---------- Corriente: puntos de luz que recorren los cables ---------- */
  const PASO = 0.035;                                   // un punto cada 3,5 cm
  const puntos = [];                                    // { ruta, s0 }
  rutas.forEach((r) => { const n = Math.max(2, Math.round(r.largo / PASO)); for (let i = 0; i < n; i++) puntos.push({ r, s0: i / n }); });
  const pos = new Float32Array(puntos.length * 3), col = new Float32Array(puntos.length * 3);
  const geoP = new THREE.BufferGeometry();
  geoP.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geoP.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dot = document.createElement("canvas"); dot.width = dot.height = 32;
  { const g = dot.getContext("2d"), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.8)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const flujo = new THREE.Points(geoP, new THREE.PointsMaterial({ size: 0.016, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true,
    depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  flujo.renderOrder = 10; flujo.frustumCulled = false; grupo.add(flujo);
  const colores = Object.fromEntries(Object.entries(TIPOS).map(([k, v]) => [k, new THREE.Color(v.luz)]));
  const _p = new THREE.Vector3();

  /* ---------- Etiquetas ---------- */
  const capa = document.createElement("div"); capa.id = "elec-lbls"; capa.setAttribute("aria-hidden", "true");
  contenedor.appendChild(capa);
  const lbls = ETIQUETAS.map((e) => { const d = document.createElement("span"); d.className = "el-lbl"; d.textContent = e.t; capa.appendChild(d); return { ...e, d, v: V(e.p) }; });

  let activo = false, conFlujo = true, conEtiquetas = true, t = 0;
  function setActivo(on) {
    if (on === activo) return;
    activo = on; grupo.visible = on; capa.classList.toggle("on", on && conEtiquetas);
  }
  function tick(dt, { motorEncendido = false } = {}) {
    if (!activo) return;
    t += dt;
    flujo.visible = conFlujo;
    if (conFlujo) {
      const vel = motorEncendido ? 0.22 : 0.1;          // metros por segundo
      for (let i = 0; i < puntos.length; i++) {
        const { r, s0 } = puntos[i], k = i * 3;
        const visible = !r.pieza || (M[r.pieza] && M[r.pieza].visible);
        const corre = r.tipo !== "carga" || motorEncendido;
        let u = (s0 + (corre ? (t * vel) / r.largo : 0)) % 1;
        if (r.inv) u = 1 - u;
        r.curva.getPointAt(u, _p); pos[k] = _p.x; pos[k + 1] = _p.y; pos[k + 2] = _p.z;
        const c = colores[r.tipo], f = !visible ? 0 : corre ? 1 : 0.18;
        col[k] = c.r * f; col[k + 1] = c.g * f; col[k + 2] = c.b * f;
      }
      geoP.attributes.position.needsUpdate = true; geoP.attributes.color.needsUpdate = true;
    }
    if (conEtiquetas) {
      const rect = renderer.domElement.getBoundingClientRect(), base = contenedor.getBoundingClientRect();
      grupo.updateWorldMatrix(true, false);
      const puestos = [];   // cajas ya ubicadas: si dos etiquetas se tapan, la segunda se corre arriba o abajo
      lbls.forEach((l) => {
        const hay = !l.n || (M[l.n] && M[l.n].visible);
        _p.copy(l.v).applyMatrix4(grupo.matrixWorld).project(camera);
        let ok = hay && _p.z < 1 && Math.abs(_p.x) < 1.05 && Math.abs(_p.y) < 1.05;
        if (ok) {
          if (!l.w) { l.d.style.display = ""; l.w = l.d.offsetWidth || 80; l.h = l.d.offsetHeight || 18; }
          const x = rect.left - base.left + (_p.x + 1) / 2 * rect.width, y0 = rect.top - base.top + (1 - _p.y) / 2 * rect.height;
          const paso = l.h + 3, choca = (y) => puestos.some((b) => Math.abs(b.x - x) < (b.w + l.w) / 2 + 2 && Math.abs(b.y - y) < (b.h + l.h) / 2 + 1);
          const y = [0, -paso, paso, -2 * paso, 2 * paso].map((d) => y0 + d).find((yy) => !choca(yy));
          if (y === undefined) ok = false;
          else { puestos.push({ x, y, w: l.w, h: l.h }); l.d.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
        }
        l.d.style.display = ok ? "" : "none";
      });
    }
  }
  function leyendaHTML() {
    return `<h3>Colores de los cables</h3><ul class="el-ley">${Object.values(TIPOS).map((v) => `<li><i style="background:${v.cable}"></i>${v.txt}</li>`).join("")}</ul>
      <div class="row-btns"><button class="chip${conFlujo ? " on" : ""}" id="el-flujo" aria-pressed="${conFlujo}">Ver la corriente</button><button class="chip${conEtiquetas ? " on" : ""}" id="el-lbl" aria-pressed="${conEtiquetas}">Nombres</button></div>
      <p class="el-nota">Las carcasas del faro, las direccionales y el tablero se ven transparentes para que los cables no queden tapados. Con el motor apagado los cables amarillos de carga no llevan corriente: enciéndelo para ver cómo el estator recarga la batería.</p>`;
  }
  function enlazarLeyenda(raiz) {
    const bF = raiz.querySelector("#el-flujo"), bL = raiz.querySelector("#el-lbl");
    if (bF) bF.addEventListener("click", () => { conFlujo = !conFlujo; bF.classList.toggle("on", conFlujo); bF.setAttribute("aria-pressed", String(conFlujo)); });
    if (bL) bL.addEventListener("click", () => { conEtiquetas = !conEtiquetas; bL.classList.toggle("on", conEtiquetas); bL.setAttribute("aria-pressed", String(conEtiquetas)); capa.classList.toggle("on", activo && conEtiquetas); });
  }
  return { setActivo, tick, leyendaHTML, enlazarLeyenda, activo: () => activo };
}
