/* ==================================================================
 *  herramientas.js — Herramientas de taller del simulador
 *
 *  Todo se construye con geometrías de Three.js (sin archivos de modelos):
 *  llaves combinadas, llaves Allen, trinquete con vaso, torquímetro de clic,
 *  destornilladores, llave de cruz, llave de bujías, alicate, martillo y multímetro.
 *
 *  Convención de cada herramienta (sistema local):
 *    - El origen es el punto donde la herramienta toca el tornillo o la pieza.
 *    - El eje +Z es el eje del tornillo, saliendo de la pieza hacia el mecánico.
 *    - El eje +X es la dirección del mango (en las llaves).
 *  Así todas las llaves "giran" alrededor de su eje Z, igual que en la vida real.
 *
 *  Cada uso se arma como una "operación" con fases:
 *    1. sale del tablero en curva  2. se alinea con el tornillo  3. trabaja
 *    4. el tornillo sale (o entra)  5. pasa al siguiente perno (las piezas reales
 *    tienen 2 a 4)  6. se retira y vuelve a su gancho.
 *  Al montar, los pernos se ponen con el trinquete y después el torquímetro
 *  los repasa en cruz hasta el «clic», como en un taller.
 * ================================================================== */
import * as THREE from "three";

const DEG = Math.PI / 180;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);   // suave al inicio y al final
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;
const seg = (u, a, b) => clamp01((u - a) / (b - a));                              // progreso 0..1 dentro de un tramo

/* ------------------------------------------------------------------
 *  Información de cada herramienta (lo que se muestra en pantalla)
 * ------------------------------------------------------------------ */
export const INFO = {
  llave:          { label: "Llave combinada", medida: "10 mm", perno: "hex",
                    uso: "Boca fija y estría de 12 puntas: afloja y aprieta tuercas y tornillos hexagonales a poco espacio." },
  allen:          { label: "Llave Allen", medida: "6 mm", perno: "allen",
                    uso: "Llave hexagonal en L para tornillos de cabeza Allen (tapas del motor, discos de freno, depósito)." },
  trinquete:      { label: "Llave de trinquete con vaso", medida: "12 mm", perno: "hex",
                    uso: "Gira el tornillo sin sacar la llave: va y vuelve con un clic. Rápida para pernos del motor y suspensión." },
  torq:           { label: "Torquímetro de clic", medida: "22 N·m", perno: "hex",
                    uso: "Aprieta los pernos al torque exacto del fabricante: hace «clic» al llegar. No se usa para aflojar." },
  destornillador: { label: "Destornillador de cruz", medida: "PH2", perno: "cruz",
                    uso: "Para tornillos de cruz: tapas, tablero, faros, batería y abrazaderas de tornillo." },
  cruz:           { label: "Llave de cruz", medida: "17 mm", perno: "tuerca",
                    uso: "Cuatro bocas (17, 19, 21 y 22 mm) y mucha palanca para la tuerca del eje de la rueda." },
  bujia:          { label: "Llave de bujías", medida: "16 mm", perno: "bujia",
                    uso: "Vaso largo con mango en T: saca y pone la bujía sin romper la porcelana." },
  alicate:        { label: "Alicate", medida: "", perno: "abrazadera",
                    uso: "Abre abrazaderas de manguera, el clip del eslabón de la cadena y amarres de cables." },
  martillo:       { label: "Martillo", medida: "", perno: null,
                    uso: "Golpes cortos y controlados para liberar ejes o piezas pegadas. Nunca golpes fuertes sobre aluminio." },
  multi:          { label: "Multímetro", medida: "", perno: null,
                    uso: "Mide voltaje, resistencia y continuidad en la batería, la bobina, el regulador y el arnés." },
};

/* Frases del paso que se muestra en pantalla */
function textoPaso(kind, modo, pieza) {
  const i = INFO[kind], med = i.medida ? ` de ${i.medida}` : "";
  const q = modo === "quitar";
  switch (kind) {
    case "llave": return `${q ? "Aflojando" : "Apretando"} el tornillo${med} con la llave combinada`;
    case "allen": return `${q ? "Aflojando" : "Apretando"} el tornillo Allen con la llave${med}`;
    case "trinquete": return `${q ? "Aflojando" : "Apretando"} el perno${med} con el trinquete (va y vuelve con clic)`;
    case "torq": return `Apretando a ${i.medida} con el torquímetro hasta escuchar el «clic»`;
    case "destornillador": return `${q ? "Desatornillando" : "Atornillando"} con el destornillador de cruz ${i.medida}`;
    case "cruz": return `${q ? "Aflojando" : "Apretando"} la tuerca del eje con la llave de cruz${med}`;
    case "bujia": return `${q ? "Sacando" : "Poniendo"} la bujía con la llave de bujías${med}`;
    case "alicate": return q ? "Abriendo la abrazadera con el alicate" : "Cerrando la abrazadera con el alicate";
    case "martillo": return q ? `Golpes suaves para liberar ${pieza ? "«" + pieza + "»" : "la pieza"}` : "Asentando la pieza con golpes suaves";
    case "multi": return q ? "Midiendo voltaje antes de desconectar (seguridad eléctrica)" : "Comprobando el circuito con el multímetro";
  }
  return i.label;
}

/* ------------------------------------------------------------------
 *  Materiales (metal cromado, goma, plástico...)
 * ------------------------------------------------------------------ */
function materiales() {
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.5, metalness: 0 }, o));
  /* Textura de desgaste: manchas suaves que vuelven el cromo un poco irregular */
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#6e6e6e"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { const v = 60 + Math.random() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 6, 1); }
  const wear = new THREE.CanvasTexture(c); wear.wrapS = wear.wrapT = THREE.RepeatWrapping;
  return {
    cromo: std({ color: 0xdde1e6, metalness: 1, roughness: 0.16 }),
    cromoUsado: std({ color: 0xc4c9cf, metalness: 1, roughness: 0.3, roughnessMap: wear }),
    acero: std({ color: 0x6a717a, metalness: 0.9, roughness: 0.42 }),
    pavonado: std({ color: 0x23252a, metalness: 0.75, roughness: 0.42 }),
    goma: std({ color: 0x16171a, roughness: 0.92 }),
    gomaRoja: std({ color: 0xc8261b, roughness: 0.72 }),
    gomaAzul: std({ color: 0x1f5fbf, roughness: 0.6 }),
    amarillo: std({ color: 0xf2c230, roughness: 0.55 }),
    rojo: std({ color: 0xd8321f, roughness: 0.45 }),
    negro: std({ color: 0x0e0f11, roughness: 0.55 }),
    porcelana: std({ color: 0xf3f0e8, roughness: 0.25 }),
    laton: std({ color: 0xc9a34a, metalness: 1, roughness: 0.35 }),
    hueco: new THREE.MeshBasicMaterial({ color: 0x050506 }),
    blanco: std({ color: 0xf2f2f2, roughness: 0.5 }),
  };
}

/* ------------------------------------------------------------------
 *  Ayudas de geometría
 * ------------------------------------------------------------------ */
function add(parent, geo, mat, p, r) {
  const m = new THREE.Mesh(geo, mat);
  if (p) m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  m.castShadow = true;
  parent.add(m);
  return m;
}
/* Cilindro a lo largo de Z (o de X) */
const cylZ = (r1, r2, h, s = 24) => new THREE.CylinderGeometry(r1, r2, h, s).rotateX(Math.PI / 2);
const cylX = (r1, r2, h, s = 20) => new THREE.CylinderGeometry(r1, r2, h, s).rotateZ(-Math.PI / 2);
/* Forma 2D extruida a lo largo de Z y centrada en su espesor */
function ext(shape, depth, bevel = 0.0006) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 18 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/* Cilindro entre dos puntos (para cables, puños inclinados, etc.) */
function cylBetween(parent, a, b, r, mat, s = 12) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = add(parent, new THREE.CylinderGeometry(r, r, len, s), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

/* ------------------------------------------------------------------
 *  Modelos de las herramientas
 *  Cada función devuelve { pose, extra } y dibuja dentro de "pose".
 * ------------------------------------------------------------------ */
const MODELOS = {
  /* Llave combinada: estría de 12 puntas en el origen y boca abierta al final del mango */
  llave(m, pose, mm = 10) {
    const L = 0.07 + mm * 0.009, t = 0.0045, rb = mm * 0.00098;
    const ring = new THREE.Shape(); ring.absarc(0, 0, rb, 0, Math.PI * 2, false);
    const star = new THREE.Path(), ri = mm * 0.00052, ro = ri * 1.14;
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? ri : ro; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ring.holes.push(star);
    add(pose, ext(ring, t), m.cromo);
    const h = new THREE.Shape(), w0 = rb * 0.95, w1 = rb * 0.8;
    h.moveTo(rb * 0.55, -w0 / 2); h.lineTo(L - rb * 0.7, -w1 / 2); h.lineTo(L - rb * 0.7, w1 / 2); h.lineTo(rb * 0.55, w0 / 2); h.closePath();
    add(pose, ext(h, t * 0.8, 0.0009), m.cromoUsado);
    const ro2 = rb * 1.15, op = mm / 2000, a = 38 * DEG, o = new THREE.Shape();
    o.moveTo(L + ro2 * Math.cos(a), ro2 * Math.sin(a)); o.absarc(L, 0, ro2, a, Math.PI * 2 - a, false);
    o.lineTo(L + ro2 * Math.cos(a), -op); o.lineTo(L - op * 0.7, -op); o.lineTo(L - op * 0.7, op); o.lineTo(L + ro2 * Math.cos(a), op); o.closePath();
    add(pose, ext(o, t), m.cromo);
    return { largo: L };
  },

  /* Llave Allen en L: brazo corto en el tornillo y brazo largo como palanca */
  allen(m, pose, mm = 6) {
    const r = (mm / 2000) / Math.cos(30 * DEG), zs = 0.026, R = 0.006, Ll = 0.07 + mm * 0.006;
    add(pose, cylZ(r, r, zs, 6), m.pavonado, [0, 0, zs / 2]);
    const tor = new THREE.TorusGeometry(R, r, 6, 10, Math.PI / 2); tor.rotateZ(Math.PI / 2); tor.rotateX(Math.PI / 2); tor.translate(R, 0, zs);
    add(pose, tor, m.pavonado);
    add(pose, cylX(r, r, Ll, 6), m.pavonado, [R + Ll / 2, 0, zs + R]);
    return { largo: Ll };
  },

  /* Trinquete: vaso hexagonal, cabeza con selector y mango con puño de goma */
  trinquete(m, pose, mm = 12) {
    const rs = mm * 0.00072;
    add(pose, cylZ(rs, rs, 0.026, 28), m.cromo, [0, 0, 0.013]);
    add(pose, cylZ(rs * 1.04, rs * 1.04, 0.006, 28), m.cromoUsado, [0, 0, 0.021]);
    add(pose, new THREE.CircleGeometry((mm / 2000) / Math.cos(30 * DEG), 6), m.hueco, [0, 0, -0.0004], [0, Math.PI, 0]);
    const hs = new THREE.Shape(); hs.absarc(0, 0, 0.016, Math.PI * 0.35, Math.PI * 1.65, false); hs.lineTo(0.045, -0.0062); hs.lineTo(0.045, 0.0062); hs.closePath();
    add(pose, ext(hs, 0.012, 0.0012), m.cromo, [0, 0, 0.033]);
    add(pose, new THREE.BoxGeometry(0.012, 0.004, 0.003), m.cromoUsado, [-0.004, 0, 0.0405], [0, 0, 0.5]);
    const hd = new THREE.Shape(); hd.moveTo(0.04, -0.0058); hd.lineTo(0.2, -0.0052); hd.lineTo(0.2, 0.0052); hd.lineTo(0.04, 0.0058); hd.closePath();
    add(pose, ext(hd, 0.008, 0.0015), m.cromoUsado, [0, 0, 0.033]);
    add(pose, cylX(0.0098, 0.0088, 0.09, 24), m.gomaRoja, [0.165, 0, 0.033]);
    add(pose, cylX(0.0101, 0.0101, 0.008, 24), m.goma, [0.214, 0, 0.033]);
    return {};
  },

  /* Torquímetro de clic: tubo largo, ventana con escala y puño moleteado */
  torq(m, pose) {
    add(pose, cylZ(0.0094, 0.0094, 0.026, 28), m.cromo, [0, 0, 0.013]);
    add(pose, new THREE.CircleGeometry(0.0075, 6), m.hueco, [0, 0, -0.0004], [0, Math.PI, 0]);
    const hs = new THREE.Shape(); hs.absarc(0, 0, 0.017, Math.PI * 0.35, Math.PI * 1.65, false); hs.lineTo(0.05, -0.007); hs.lineTo(0.05, 0.007); hs.closePath();
    add(pose, ext(hs, 0.013, 0.0012), m.cromo, [0, 0, 0.034]);
    add(pose, cylX(0.0085, 0.0085, 0.26, 24), m.cromo, [0.17, 0, 0.034]);
    add(pose, cylX(0.0125, 0.0115, 0.1, 28), m.goma, [0.35, 0, 0.034]);
    for (let i = 0; i < 8; i++) add(pose, cylX(0.0128, 0.0128, 0.003, 24), m.negro, [0.31 + i * 0.011, 0, 0.034]);
    add(pose, cylX(0.0115, 0.0115, 0.012, 24), m.cromoUsado, [0.406, 0, 0.034]);
    /* Escala grabada (N·m) */
    const c = document.createElement("canvas"); c.width = 256; c.height = 32; const g = c.getContext("2d");
    g.fillStyle = "#e9ecef"; g.fillRect(0, 0, 256, 32); g.fillStyle = "#111"; g.font = "bold 15px system-ui"; g.textAlign = "center";
    for (let v = 10; v <= 60; v += 10) { const x = 12 + (v - 10) * 4.6; g.fillRect(x, 0, 2, 10); g.fillText(String(v), x + 1, 27); }
    for (let v = 10; v <= 60; v += 2) { const x = 12 + (v - 10) * 4.6; g.fillRect(x, 0, 1, 5); }
    g.fillStyle = "#d8321f"; g.fillRect(12 + 12 * 4.6, 0, 3, 32);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    add(pose, new THREE.PlaneGeometry(0.07, 0.009), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.4 }), [0.22, 0, 0.0428]);
    return {};
  },

  /* Destornillador de cruz con mango ergonómico de dos materiales */
  destornillador(m, pose, color = 0xd8321f) {
    add(pose, new THREE.ConeGeometry(0.0032, 0.008, 4).rotateX(-Math.PI / 2), m.pavonado, [0, 0, 0.004]);
    add(pose, cylZ(0.0028, 0.0028, 0.1, 14), m.cromo, [0, 0, 0.057]);
    const prof = [[0.0035, 0], [0.0085, 0.004], [0.0122, 0.018], [0.0112, 0.05], [0.0132, 0.078], [0.0118, 0.097], [0.006, 0.106], [0.0001, 0.107]].map(([r, y]) => new THREE.Vector2(r, y));
    const lathe = new THREE.LatheGeometry(prof, 28); lathe.rotateX(Math.PI / 2); lathe.translate(0, 0, 0.104);
    add(pose, lathe, new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(pose, new THREE.BoxGeometry(0.0042, 0.0028, 0.05), m.goma, [Math.cos(a) * 0.0117, Math.sin(a) * 0.0117, 0.152], [0, 0, a]); }
    return {};
  },

  /* Llave de cruz de cuatro bocas */
  cruz(m, pose) {
    const a = 0.13, r = 0.0075;
    add(pose, cylZ(0.0128, 0.0128, 0.026, 24), m.cromo, [0, 0, 0.013]);
    add(pose, new THREE.CircleGeometry(0.0098, 6), m.hueco, [0, 0, -0.0004], [0, Math.PI, 0]);
    add(pose, cylZ(r, r, a - 0.02, 16), m.cromoUsado, [0, 0, 0.02 + (a - 0.02) / 2]);
    add(pose, cylX(r, r, a * 2, 16), m.cromoUsado, [0, 0, a]);
    add(pose, cylZ(r, r, a, 16), m.cromoUsado, [0, 0, a * 1.5]);
    add(pose, new THREE.SphereGeometry(r * 1.5, 16, 12), m.cromo, [0, 0, a]);
    add(pose, cylX(0.0138, 0.0138, 0.026, 24), m.cromo, [a, 0, a]);
    add(pose, cylX(0.0145, 0.0145, 0.026, 24), m.cromo, [-a, 0, a]);
    add(pose, cylZ(0.0152, 0.0152, 0.026, 24), m.cromo, [0, 0, a * 2]);
    return {};
  },

  /* Llave de bujías: vaso largo con ventanas y barra en T deslizante */
  bujia(m, pose) {
    add(pose, cylZ(0.0115, 0.0115, 0.078, 28), m.cromo, [0, 0, 0.039]);
    add(pose, new THREE.CircleGeometry(0.0092, 6), m.hueco, [0, 0, -0.0004], [0, Math.PI, 0]);
    for (const s of [-1, 1]) add(pose, new THREE.BoxGeometry(0.004, 0.0012, 0.014), m.hueco, [0, s * 0.0114, 0.05]);
    add(pose, cylX(0.0055, 0.0055, 0.15, 16), m.cromoUsado, [0.02, 0, 0.083]);
    add(pose, cylX(0.0075, 0.0075, 0.03, 16), m.gomaAzul, [0.082, 0, 0.083]);
    add(pose, cylX(0.0075, 0.0075, 0.03, 16), m.gomaAzul, [-0.042, 0, 0.083]);
    return {};
  },

  /* Alicate: dos mitades que giran en el remache (se abren y cierran) */
  alicate(m, pose) {
    const piv = 0.034, halves = [];
    for (const s of [1, -1]) {
      const h = new THREE.Group(); h.position.set(0, 0, piv); pose.add(h);
      const sh = new THREE.Shape();
      const P = [[0.0004, 0], [0.0042, 0.002], [0.0082, 0.028], [0.0075, 0.038], [-0.0055, 0.058], [-0.0125, 0.165], [-0.0072, 0.168], [-0.0005, 0.058], [-0.0002, 0.034]];
      P.forEach(([x, y], i) => (i ? sh.lineTo(s * x, y) : sh.moveTo(s * x, y))); sh.closePath();
      const g = ext(sh, 0.0045, 0.0007); g.rotateX(Math.PI / 2); g.translate(0, s * 0.0024, -piv);
      add(h, g, m.cromoUsado);
      /* Puño de goma a lo largo del mango */
      cylBetween(h, new THREE.Vector3(s * -0.0085, s * 0.0024, 0.085 - piv), new THREE.Vector3(s * -0.0115, s * 0.0024, 0.163 - piv), 0.0062, m.gomaRoja, 14);
      halves.push({ g: h, s });
    }
    add(pose, new THREE.CylinderGeometry(0.0045, 0.0045, 0.0105, 16), m.cromo, [0, 0, piv]);
    return { halves };
  },

  /* Martillo: cabeza de acero y mango con puño de goma */
  martillo(m, pose) {
    add(pose, cylZ(0.0125, 0.0125, 0.068, 28), m.acero, [0, 0, 0.034]);
    add(pose, cylZ(0.0118, 0.0125, 0.004, 28), m.cromo, [0, 0, 0.002]);
    add(pose, new THREE.BoxGeometry(0.03, 0.016, 0.03), m.acero, [0.01, 0, 0.034]);
    add(pose, cylX(0.0085, 0.0095, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.7 }), [0.115, 0, 0.034]);
    add(pose, cylX(0.0125, 0.0115, 0.095, 22), m.goma, [0.245, 0, 0.034]);
    return { pivote: new THREE.Vector3(0.24, 0, 0.034) };
  },

  /* Multímetro: funda amarilla, pantalla que se actualiza, selector y dos puntas con cable */
  multi(m, root) {
    add(root, ext(roundRect(0.085, 0.16, 0.013), 0.034, 0.002), m.amarillo);
    add(root, ext(roundRect(0.068, 0.138, 0.008), 0.002, 0.0006), m.negro, [0, 0.003, 0.0175]);
    const c = document.createElement("canvas"); c.width = 160; c.height = 80;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    add(root, new THREE.PlaneGeometry(0.056, 0.028), new THREE.MeshBasicMaterial({ map: tx }), [0, 0.045, 0.0193]);
    add(root, cylZ(0.016, 0.016, 0.006, 32), m.negro, [0, -0.012, 0.021]);
    add(root, new THREE.BoxGeometry(0.003, 0.014, 0.002), m.blanco, [0, -0.005, 0.0245]);
    const jacks = [[-0.022, m.rojo], [0, m.negro], [0.022, m.negro]].map(([x, mat]) => { add(root, cylZ(0.0042, 0.0042, 0.003, 16), mat, [x, -0.056, 0.0195]); return new THREE.Vector3(x, -0.056, 0.02); });
    const puntas = [m.rojo, m.negro].map((mat, i) => {
      const p = new THREE.Group(); root.add(p);
      add(p, cylZ(0.0008, 0.0008, 0.016, 8), m.cromo, [0, 0, 0.008]);
      add(p, cylZ(0.0062, 0.0062, 0.003, 16), mat, [0, 0, 0.018]);
      add(p, cylZ(0.0045, 0.004, 0.085, 16), mat, [0, 0, 0.062]);
      p.userData.jack = jacks[i === 0 ? 0 : 1];
      return p;
    });
    const pantalla = (txt, sub) => {
      const g = c.getContext("2d");
      g.fillStyle = "#a9bba2"; g.fillRect(0, 0, 160, 80);
      g.fillStyle = "#1d2a1d"; g.font = "bold 40px 'Courier New', monospace"; g.textAlign = "right"; g.fillText(txt, 150, 52);
      g.font = "bold 14px system-ui"; g.textAlign = "left"; g.fillText(sub || "V DC", 8, 72);
      tx.needsUpdate = true;
    };
    pantalla("0.00");
    return { puntas, pantalla, cables: [] };
  },
};

/* ------------------------------------------------------------------
 *  Tornillos, tuercas y demás sujetadores
 *  Eje +Z hacia afuera; la cabeza queda sobre z = 0 y la rosca hacia -Z.
 * ------------------------------------------------------------------ */
function crearSujetador(m, tipo) {
  const g = new THREE.Group();
  const rosca = (r, l) => {
    add(g, cylZ(r, r, l, 14), m.acero, [0, 0, -l / 2]);
    for (let i = 1; i < l / 0.0025; i++) add(g, new THREE.TorusGeometry(r, 0.00045, 4, 14), m.acero, [0, 0, -i * 0.0025]);
  };
  if (tipo === "hex") {
    add(g, cylZ(0.0062, 0.0062, 0.0055, 6), m.cromoUsado, [0, 0, 0.0035]);
    add(g, cylZ(0.0078, 0.0078, 0.0013, 24), m.cromoUsado, [0, 0, 0.0006]);
    rosca(0.003, 0.022);
  } else if (tipo === "allen") {
    add(g, cylZ(0.005, 0.005, 0.006, 24), m.pavonado, [0, 0, 0.003]);
    add(g, new THREE.CircleGeometry(0.0034, 6), m.hueco, [0, 0, 0.0061]);
    rosca(0.003, 0.02);
  } else if (tipo === "cruz") {
    const cab = add(g, new THREE.SphereGeometry(0.0058, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), m.cromo);
    cab.scale.set(1, 1, 0.5);
    add(g, new THREE.BoxGeometry(0.0062, 0.0012, 0.0016), m.hueco, [0, 0, 0.0028]);
    add(g, new THREE.BoxGeometry(0.0012, 0.0062, 0.0016), m.hueco, [0, 0, 0.0028]);
    rosca(0.0024, 0.014);
  } else if (tipo === "tuerca") {
    add(g, cylZ(0.0118, 0.0118, 0.011, 6), m.cromoUsado, [0, 0, 0.0055]);
    add(g, new THREE.CircleGeometry(0.0075, 20), m.hueco, [0, 0, 0.0111]);
    add(g, cylZ(0.015, 0.015, 0.0018, 28), m.acero, [0, 0, 0.0009]);
  } else if (tipo === "bujia") {
    add(g, cylZ(0.0082, 0.0082, 0.009, 6), m.cromoUsado, [0, 0, 0.0045]);
    add(g, cylZ(0.0056, 0.0045, 0.032, 18), m.porcelana, [0, 0, 0.025]);
    for (let i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.0056, 0.0007, 6, 18), m.porcelana, [0, 0, 0.012 + i * 0.0035]);
    add(g, cylZ(0.0024, 0.0024, 0.007, 10), m.cromo, [0, 0, 0.044]);
    rosca(0.006, 0.019);
    add(g, new THREE.BoxGeometry(0.0016, 0.0016, 0.004), m.acero, [0, 0.0035, -0.021]);
  } else if (tipo === "abrazadera") {
    const t = new THREE.TorusGeometry(0.012, 0.0017, 8, 30, Math.PI * 1.8); t.rotateY(Math.PI / 2); t.rotateX(Math.PI * 0.6);
    add(g, t, m.cromoUsado, [0, 0, -0.012]);
    add(g, new THREE.BoxGeometry(0.0025, 0.003, 0.012), m.cromoUsado, [0, 0.003, 0.002]);
    add(g, new THREE.BoxGeometry(0.0025, 0.003, 0.012), m.cromoUsado, [0, -0.003, 0.002]);
  }
  g.userData.tipo = tipo;
  return g;
}

/* ------------------------------------------------------------------
 *  Movimientos de trabajo: cada uno recibe u (0..1), el sentido
 *  (+1 aflojar, -1 apretar) y devuelve el giro de la herramienta,
 *  cuánto se separa, el giro del tornillo y cuánto ha salido (0..1).
 * ------------------------------------------------------------------ */
const MOV = {
  /* Llave fija o Allen: tres arcos de 60°, se saca, vuelve y se encaja de nuevo */
  arcos: { dur: 1.6, f(u, sg) {
    const n = 3, s = Math.min(n - 0.0001, u * n), i = Math.floor(s), f = s - i;
    let ang, lift = 0, b;
    if (f < 0.6) { ang = ease(f / 0.6) * 60 * DEG; b = i * 60 * DEG + ang; }
    else { const r = (f - 0.6) / 0.4; ang = (1 - ease(r)) * 60 * DEG; lift = Math.sin(r * Math.PI) * 0.012; b = (i + 1) * 60 * DEG; }
    return { ang: ang * sg, lift, bolt: b * sg, out: b / (n * 60 * DEG), evento: f < 0.05 ? "golpe-llave-" + i : null };
  } },
  /* Trinquete: avanza 70° girando el perno y regresa haciendo clic sin girarlo */
  trinquete: { dur: 1.7, f(u, sg) {
    const n = 4, s = Math.min(n - 0.0001, u * n), i = Math.floor(s), f = s - i;
    let ang, b;
    if (f < 0.6) { ang = ease(f / 0.6) * 70 * DEG; b = i * 70 * DEG + ang; }
    else { ang = (1 - ease((f - 0.6) / 0.4)) * 70 * DEG; b = (i + 1) * 70 * DEG; }
    return { ang: ang * sg, lift: 0, bolt: b * sg, out: b / (n * 70 * DEG), evento: f >= 0.6 && f < 0.66 ? "trinquete-" + i : null };
  } },
  /* Destornillador: medias vueltas con pequeñas pausas para acomodar la muñeca */
  giro: { dur: 1.5, f(u, sg) {
    const n = 5, s = Math.min(n - 0.0001, u * n), i = Math.floor(s), f = s - i;
    const b = (i + ease(Math.min(1, f / 0.78))) * Math.PI;
    return { ang: b * sg, lift: 0, bolt: b * sg, out: b / (n * Math.PI), evento: f < 0.05 ? "giro-" + i : null };
  } },
  /* Llave de cruz: primero un tirón para despegar la tuerca y luego vueltas completas */
  vueltas: { dur: 1.7, f(u, sg) {
    let b;
    if (u < 0.18) { const k = u / 0.18; b = easeOut(k) * 25 * DEG + Math.sin(k * Math.PI) * 3 * DEG; }
    else b = 25 * DEG + ease((u - 0.18) / 0.82) * 2 * Math.PI * 2;
    return { ang: b * sg, lift: 0, bolt: b * sg, out: clamp01((b - 25 * DEG) / (4 * Math.PI)), evento: u < 0.03 ? "despegue" : null };
  } },
  /* Llave de bujías: tres medias vueltas del mango en T */
  tee: { dur: 1.5, f(u, sg) {
    const n = 3, s = Math.min(n - 0.0001, u * n), i = Math.floor(s), f = s - i;
    const b = (i + ease(Math.min(1, f / 0.8))) * Math.PI;
    return { ang: b * sg, lift: 0, bolt: b * sg, out: b / (n * Math.PI), evento: null };
  } },
  /* Torquímetro: arco lento hasta el valor y «clic» (la llave cede un poquito) */
  torque: { dur: 1.6, f(u, sg) {
    let a;
    if (u < 0.78) a = ease(u / 0.78) * 38 * DEG;
    else { const k = (u - 0.78) / 0.22; a = 38 * DEG + Math.sin(k * Math.PI * 3) * Math.exp(-k * 4) * 4 * DEG + 2 * DEG * Math.min(1, k * 5); }
    return { ang: a * sg, lift: 0, bolt: Math.min(a, 38 * DEG) * sg, out: Math.min(1, a / (38 * DEG)), evento: u >= 0.78 && u < 0.81 ? "clic" : null };
  } },
  /* Alicate: abre, aprieta la abrazadera, gira un poco y tira de ella */
  pinza: { dur: 1.6, f(u, sg) {
    let open, ang = 0, lift = 0;
    if (u < 0.2) open = ease(u / 0.2) * 0.32;
    else if (u < 0.32) open = (1 - ease((u - 0.2) / 0.12)) * 0.32;
    else if (u < 0.85) { open = 0; const k = (u - 0.32) / 0.53; ang = Math.sin(k * Math.PI * 2) * 14 * DEG; lift = ease(k) * 0.03; }
    else { open = ease((u - 0.85) / 0.15) * 0.32; lift = 0.03; }
    const out = u < 0.32 ? 0 : u < 0.85 ? ease((u - 0.32) / 0.53) : 1;
    if (sg < 0) lift = 0.03 - lift;
    return { ang, lift, open, bolt: ang, out: sg > 0 ? out : out, evento: u >= 0.3 && u < 0.33 ? "pinza" : null };
  } },
  /* Martillo: tres golpes cortos (levanta, golpea y rebota) */
  golpe: { dur: 1.5, f(u) {
    const n = 3, s = Math.min(n - 0.0001, u * n), i = Math.floor(s), f = s - i;
    let sw;
    if (f < 0.6) sw = ease(f / 0.6) * 0.75;
    else if (f < 0.72) sw = 0.75 * (1 - easeIn((f - 0.6) / 0.12));
    else sw = Math.sin((f - 0.72) / 0.28 * Math.PI) * 0.06;
    return { ang: 0, lift: 0, swing: sw, bolt: 0, out: 0, evento: f >= 0.72 && f < 0.76 ? "golpe-" + i : null };
  } },
  /* Multímetro: las puntas tocan y la pantalla mide */
  medir: { dur: 1.6, f(u) { return { ang: 0, lift: 0, bolt: 0, out: 0, medir: u, evento: u >= 0.5 && u < 0.53 ? "pitido" : null }; } },
};
const MOV_DE = { llave: "arcos", allen: "arcos", trinquete: "trinquete", torq: "torque", destornillador: "giro", cruz: "vueltas", bujia: "tee", alicate: "pinza", martillo: "golpe", multi: "medir" };
/* Cómo cuelga cada herramienta en el tablero: qué eje local mira al taller y cuál apunta hacia abajo */
const CUELGA = {
  llave: { out: [0, 0, 1], down: [1, 0, 0] }, allen: { out: [0, 1, 0], down: [1, 0, 0] }, trinquete: { out: [0, 0, 1], down: [1, 0, 0] },
  torq: { out: [0, 0, 1], down: [1, 0, 0] }, destornillador: { out: [0, 1, 0], down: [0, 0, -1] }, bujia: { out: [0, 1, 0], down: [0, 0, -1] },
  alicate: { out: [0, 1, 0], down: [0, 0, -1] }, martillo: { out: [0, 1, 0], down: [1, 0, 0] }, cruz: { out: [0, 1, 0], down: [0, 0, 1] },
  multi: { out: [0, 0, 1], down: [0, -1, 0] },
};
/* Distancia de la herramienta a la superficie cuando trabaja */
/* Herramientas que pueden trabajar varios pernos seguidos (las demás, uno solo) */
const VARIOS = new Set(["llave", "allen", "trinquete", "torq", "destornillador"]);
const SEPARA = { llave: 0.004, allen: 0.0045, trinquete: 0.0015, torq: 0.0015, destornillador: 0.0035, cruz: 0.0005, bujia: 0.0004, alicate: 0.001, martillo: 0.0015, multi: 0 };

/* ------------------------------------------------------------------
 *  Fábrica principal
 *  opts: { parent, wallZ, sonido(nombre), paso(texto|null), demo:{P,n}, plato:{x,y,z} }
 * ------------------------------------------------------------------ */
export function crearHerramientas(opts) {
  const m = materiales();
  const parent = opts.parent;
  const sonido = opts.sonido || (() => {});
  const lista = [];        // instancias de herramientas
  const meshes = [];       // mallas para detectar el puntero sobre el tablero
  const ops = [];          // operaciones en curso
  const pernos = {};       // tornillos guardados en el plato magnético, por pieza
  const enPlato = [];
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
  const WORLD_OUT = new THREE.Vector3(0, 0, -1), WORLD_DOWN = new THREE.Vector3(0, -1, 0);

  /* Orientación de colgado: R·out = hacia el taller, R·down = hacia abajo */
  function hangQuat(kind) {
    const c = CUELGA[kind], a = new THREE.Vector3(...c.out), b = new THREE.Vector3(...c.down);
    const ml = new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
    const mw = new THREE.Matrix4().makeBasis(WORLD_OUT, WORLD_DOWN, WORLD_OUT.clone().cross(WORLD_DOWN));
    return new THREE.Quaternion().setFromRotationMatrix(mw.multiply(ml.transpose()));
  }

  function registrar(kind, x, y, variante) {
    const root = new THREE.Group(), pose = new THREE.Group();
    root.add(pose); parent.add(root);
    const extra = kind === "multi" ? MODELOS.multi(m, root) : MODELOS[kind](m, pose, variante);
    root.position.set(x, y, opts.wallZ);
    root.quaternion.copy(hangQuat(kind));
    const t = { kind, root, pose, extra, info: INFO[kind], home: { p: root.position.clone(), q: root.quaternion.clone() }, busy: false };
    if (kind === "multi") {
      /* Las puntas cuelgan a los lados del multímetro */
      extra.puntas.forEach((p, i) => { p.position.set(i ? 0.058 : -0.058, -0.04, 0.012); p.rotation.set(-Math.PI / 2, 0, 0); p.userData.home = { p: p.position.clone(), q: p.quaternion.clone() }; });
      t.cableMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
      t.cableMatR = new THREE.MeshStandardMaterial({ color: 0xa8231a, roughness: 0.6 });
    }
    root.traverse((o) => { if (o.isMesh) { o.userData.herramienta = t; meshes.push(o); } });
    if (kind === "multi") actualizarCables(t);   // los cables se rehacen al moverse: no entran en la lista de mallas
    lista.push(t);
    return t;
  }

  /* Cables del multímetro: tubos curvos desde los bornes hasta las puntas */
  function actualizarCables(t) {
    const ex = t.extra;
    t.root.updateMatrixWorld(true);
    ex.cables.forEach((c) => { t.root.remove(c); c.geometry.dispose(); });
    ex.cables = ex.puntas.map((p, i) => {
      const a = p.userData.jack.clone(), b = p.localToWorld(new THREE.Vector3(0, 0, 0.105));
      t.root.worldToLocal(b);
      const mid = a.clone().lerp(b, 0.5); mid.y -= 0.07; mid.z += 0.02;
      const curve = new THREE.CatmullRomCurve3([a, a.clone().add(new THREE.Vector3(0, -0.03, 0.01)), mid, b]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0018, 6, false), i ? t.cableMat : t.cableMatR);
      t.root.add(tube); return tube;
    });
  }

  /* --- Herramientas en el tablero (posiciones sobre la pared del fondo) --- */
  [8, 10, 12, 13, 14, 17, 19].forEach((mm, i) => registrar("llave", -3.86 + i * 0.075, 2.64, mm));
  [4, 5, 6].forEach((mm, i) => registrar("allen", -3.28 + i * 0.05, 2.62, mm));
  [0xd8321f, 0x2f6fd0, 0xf2c230, 0x2a2d33].forEach((c, i) => registrar("destornillador", -3.0 + i * 0.075, 2.24, c));
  registrar("alicate", -2.62, 2.42);
  registrar("martillo", -2.42, 2.66);
  registrar("bujia", -2.07, 2.36);
  registrar("trinquete", -1.82, 2.64, 12);
  registrar("torq", -1.5, 2.68);
  registrar("cruz", -3.55, 1.84);
  registrar("multi", -2.85, 1.72);

  /* --- Plato magnético donde caen los tornillos --- */
  const plato = new THREE.Group();
  const pm = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
  const pg = new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.085, 0.018], [0.09, 0.022], [0.084, 0.02], [0.066, 0.004], [0, 0.004]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
  add(plato, pg, pm).receiveShadow = true;
  add(plato, cylZ(0.035, 0.035, 0.006, 24).rotateX(Math.PI / 2), m.negro, [0, -0.003, 0]);
  if (opts.plato) plato.position.set(opts.plato.x, opts.plato.y, opts.plato.z);
  plato.visible = false;
  opts.scene.add(plato);

  /* --- Placa de demostración sobre el banco (para ver cómo se usa cada herramienta) --- */
  if (opts.demo) {
    const d = opts.demo, base = add(parent, new THREE.BoxGeometry(0.16, 0.03, 0.12), m.acero);
    base.position.copy(d.P).addScaledVector(d.n, -0.015);
    base.receiveShadow = true;
  }

  /* ---------------------------------------------------------------
   *  Planificar una operación
   *  at = { P (punto de la superficie), n (normal hacia afuera), h (dirección sugerida del mango) }
   * --------------------------------------------------------------- */
  function libre(kind) { return lista.find((t) => t.kind === kind && !t.busy) || null; }

  function plan(kinds, modo, at, o = {}) {
    let t0 = o.delay || 0, freeAt = t0, total = t0;
    const pasos = [];
    const puestos = {};      // pernos ya colocados en este mismo plan (se repasan con la siguiente herramienta)
    kinds.forEach((kind, i) => {
      const t = libre(kind); if (!t) return;
      const mov = MOV[MOV_DE[kind]];
      const tipoPerno = INFO[kind].perno;
      const conPerno = !!tipoPerno && !o.sinPerno;
      /* Varios pernos solo con llaves y destornillador; bujía, tuerca del eje y abrazadera son uno */
      const N = conPerno && VARIOS.has(kind) ? Math.max(1, Math.min(4, o.pernos || 1)) : 1;
      const op = { t, kind, modo, at, mov, tiempo: -t0, pieza: o.pieza || null, piezaTxt: o.piezaTxt || "", demo: !!o.demo, eventos: new Set(), paso: i + 1, pasos: kinds.length, N };
      /* Orientación de trabajo: Z = normal de la superficie, X = mango (lo más hacia arriba posible) */
      const n = at.n.clone().normalize();
      const h = at.h ? at.h.clone() : new THREE.Vector3(0, 1, 0);
      h.addScaledVector(n, -h.dot(n));
      if (h.lengthSq() < 1e-6) { h.set(1, 0, 0).addScaledVector(n, -n.x); if (h.lengthSq() < 1e-6) h.set(0, 0, 1).addScaledVector(n, -n.z); }
      h.normalize();
      const y = n.clone().cross(h);
      op.q = new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(h, y, n));
      op.n = n; op.h = h; op.y = y;
      /* Dónde va cada perno. Si el simulador mandó puntos medidos sobre la pieza (at.puntos), se usan esos:
         cada perno queda apoyado en la superficie real, con la herramienta perpendicular a ella.
         Al apretar se sigue el orden en cruz (como se aprieta una tapa o una pinza de freno). */
      const r = o.radio || 0.026;
      const pts = at.puntos && at.puntos.length ? at.puntos.slice(0, N) : null;
      const n0 = N;
      const NN = pts ? pts.length : n0;
      op.N = NN;
      const base = NN === 1 ? [[0, 0]] : NN === 2 ? [[0, 1], [0, -1]] : NN === 3 ? [[0, 1], [0.87, -0.5], [-0.87, -0.5]] : [[0.71, 0.71], [-0.71, 0.71], [-0.71, -0.71], [0.71, -0.71]];
      const orden = NN === 4 && modo === "poner" ? [0, 2, 1, 3] : base.map((_, k) => k);
      const repaso = modo === "poner" && conPerno && puestos[tipoPerno] && puestos[tipoPerno].length === NN;
      op.repaso = !!repaso;
      const marco = (nn) => {                         // orientación de la herramienta sobre una superficie con normal nn
        const hh = h.clone().addScaledVector(nn, -h.dot(nn));
        if (hh.lengthSq() < 1e-6) hh.copy(y).addScaledVector(nn, -y.dot(nn));
        hh.normalize();
        const yy = nn.clone().cross(hh);
        return { n: nn, h: hh, y: yy, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hh, yy, nn)) };
      };
      op.bolts = orden.map((k) => {
        let P, f;
        if (repaso) { const ant = puestos[tipoPerno][orden.indexOf(k)]; P = ant.P.clone(); f = { n: ant.n, h: ant.h, y: ant.y, q: ant.q }; }
        else if (pts) { P = pts[k].P.clone(); f = marco(pts[k].n.clone().normalize()); }
        else { P = at.P.clone().addScaledVector(h, base[k][0] * r).addScaledVector(y, base[k][1] * r); f = { n, h, y, q: op.q }; }
        return { P, n: f.n, h: f.h, y: f.y, q: f.q, trabajo: P.clone().addScaledVector(f.n, SEPARA[kind]), previo: P.clone().addScaledVector(f.n, 0.07), perno: null };
      });
      op.P = op.bolts[0].P; op.trabajo = op.bolts[0].trabajo; op.previo = op.bolts[0].previo; op.q = op.bolts[0].q;
      /* Sujetadores: al quitar aparecen en su lugar; al poner vienen del plato; al repasar ya están puestos */
      if (conPerno) op.bolts.forEach((bo, j) => {
        if (repaso) {
          const ant = puestos[tipoPerno][j].perno;                                // la primera herramienta lo deja puesto; esta lo termina
          bo.perno = { g: ant.g, desde: ant.g.position.clone(), desdeQ: bo.q.clone(), salida: ant.salida, yaPuesto: true };
          return;
        }
        let b = null;
        if (modo === "poner" && o.pieza && pernos[o.pieza]) {                    // toma del plato un sujetador del mismo tipo
          const k = pernos[o.pieza].findIndex((g) => g.userData.tipo === tipoPerno);
          if (k >= 0) b = pernos[o.pieza].splice(k, 1)[0];
        }
        if (!b) {
          b = crearSujetador(m, tipoPerno); opts.scene.add(b);
          if (modo === "poner") {
            if (o.demo) b.position.copy(bo.P).addScaledVector(bo.h, 0.05 + j * 0.015).add(new THREE.Vector3(0, 0.006, 0));
            else b.position.copy(plato.position).add(new THREE.Vector3(Math.cos(j * 2) * 0.02, 0.02, Math.sin(j * 2) * 0.02));
            b.visible = o.demo || plato.visible;
          }
        } else { const k = enPlato.indexOf(b); if (k >= 0) enPlato.splice(k, 1); b.userData.oculto = false; }
        if (modo === "quitar") { b.position.copy(bo.P); b.quaternion.copy(bo.q); b.visible = true; }
        bo.perno = { g: b, desde: b.position.clone(), desdeQ: b.quaternion.clone(), salida: tipoPerno === "bujia" ? 0.03 : tipoPerno === "abrazadera" ? 0.03 : 0.02 };
      });
      /* Si otra herramienta del mismo plan va a repasar estos pernos (p. ej. el torquímetro), no se borran al terminar */
      if (conPerno && modo === "poner" && !repaso) {
        const sigue = kinds.slice(i + 1).some((k2) => INFO[k2].perno === tipoPerno && VARIOS.has(k2) === VARIOS.has(kind));
        if (sigue) { op.bolts.forEach((bo) => { bo.perno.conservar = true; }); puestos[tipoPerno] = op.bolts; }
      }
      /* Línea de tiempo: sale, y por cada perno se encaja, trabaja, se retira y pasa al siguiente; al final vuelve */
      const dW = op.N > 1 ? mov.dur * 0.6 : mov.dur;          // con varios pernos cada uno va un poco más rápido
      const segs = []; let s = 0;
      const push = (tipo, dur, j) => { segs.push({ tipo, dur, j, ini: s }); s += dur; };
      push("a", 0.85, 0);
      op.bolts.forEach((_, j) => { push("e", 0.22, j); push("w", dW, j); push("r", 0.2, j); if (j < op.bolts.length - 1) push("m", 0.32, j); });
      push("b", 0.85, op.bolts.length - 1);
      op.segs = segs; op.dur = s;
      t.busy = true;
      ops.push(op); pasos.push(op);
      const ultW = segs.filter((g) => g.tipo === "w").pop(), finW = t0 + ultW.ini + ultW.dur;
      if (conPerno && modo === "quitar") freeAt = Math.max(freeAt, finW + 0.15);
      if (!conPerno) freeAt = Math.max(freeAt, finW);
      total = Math.max(total, t0 + s);
      const ultR = segs.filter((g) => g.tipo === "r").pop();
      t0 = t0 + ultR.ini + ultR.dur - 0.1;   // la siguiente herramienta sale mientras la anterior se retira
    });
    return { freeAt, total, pasos: pasos.length };
  }

  /* --------------------------------------------------------------- */
  const bez = (a, c, b, k, out) => out.copy(a).multiplyScalar((1 - k) * (1 - k)).addScaledVector(c, 2 * (1 - k) * k).addScaledVector(b, k * k);
  const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _qa = new THREE.Quaternion(), _rz = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _yy = new THREE.Vector3(0, 1, 0);

  function control(a, b) {   // punto de control de la curva: por arriba del camino
    return _c.copy(a).lerp(b, 0.5).add(new THREE.Vector3(0, 0.45 + a.distanceTo(b) * 0.12, 0));
  }

  function ponerPose(op, w) {
    const t = op.t, pose = t.pose;
    pose.position.set(0, 0, 0); pose.quaternion.identity();
    if (!w) return;
    if (w.swing !== undefined && t.extra.pivote) {
      /* Martillo: gira alrededor de la muñeca (pivote en el mango) */
      _rz.setFromAxisAngle(_yy, w.swing);
      const pv = t.extra.pivote;
      pose.quaternion.copy(_rz);
      pose.position.copy(pv).sub(pv.clone().applyQuaternion(_rz));
    } else {
      _rz.setFromAxisAngle(_z, w.ang || 0);
      pose.quaternion.copy(_rz);
      pose.position.z = w.lift || 0;
    }
    if (t.extra.halves) t.extra.halves.forEach((h) => { h.g.rotation.y = -h.s * (w.open || 0); });
  }

  function textoMedida(op, u) {
    const ex = op.t.extra; if (!ex.pantalla) return;
    const fin = op.pieza && /Bateria|Regulador/.test(op.pieza) ? ["12.6", "V DC"] : op.pieza && /Bobina/.test(op.pieza) ? ["3.4", "Ω"] : ["0.2", "Ω  continuidad"];
    let txt;
    if (u < 0.3) txt = "----";
    else if (u < 0.5) txt = (parseFloat(fin[0]) * Math.random() * 1.2).toFixed(1);
    else txt = fin[0];
    if (txt !== op.ultimoTxt) { op.ultimoTxt = txt; ex.pantalla(txt, fin[1]); }
  }

  function tickOp(op, dt) {
    op.tiempo += dt;
    const T = op.tiempo, t = op.t, root = t.root;
    if (T < 0) return true;
    const sg = op.modo === "quitar" ? 1 : -1;
    const multi = t.kind === "multi";
    let w = null;
    let sgI = op.segs.findIndex((g) => T < g.ini + g.dur);
    if (sgI < 0) {                                       // terminó: vuelve a su gancho
      root.position.copy(t.home.p); root.quaternion.copy(t.home.q); ponerPose(op, null);
      if (multi) { moverPuntas(op, 0, true); t.extra.pantalla("0.00"); }
      t.busy = false;
      if (opts.paso) opts.paso(null, op);
      return false;
    }
    const sgm = op.segs[sgI], j = sgm.j, bo = op.bolts[j], u = (T - sgm.ini) / sgm.dur;
    op.P = bo.P; op.trabajo = bo.trabajo; op.previo = bo.previo; op.q = bo.q;
    if (sgm.tipo === "e" && op.avisado !== j) {        // aviso del paso (con el número de perno)
      op.avisado = j;
      if (opts.paso) opts.paso(textoPaso(t.kind, op.modo, op.piezaTxt) + (op.N > 1 ? ` · perno ${j + 1} de ${op.N}${op.modo === "poner" && op.N === 4 ? " (en cruz)" : ""}` : ""), op);
    }
    if (sgm.tipo === "a") {                              // 1. sale del tablero en curva
      const k = ease(u);
      const destino = multi ? puntoMulti(op) : bo.previo;
      bez(t.home.p, control(t.home.p, destino), destino, k, _p); root.position.copy(_p);
      root.quaternion.slerpQuaternions(t.home.q, multi ? op.qMulti : op.q, ease(seg(u, 0.1, 0.9)));
      if (multi) moverPuntas(op, ease(seg(u, 0.45, 1)) * 0.6);
    } else if (sgm.tipo === "e") {                       // 2. se encaja en el tornillo
      const k = ease(u);
      if (multi) { root.position.copy(puntoMulti(op)); root.quaternion.copy(op.qMulti); moverPuntas(op, 0.6 + 0.4 * k); }
      else { root.position.lerpVectors(bo.previo, bo.trabajo, k); root.quaternion.copy(op.q); }
    } else if (sgm.tipo === "w") {                       // 3. trabaja
      w = op.mov.f(u, sg);
      if (op.repaso && w) w = Object.assign({}, w, { out: 1 });       // el perno ya está adentro: solo se aprieta
      if (!multi) { root.position.copy(bo.trabajo); root.quaternion.copy(op.q); }
      const ev = w.evento ? w.evento + "#" + j : null;
      if (ev && !op.eventos.has(ev)) { op.eventos.add(ev); sonidoDe(op, w.evento); }
      if (multi) textoMedida(op, w.medir);
    } else if (sgm.tipo === "r") {                       // 4. se retira del perno
      const k = ease(u);
      if (multi) moverPuntas(op, 1 - k);
      else root.position.lerpVectors(bo.trabajo, bo.previo, k);
      if (!bo.fin) { bo.fin = true; if (bo.perno) soltarPerno(op, bo); }
    } else if (sgm.tipo === "m") {                       // 5. pasa al siguiente perno
      const sig = op.bolts[j + 1], k = ease(u);
      root.position.lerpVectors(bo.previo, sig.previo, k); root.position.addScaledVector(bo.n, Math.sin(k * Math.PI) * 0.02);
      root.quaternion.slerpQuaternions(bo.q, sig.q, ease(k));
    } else {                                             // 6. vuelve al tablero
      const k = ease(u);
      const desde = multi ? puntoMulti(op) : bo.previo;
      bez(desde, control(desde, t.home.p), t.home.p, k, _p); root.position.copy(_p);
      root.quaternion.slerpQuaternions(multi ? op.qMulti : op.q, t.home.q, ease(seg(k, 0.1, 0.9)));
      if (multi) moverPuntas(op, 0);
    }
    ponerPose(op, w);
    op.bolts.forEach((b, k) => moverPerno(op, b, k, T, op.segs[sgI], k === j ? w : null));
    return true;
  }

  /* El multímetro se queda frente a la pieza y solo las puntas la tocan */
  function puntoMulti(op) {
    if (!op.pm) {
      op.pm = op.P.clone().addScaledVector(op.n, 0.15).addScaledVector(op.h, 0.06);
      const z = op.n.clone(), x = op.y.clone().negate(), y = z.clone().cross(x);
      op.qMulti = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    }
    return op.pm;
  }
  function moverPuntas(op, k, casa) {
    const t = op.t, root = t.root;
    root.updateMatrixWorld(true);
    t.extra.puntas.forEach((p, i) => {
      const h = p.userData.home;
      if (casa || k <= 0) { p.position.copy(h.p); p.quaternion.copy(h.q); return; }
      const tip = op.P.clone().addScaledVector(op.y, i ? -0.012 : 0.012).addScaledVector(op.n, 0.002 + (1 - k) * 0.05);
      const local = root.worldToLocal(tip);
      const qw = new THREE.Quaternion().setFromUnitVectors(_z, op.n.clone().addScaledVector(op.h, 0.35).normalize());
      const ql = root.getWorldQuaternion(_qa).invert().multiply(qw);
      p.position.lerpVectors(h.p, local, ease(Math.min(1, k * 1.3)));
      p.quaternion.slerpQuaternions(h.q, ql, ease(Math.min(1, k * 1.3)));
    });
    if (!op.cablesT || op.tiempo - op.cablesT > 0.05 || casa) { op.cablesT = op.tiempo; actualizarCables(t); }
  }

  /* Movimiento de cada tornillo: el que se está trabajando gira y sale (o entra);
     al poner, cada uno vuela desde el plato justo antes de su turno */
  function moverPerno(op, bo, k, T, actual, w) {
    const pb = bo.perno; if (!pb || pb.suelto) return;
    const g = pb.g;
    const eK = op.segs.find((s) => s.tipo === "e" && s.j === k), wK = op.segs.find((s) => s.tipo === "w" && s.j === k);
    if (op.modo === "poner") {
      if (pb.yaPuesto) {                                 // repaso (torquímetro): ya está adentro, solo gira un poco
        g.position.copy(bo.P); g.visible = true;
        if (w) { _rz.setFromAxisAngle(_z, w.bolt); g.quaternion.copy(bo.q).multiply(_rz); }
        return;
      }
      const ini = k === 0 ? 0 : op.segs.find((s) => s.tipo === "m" && s.j === k - 1).ini, fin = eK.ini + eK.dur * 0.85;
      if (T < ini) return;                               // espera en el plato
      if (T < fin) {
        const kk = ease((T - ini) / Math.max(0.05, fin - ini)), dest = bo.P.clone().addScaledVector(bo.n, pb.salida);
        bez(pb.desde, control(pb.desde, dest), dest, kk, _p); g.position.copy(_p);
        g.quaternion.slerpQuaternions(pb.desdeQ, bo.q, kk); g.visible = true;
        return;
      }
      const enW = T >= wK.ini && T < wK.ini + wK.dur;
      const out = enW && w ? 1 - w.out : T < wK.ini ? 1 : 0;
      g.position.copy(bo.P).addScaledVector(bo.n, pb.salida * out);
      if (enW && w) { _rz.setFromAxisAngle(_z, w.bolt); g.quaternion.copy(bo.q).multiply(_rz); }
      return;
    }
    if (T < wK.ini) { g.position.copy(bo.P); g.quaternion.copy(bo.q); return; }
    if (!w) return;                                      // ya salió y espera a que la herramienta se retire
    g.position.copy(bo.P).addScaledVector(bo.n, pb.salida * w.out);
    _rz.setFromAxisAngle(_z, w.bolt); g.quaternion.copy(bo.q).multiply(_rz);
  }

  /* Al terminar cada perno: el que se quitó vuela al plato magnético; el que se puso se queda (y se desvanece) */
  function soltarPerno(op, bo) {
    const pb = bo.perno, g = pb.g; pb.suelto = true;
    if (op.modo === "quitar") {
      const i = enPlato.length;
      const dest = op.demo ? bo.P.clone().addScaledVector(op.h, 0.05).addScaledVector(op.y, 0.03).add(new THREE.Vector3(0, 0.004, 0))
        : plato.position.clone().add(new THREE.Vector3(Math.cos(i * 2.4) * 0.035 * Math.min(1, i / 2 + 0.3), 0.012 + Math.floor(i / 6) * 0.008, Math.sin(i * 2.4) * 0.035 * Math.min(1, i / 2 + 0.3)));
      const qDest = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, i * 1.3));
      vuelos.push({ g, a: g.position.clone(), qa: g.quaternion.clone(), b: dest, qb: qDest, t: 0, dur: 0.65, alFinal: () => {
        if (op.demo) { borrarLuego(g, 1.6); return; }
        enPlato.push(g); g.visible = plato.visible;
        if (op.pieza) (pernos[op.pieza] = pernos[op.pieza] || []).push(g);
        sonido("tornillo");
      } });
    } else if (!pb.conservar) {
      borrarLuego(g, 0.5);
    }
  }
  const vuelos = [], borrar = [];
  function borrarLuego(g, s) { borrar.push({ g, t: s, s }); }
  function tickVuelos(dt) {
    for (let i = vuelos.length - 1; i >= 0; i--) {
      const v = vuelos[i]; v.t += dt; const k = Math.min(1, v.t / v.dur);
      bez(v.a, _c.copy(v.a).lerp(v.b, 0.5).add(new THREE.Vector3(0, 0.25, 0)), v.b, k, _p); v.g.position.copy(_p);
      v.g.quaternion.slerpQuaternions(v.qa, v.qb, k);
      if (k >= 1) { vuelos.splice(i, 1); v.alFinal(); }
    }
    for (let i = borrar.length - 1; i >= 0; i--) {
      const b = borrar[i]; b.t -= dt; const k = Math.max(0, b.t / b.s);
      b.g.scale.setScalar(0.2 + 0.8 * k);
      if (b.t <= 0) { b.g.parent && b.g.parent.remove(b.g); borrar.splice(i, 1); }
    }
  }

  function sonidoDe(op, ev) {
    if (ev.startsWith("golpe-llave")) sonido("llave");
    else if (ev.startsWith("trinquete")) sonido("trinquete");
    else if (ev.startsWith("giro")) sonido("giro");
    else if (ev === "despegue") sonido("despegue");
    else if (ev === "clic") { sonido("clic"); if (opts.paso) opts.paso("¡Clic! Torque correcto: " + INFO.torq.medida, op, true); }
    else if (ev === "pinza") sonido("pinza");
    else if (ev.startsWith("golpe-")) sonido("golpe");
    else if (ev === "pitido") sonido("pitido");
  }

  /* --------------------------------------------------------------- */
  function tick(dt) {
    for (let i = ops.length - 1; i >= 0; i--) if (!tickOp(ops[i], dt)) ops.splice(i, 1);
    tickVuelos(dt);
  }

  /* Demostración sobre la placa del banco */
  function demo(t) {
    if (!opts.demo || t.busy) return null;
    const d = opts.demo, modo = t.kind === "torq" ? "poner" : "quitar";
    return plan([t.kind], modo, { P: d.P.clone(), n: d.n.clone(), h: new THREE.Vector3(1, 0, 0) }, { demo: true, sinPerno: t.kind === "martillo" || t.kind === "multi" });
  }

  /* Cuando una pieza vuelve a su lugar sin herramientas, sus tornillos salen del plato */
  function limpiarPernos(pieza) {
    (pernos[pieza] || []).forEach((g) => { const k = enPlato.indexOf(g); if (k >= 0) enPlato.splice(k, 1); borrarLuego(g, 0.3); });
    delete pernos[pieza];
  }
  function mostrarPlato(v) { plato.visible = v; enPlato.forEach((g) => { g.visible = v && !g.userData.oculto; }); }
  /* Esconde (o muestra) los tornillos de una pieza que están en el plato: p. ej. cuando el tapón se revisa en otro lado */
  function ocultarPernos(pieza, oculto) { (pernos[pieza] || []).forEach((g) => { g.userData.oculto = !!oculto; g.visible = plato.visible && !oculto; }); }
  const ocupado = () => ops.length > 0;

  return { lista, meshes, plan, tick, demo, limpiarPernos, mostrarPlato, ocultarPernos, ocupado, INFO, plato };
}
