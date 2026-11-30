/* ==================================================================
 *  piloto.js — El piloto de la pista de pruebas (v27)
 *
 *  Un motociclista procedural (sin modelos externos), de ~1,75 m, con
 *  traje de cuero de una pieza, guantes, botas y casco integral, sentado
 *  en postura deportiva sobre la Pulsar NS200.
 *
 *  Cómo está armado:
 *   - ANATOMÍA POR SECCIONES ("loft"): el torso y cada segmento de brazos
 *     y piernas se construyen uniendo cortes transversales (pecho, cintura,
 *     cadera; bíceps y tríceps; cuádriceps y pantorrilla…). Así el cuerpo
 *     tiene volumen de persona y no de tubo.
 *   - "cuerpo": pelvis, torso, joroba, cuello y cabeza. Se mueve entero.
 *   - Brazos y piernas: dos huesos cada uno, resueltos con cinemática
 *     inversa (IK) en cada cuadro. Cada hueso se orienta con una base
 *     completa (hacia dónde se dobla la articulación), por eso el tríceps,
 *     la rodillera o la espinillera de la bota siempre quedan donde van.
 *   - Manos: palma, pulgar y 4 dedos de 3 falanges que rodean el puño.
 *     Izquierda: índice y medio tiran del embrague. Derecha: índice y medio
 *     descansan sobre la maneta del freno y la aprietan; la muñeca gira
 *     el acelerador.
 *
 *  Lo que lo hace sentir vivo (todo en animar):
 *   - Respira (más rápido después de un esfuerzo) y el motor lo hace vibrar.
 *   - La cabeza se estabiliza: mira al vértice de la curva y mantiene los
 *     ojos casi horizontales aunque la moto se incline; a alta velocidad el
 *     viento la sacude un poco.
 *   - Curvas: se cuelga hacia dentro, abre la rodilla interior y baja el
 *     codo interior. Frenando se carga sobre los brazos y aprieta el tanque
 *     con las rodillas; acelerando se echa atrás. A alta velocidad se agacha
 *     detrás de la cúpula.
 *   - Detenido: baja el pie izquierdo al piso (la moto se apoya en él),
 *     se endereza, mira a los lados y cambia el peso de vez en cuando.
 *   - Cambios: embrague, golpe del pie en la palanca y corte de gas.
 *
 *  Medidas en metros sobre la moto: X adelante, Y arriba, Z a los lados.
 *  Mirando hacia +X, la derecha del piloto es +Z y la izquierda es -Z.
 *  La moto se inclina hacia -Z cuando incl > 0 (ver manejo.js).
 *
 *  PARA AJUSTAR: COLORES (traje, casco), POSE (puntos de agarre) y CUERPO
 *  (medidas de los cortes transversales).
 * ================================================================== */
import * as THREE from "three";

export const COLORES = {
  traje: 0x141519, panel: 0x2a2d34, acento: 0xc8141d, blanco: 0xe9e9ea,
  casco: 0xf2f2f4, visor: 0x101318, guante: 0x17181c, bota: 0x101012
};

/* Puntos de la pose (sistema de la moto), dados para el lado derecho (+Z); el izquierdo se espeja. */
const POSE = {
  cadera: new THREE.Vector3(-0.25, 0.99, 0),          // centro de la pelvis (origen del "cuerpo")
  hombro: new THREE.Vector3(0.065, 1.33, 0.175),
  cuello: new THREE.Vector3(0.12, 1.39, 0),
  articCadera: new THREE.Vector3(-0.22, 0.965, 0.112),
  puño: new THREE.Vector3(0.31, 1.035, 0.33),          // centro del puño del manubrio
  tobillo: new THREE.Vector3(-0.1, 0.37, 0.205),       // sobre el posapiés
  pieSuelo: new THREE.Vector3(-0.13, 0, -0.43),        // dónde apoya el pie izquierdo al detenerse (y = piso)
  polCodo: new THREE.Vector3(-0.2, -1, 0.9),           // hacia dónde se doblan los codos (abajo y afuera)
  polRodilla: new THREE.Vector3(1, 0.15, 0.32)         // las rodillas apuntan adelante y abrazan el tanque
};
const LARGO = { brazo: 0.255, antebrazo: 0.24, muslo: 0.43, pierna: 0.47 };
/* Muñeca respecto al centro del puño (mano derecha; en la izquierda se espeja Z) */
const MUÑECA = new THREE.Vector3(-0.048, 0.015, -0.012);

/* ---------------- Cortes transversales del cuerpo ----------------
   Cada estación: p = punto del eje · f = hacia el frente · b = hacia atrás
   w = medio ancho · e = forma (2 = elipse, más = más cuadrado). */
const CUERPO = {
  torso: [      // coordenadas del "cuerpo" (origen en la pelvis)
    { p: [-0.035, -0.07, 0], f: 0.085, b: 0.1, w: 0.118, e: 2.4 },
    { p: [-0.012, 0.02, 0], f: 0.1, b: 0.115, w: 0.146, e: 2.5 },
    { p: [0.06, 0.13, 0], f: 0.095, b: 0.092, w: 0.148, e: 2.3 },      // cintura
    { p: [0.15, 0.225, 0], f: 0.112, b: 0.1, w: 0.163, e: 2.4 },       // costillas
    { p: [0.235, 0.3, 0], f: 0.128, b: 0.108, w: 0.188, e: 2.6 },      // pecho
    { p: [0.3, 0.352, 0], f: 0.105, b: 0.104, w: 0.2, e: 3.1 },        // hombros
    { p: [0.345, 0.385, 0], f: 0.07, b: 0.075, w: 0.115, e: 2.2 },     // trapecios
    { p: [0.37, 0.405, 0], f: 0.052, b: 0.058, w: 0.062, e: 2 }        // base del cuello
  ],
  brazo: [      // a lo largo del hueso; f = lado del codo (tríceps), b = bíceps
    { y: 0, f: 0.056, b: 0.056, w: 0.058 },
    { y: 0.06, f: 0.052, b: 0.05, w: 0.052 },
    { y: 0.13, f: 0.054, b: 0.05, w: 0.046 },
    { y: 0.205, f: 0.044, b: 0.04, w: 0.042 },
    { y: 0.255, f: 0.043, b: 0.034, w: 0.04 }
  ],
  antebrazo: [
    { y: 0, f: 0.043, b: 0.038, w: 0.042 },
    { y: 0.065, f: 0.044, b: 0.044, w: 0.049 },
    { y: 0.15, f: 0.034, b: 0.032, w: 0.04 },
    { y: 0.24, f: 0.022, b: 0.022, w: 0.034 }
  ],
  muslo: [      // f = frente (cuádriceps), b = isquiotibiales
    { y: 0, f: 0.078, b: 0.095, w: 0.082 },
    { y: 0.1, f: 0.09, b: 0.088, w: 0.086 },
    { y: 0.24, f: 0.088, b: 0.074, w: 0.076 },
    { y: 0.37, f: 0.066, b: 0.058, w: 0.063 },
    { y: 0.43, f: 0.06, b: 0.05, w: 0.056 }
  ],
  pierna: [     // f = espinilla, b = pantorrilla
    { y: 0, f: 0.056, b: 0.05, w: 0.054 },
    { y: 0.1, f: 0.05, b: 0.074, w: 0.056 },
    { y: 0.2, f: 0.046, b: 0.068, w: 0.051 },
    { y: 0.34, f: 0.039, b: 0.046, w: 0.041 },
    { y: 0.47, f: 0.035, b: 0.034, w: 0.036 }
  ]
};

/* ---------------- Utilidades de geometría ---------------- */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const EJE_Y = V(0, 1, 0), EJE_Z = V(0, 0, 1);
const cr = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); };

/** Une cortes transversales a lo largo de un eje (Catmull-Rom) y cierra los extremos con cúpulas.
    est: [{ p:[x,y,z] (o y para un eje recto en +Y), f, b, w, wi?, e?, df?, dl? }]
    lateral: dirección de "w" (por defecto Z). El frente es tangente × lateral. */
function loft(est, { seg = 32, sub = 5, tapas = [0.85, 0.85], lateral = EJE_Z } = {}) {
  const E = est.map((s) => ({ ...s, p: Array.isArray(s.p) ? V(...s.p) : V(0, s.y, 0), e: s.e || 2.2, wi: s.wi ?? s.w, df: s.df || 0, dl: s.dl || 0 }));
  const n = E.length, anillos = [];
  const at = (i) => E[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < sub; k++) {
      const t = k / sub, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const P = V(cr(a.p.x, b.p.x, c.p.x, d.p.x, t), cr(a.p.y, b.p.y, c.p.y, d.p.y, t), cr(a.p.z, b.p.z, c.p.z, d.p.z, t));
      const q = {}; for (const key of ["f", "b", "w", "wi", "e", "df", "dl"]) q[key] = Math.max(key === "df" || key === "dl" ? -1 : 0.001, cr(a[key], b[key], c[key], d[key], t));
      anillos.push({ P, ...q, v: (i + t) / (n - 1) });
    }
  }
  anillos.push({ P: E[n - 1].p.clone(), ...E[n - 1], v: 1 });
  /* Marcos: tangente, lateral y frente */
  anillos.forEach((r, i) => {
    const A = anillos[Math.max(0, i - 1)].P, B = anillos[Math.min(anillos.length - 1, i + 1)].P;
    r.T = V().subVectors(B, A).normalize();
    r.L = lateral.clone().addScaledVector(r.T, -lateral.dot(r.T)).normalize();
    r.F = V().crossVectors(r.T, r.L).normalize();
  });
  /* Cúpulas: anillos extra que se cierran más allá de cada extremo */
  const cupula = (r, signo, factor) => {
    const R = factor * Math.min(r.f + r.b, r.w + r.wi) / 2, out = [];
    for (let k = 1; k <= 4; k++) {
      const a = (k / 4) * Math.PI / 2, s = Math.max(0.02, Math.cos(a));
      out.push({ ...r, P: r.P.clone().addScaledVector(r.T, signo * R * Math.sin(a)), f: r.f * s, b: r.b * s, w: r.w * s, wi: r.wi * s, v: r.v + signo * 0.02 * k });
    }
    return out;
  };
  const lista = [...(tapas[0] ? cupula(anillos[0], -1, tapas[0]).reverse() : []), ...anillos, ...(tapas[1] ? cupula(anillos[anillos.length - 1], 1, tapas[1]) : [])];
  const pos = [], uv = [], idx = [];
  lista.forEach((r) => {
    for (let k = 0; k <= seg; k++) {
      const th = (k / seg) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), ex = 2 / r.e;
      const x = (c >= 0 ? r.f : r.b) * Math.sign(c) * Math.pow(Math.abs(c), ex) + r.df;
      const z = (s >= 0 ? r.w : r.wi) * Math.sign(s) * Math.pow(Math.abs(s), ex) + r.dl;
      pos.push(r.P.x + r.F.x * x + r.L.x * z, r.P.y + r.F.y * x + r.L.y * z, r.P.z + r.F.z * x + r.L.z * z);
      uv.push(k / seg, Math.min(1, Math.max(0, r.v)));
    }
  });
  const fila = seg + 1;
  for (let i = 0; i < lista.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * fila + k, b = a + fila;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  /* Costura: promediar las normales del primer y último vértice de cada anillo */
  const nn = g.attributes.normal.array;
  for (let i = 0; i < lista.length; i++) {
    const a = i * fila * 3, b = (i * fila + seg) * 3;
    for (let j = 0; j < 3; j++) { const m = (nn[a + j] + nn[b + j]) / 2; nn[a + j] = nn[b + j] = m; }
  }
  return g;
}

/* Elipsoide orientado por una base (X, Y, Z) */
function orientarBase(obj, X, Y, Z) { obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); }

/* ---------------- Texturas pintadas en canvas ---------------- */
function lienzo(w, h, pintar) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; pintar(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/* Traje: u = vuelta alrededor del eje (0 = frente, 0,25 = lado, 0,5 = espalda), v = a lo largo */
function texturaTorso() {
  return lienzo(512, 512, (g, W, H) => {
    g.fillStyle = "#17181c"; g.fillRect(0, 0, W, H);
    const banda = (u, ancho, color) => { g.fillStyle = color; g.fillRect(u * W - ancho / 2, 0, ancho, H); };
    for (const u of [0.25, 0.75]) { banda(u, 58, "#c8141d"); banda(u - 0.068, 6, "#e9e9ea"); banda(u + 0.068, 6, "#e9e9ea"); }
    g.fillStyle = "#2b2e35"; g.fillRect(0.4 * W, 0.16 * H, 0.2 * W, 0.62 * H);                    // panel de la espalda
    g.fillStyle = "rgba(0,0,0,.55)"; for (let y = 0.18 * H; y < 0.76 * H; y += 7) for (let x = 0.415 * W; x < 0.585 * W; x += 7) { g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }
    g.fillStyle = "#24272d"; g.fillRect(0, 0.2 * H, 0.08 * W, 0.5 * H); g.fillRect(0.92 * W, 0.2 * H, 0.08 * W, 0.5 * H);    // panel del pecho
    g.fillStyle = "#3a3d44"; for (let y = 0.62 * H; y < 0.8 * H; y += 9) { g.fillRect(0.12 * W, y, 0.07 * W, 3); g.fillRect(0.81 * W, y, 0.07 * W, 3); }   // acordeón de la cintura
    g.strokeStyle = "rgba(255,255,255,.08)"; g.setLineDash([4, 4]); g.lineWidth = 1.5;
    [0.09, 0.19, 0.31, 0.4, 0.6, 0.69, 0.81, 0.91].forEach((u) => { g.beginPath(); g.moveTo(u * W, 0); g.lineTo(u * W, H); g.stroke(); });
    g.beginPath(); g.moveTo(0, 0.86 * H); g.lineTo(W, 0.86 * H); g.stroke();
    g.setLineDash([]); g.fillStyle = "#e9e9ea"; g.font = "bold 34px Arial"; g.textAlign = "center";
    g.save(); g.translate(0.5 * W, 0.86 * H - 30); g.scale(-1, 1); g.fillText("DER", 0, 0); g.restore();   // en la espalda (espejado: así se lee desde atrás)
    g.fillStyle = "#b8bcc4"; g.fillRect(0, 0.2 * H, 2, 0.6 * H); g.fillRect(W - 2, 0.2 * H, 2, 0.6 * H);     // cremallera del frente (u = 0)
  });
}
function texturaExtremidad() {
  return lienzo(256, 256, (g, W, H) => {
    g.fillStyle = "#17181c"; g.fillRect(0, 0, W, H);
    for (const u of [0.25, 0.75]) { g.fillStyle = "#c8141d"; g.fillRect(u * W - 14, 0, 28, H); g.fillStyle = "#e9e9ea"; g.fillRect(u * W - 19, 0, 3, H); g.fillRect(u * W + 16, 0, 3, H); }
    g.strokeStyle = "rgba(255,255,255,.07)"; g.setLineDash([3, 3]); [0.12, 0.38, 0.62, 0.88].forEach((u) => { g.beginPath(); g.moveTo(u * W, 0); g.lineTo(u * W, H); g.stroke(); });
  });
}
/* Grano del cuero (relieve) */
function texturaGrano() {
  const t = lienzo(128, 128, (g, W, H) => {
    const img = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const v = 118 + Math.random() * 30; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  });
  t.colorSpace = ""; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
}
/* Casco: mapa equirectangular de la esfera (u = 0,5 es el frente) */
function texturaCasco() {
  return lienzo(1024, 512, (g, W, H) => {
    g.fillStyle = "#f2f2f4"; g.fillRect(0, 0, W, H);
    /* Franja roja central de adelante hacia atrás, con filetes negros */
    for (const u of [0, 0.5, 1]) {
      g.fillStyle = "#c8141d"; g.fillRect(u * W - 34, 0, 68, H * 0.62);
      g.fillStyle = "#111"; g.fillRect(u * W - 44, 0, 6, H * 0.62); g.fillRect(u * W + 38, 0, 6, H * 0.62);
    }
    /* Laterales: flecha negra y gris, y el nombre */
    for (const [u, dir] of [[0.25, 1], [0.75, -1]]) {
      g.save(); g.translate(u * W, H * 0.6);
      g.fillStyle = "#16171b"; g.beginPath(); g.moveTo(-150 * dir, 40); g.lineTo(120 * dir, -25); g.lineTo(150 * dir, 15); g.lineTo(-120 * dir, 80); g.closePath(); g.fill();
      g.fillStyle = "#8b9099"; g.beginPath(); g.moveTo(-150 * dir, 88); g.lineTo(110 * dir, 30); g.lineTo(118 * dir, 46); g.lineTo(-140 * dir, 104); g.closePath(); g.fill();
      g.fillStyle = "#c8141d"; g.font = "italic 900 60px Arial"; g.textAlign = "center"; g.fillText("DER", 0, -40);
      g.restore();
    }
    g.fillStyle = "#16171b"; g.fillRect(0, H * 0.8, W, H * 0.2);                 // borde inferior
  });
}

/* ================================================================== */
export function crearPiloto() {
  const g = new THREE.Group(); g.name = "Piloto";
  const C = COLORES;
  const grano = texturaGrano();
  const cuero = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0.04, clearcoat: 0.35, clearcoatRoughness: 0.45, bumpMap: grano, bumpScale: 0.35, ...o });
  const M = {
    torso: cuero({ map: texturaTorso() }),
    extremidad: cuero({ map: texturaExtremidad() }),
    cuero: cuero({ color: C.traje }),
    panel: cuero({ color: C.panel, roughness: 0.75, clearcoat: 0 }),
    acento: cuero({ color: C.acento, roughness: 0.4 }),
    blanco: cuero({ color: C.blanco, roughness: 0.45 }),
    protec: new THREE.MeshStandardMaterial({ color: 0x2f323a, roughness: 0.3, metalness: 0.3 }),                    // coderas y hombreras rígidas
    deslizador: new THREE.MeshStandardMaterial({ color: 0xd9dbe0, roughness: 0.35, metalness: 0.05 }),            // deslizadores de rodilla y codo
    casco: new THREE.MeshPhysicalMaterial({ map: texturaCasco(), roughness: 0.2, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05 }),
    visor: new THREE.MeshPhysicalMaterial({ color: C.visor, roughness: 0.04, metalness: 1, envMapIntensity: 1.8, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [220, 520] }),
    goma: new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9 }),
    tela: new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.95 }),
    guante: cuero({ color: C.guante, roughness: 0.55, clearcoat: 0.2 }),
    carbono: new THREE.MeshPhysicalMaterial({ color: 0x23262c, roughness: 0.25, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 }),
    bota: cuero({ color: C.bota, roughness: 0.38, clearcoat: 0.5 }),
    suela: new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb7bbc2, roughness: 0.25, metalness: 0.9 })
  };
  const malla = (geo, mat, padre = g, nombre = "Piloto") => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.name = nombre; padre.add(m); return m; };
  const esfera = (r = 1, seg = 22) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7));
  const capsula = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  /* Protección rígida: una cúpula aplanada que se apoya sobre la superficie (normal = hacia afuera, largo = a lo largo) */
  const CUPULA = new THREE.SphereGeometry(1, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const concha = (padre, mat, pos, normal, largo, medioLargo, grosor, medioAncho) => {
    const m = malla(CUPULA, mat, padre); m.position.copy(pos);
    const n = normal.clone().normalize(), l = largo.clone().addScaledVector(n, -largo.dot(n)).normalize();
    orientarBase(m, l, n, V().crossVectors(l, n)); m.scale.set(medioLargo, grosor, medioAncho); return m;
  };

  /* ======================= CUERPO (se mueve entero) ======================= */
  const cuerpo = new THREE.Group(); cuerpo.name = "Piloto_Cuerpo"; cuerpo.position.copy(POSE.cadera); g.add(cuerpo);
  const L = (v) => v.clone().sub(POSE.cadera);                       // punto de la moto → coordenadas del cuerpo
  const torso = malla(loft(CUERPO.torso, { seg: 48, sub: 6, tapas: [0.9, 0] }), M.torso, cuerpo, "Piloto_Torso");
  {
    /* Joroba aerodinámica sobre la espalda, con franja roja */
    const est = CUERPO.torso, P = V(...est[5].p), T = V(...est[6].p).sub(V(...est[4].p)).normalize(), Fr = V().crossVectors(T, EJE_Z).normalize(), Atras = Fr.clone().negate();
    const jor = malla(esfera(1, 28), M.cuero, cuerpo); jor.position.copy(P).addScaledVector(Atras, 0.085).addScaledVector(T, -0.07); jor.scale.set(0.2, 0.07, 0.1);
    orientarBase(jor, T, Atras, EJE_Z);
    const fr = malla(esfera(1, 24), M.acento, cuerpo); fr.position.copy(jor.position).addScaledVector(Atras, 0.012); fr.scale.set(0.19, 0.067, 0.03); fr.quaternion.copy(jor.quaternion);
    /* Hombreras rígidas con ventilación */
    for (const s of [1, -1]) {
      const h = L(V(POSE.hombro.x, POSE.hombro.y + 0.012, POSE.hombro.z * s));
      const n = V(0.05, 0.5, 0.86 * s);
      concha(cuerpo, M.protec, h.clone().addScaledVector(n.clone().normalize(), 0.03), n, V(0.75, -0.35, 0), 0.075, 0.03, 0.06);
      concha(cuerpo, M.acento, h.clone().addScaledVector(n.clone().normalize(), 0.052), n, V(0.75, -0.35, 0), 0.05, 0.012, 0.03);
    }
    /* Cuello alto de la chaqueta y cinturón */
    const cue = malla(new THREE.TorusGeometry(0.06, 0.016, 10, 28), M.panel, cuerpo); cue.position.copy(V(...CUERPO.torso[7].p)).add(V(-0.012, -0.01, 0));
    cue.quaternion.setFromUnitVectors(EJE_Z, V(...CUERPO.torso[7].p).sub(V(...CUERPO.torso[6].p)).normalize());
  }

  /* ======================= CABEZA: casco integral ======================= */
  const cabeza = new THREE.Group(); cabeza.name = "Piloto_Cabeza"; cabeza.position.copy(L(POSE.cuello)); cuerpo.add(cabeza);
  const giro = new THREE.Group(); giro.name = "Piloto_Mirada"; cabeza.add(giro);      // miradas a los lados (la cámara en primera persona no las sigue)
  const piezasCasco = [];
  {
    /* Cuello con pasamontañas: va con la cabeza */
    malla(loft([{ y: -0.06, f: 0.05, b: 0.055, w: 0.055 }, { y: 0.02, f: 0.048, b: 0.05, w: 0.052 }, { y: 0.07, f: 0.05, b: 0.05, w: 0.055 }], { seg: 20, sub: 3, tapas: [0, 0.6] }), M.tela, giro).rotation.z = -0.55;
    const casco = new THREE.Group(); casco.position.set(0.085, 0.07, 0); casco.rotation.z = -0.32; giro.add(casco);
    const cas = (geo, mat) => { const m = malla(geo, mat, casco, "Casco"); piezasCasco.push(m); return m; };
    /* Forma del casco: esfera deformada (atrás más llena, mentonera al frente, abertura plana abajo) */
    const forma = (d) => {
      const ax = d.x > 0 ? 0.148 : 0.156, ay = d.y > 0 ? 0.148 : 0.13, az = 0.128;
      let r = 1 / Math.sqrt((d.x / ax) ** 2 + (d.y / ay) ** 2 + (d.z / az) ** 2);
      const ss = THREE.MathUtils.smoothstep;
      r *= 1 + 0.12 * ss(d.x, 0.25, 0.85) * ss(-d.y, 0.05, 0.6);                 // mentonera
      r *= 1 + 0.07 * ss(-d.x, 0.35, 0.95) * ss(d.y, -0.15, 0.45);              // cola aerodinámica
      return r;
    };
    const deformar = (geo, extra = 1) => {
      const p = geo.attributes.position, d = V();
      for (let i = 0; i < p.count; i++) {
        d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
        const r = forma(d) * extra; let y = d.y * r;
        if (d.y < -0.55) y = Math.max(y, -0.112 * extra);                       // abertura del cuello
        p.setXYZ(i, d.x * r, y, d.z * r);
      }
      geo.computeVertexNormals(); return geo;
    };
    cas(deformar(new THREE.SphereGeometry(1, 64, 44)), M.casco);
    /* Ventana del visor: marco de goma y visor iridiscente encima */
    const ventana = (extra, dPhi, dTh) => new THREE.SphereGeometry(1, 48, 16, Math.PI - 1.02 - dPhi, 2.04 + 2 * dPhi, 1.12 - dTh, 0.56 + 2 * dTh);
    cas(deformar(ventana(1.006, 0.05, 0.035), 1.006), M.goma);
    const visor = cas(deformar(ventana(1.016, 0, 0), 1.016), M.visor); visor.name = "Casco_Visor";
    /* Pivotes del visor, ventilaciones, alerón y collarín */
    for (const s of [1, -1]) {
      const d = V(-Math.cos(Math.PI + s * 1.04) * Math.sin(1.42), Math.cos(1.42), Math.sin(Math.PI + s * 1.04) * Math.sin(1.42)).normalize();
      const pv = cas(new THREE.CylinderGeometry(0.015, 0.017, 0.006, 20), M.carbono); pv.position.copy(d).multiplyScalar(forma(d) + 0.002); pv.quaternion.setFromUnitVectors(EJE_Y, d);
    }
    { const d = V(0.86, -0.5, 0).normalize(); concha(casco, M.goma, d.clone().multiplyScalar(forma(d) - 0.004), d, V(0, 0, 1), 0.026, 0.01, 0.018); piezasCasco.push(casco.children[casco.children.length - 1]); }
    for (const z of [-0.1, 0.1]) { const d = V(0.42, 0.9, z).normalize(); concha(casco, M.carbono, d.clone().multiplyScalar(forma(d) - 0.004), d, V(1, -0.4, 0), 0.022, 0.006, 0.009); piezasCasco.push(casco.children[casco.children.length - 1]); }
    { const d = V(-0.8, 0.58, 0).normalize(); concha(casco, M.carbono, d.clone().multiplyScalar(forma(d) - 0.006), d, V(-0.6, -0.8, 0), 0.06, 0.016, 0.07); piezasCasco.push(casco.children[casco.children.length - 1]); }
    const coll = cas(new THREE.TorusGeometry(0.095, 0.02, 10, 36), M.goma); coll.position.set(-0.01, -0.108, 0); coll.rotation.x = Math.PI / 2; coll.scale.set(1.15, 1, 1);
  }

  /* ======================= BRAZOS Y PIERNAS (IK) ======================= */
  /* Cada segmento es un grupo orientado con una base: Y a lo largo del hueso y X hacia el lado
     de afuera de la articulación (codo, rodilla). Las piezas van dentro del grupo. */
  const segmento = (perfil, mat, largo, tapas = [0.7, 0.7]) => {
    const grupo = new THREE.Group(); g.add(grupo);
    malla(loft(perfil, { seg: 32, sub: 5, tapas }), mat, grupo);
    grupo.userData.largo = largo; return grupo;
  };
  const brazos = [1, -1].map((s) => {
    const a = segmento(CUERPO.brazo, M.extremidad, LARGO.brazo), b = segmento(CUERPO.antebrazo, M.extremidad, LARGO.antebrazo, [0.7, 0]);
    /* Codera rígida con deslizador y puño (manguito) del guante */
    concha(b, M.protec, V(0.03, 0.035, 0), V(1, 0, 0), EJE_Y, 0.052, 0.02, 0.035);
    concha(b, M.panel, V(0.048, 0.028, 0), V(1, 0, 0), EJE_Y, 0.022, 0.007, 0.018);
    malla(loft([{ y: 0.16, f: 0.036, b: 0.034, w: 0.044 }, { y: 0.21, f: 0.032, b: 0.03, w: 0.043 }, { y: 0.252, f: 0.03, b: 0.03, w: 0.041 }], { seg: 24, sub: 3, tapas: [0, 0] }), M.guante, b);
    concha(b, M.acento, V(0.031, 0.205, 0), V(1, 0, 0), EJE_Y, 0.011, 0.005, 0.028);
    return { s, a, b, l1: LARGO.brazo, l2: LARGO.antebrazo, raiz: V(), fin: V(), medio: V(), polo: V() };
  });
  const piernas = [1, -1].map((s) => {
    const a = segmento(CUERPO.muslo, M.extremidad, LARGO.muslo), b = segmento(CUERPO.pierna, M.extremidad, LARGO.pierna, [0.7, 0]);
    /* Rodillera y panel de acordeón detrás de la rodilla */
    const rod = concha(a, M.protec, V(0.045, 0.42, 0), V(1, 0, 0), EJE_Y, 0.075, 0.03, 0.055);
    for (let k = 0; k < 4; k++) { const ac = malla(new THREE.TorusGeometry(1, 0.08, 6, 24, Math.PI), M.panel, a); ac.position.set(-0.02, 0.37 + k * 0.022, 0); ac.rotation.set(Math.PI / 2, 0, Math.PI / 2); ac.scale.set(0.052, 0.052, 0.05); }
    /* Bota: caña hasta media pantorrilla, espinillera, hebillas */
    malla(loft([{ y: 0.21, f: 0.058, b: 0.078, w: 0.062 }, { y: 0.3, f: 0.052, b: 0.064, w: 0.056 }, { y: 0.4, f: 0.05, b: 0.054, w: 0.054 }, { y: 0.49, f: 0.056, b: 0.054, w: 0.056 }], { seg: 28, sub: 4, tapas: [0, 0] }), M.bota, b);
    concha(b, M.carbono, V(0.04, 0.34, 0), V(1, 0, 0), EJE_Y, 0.11, 0.022, 0.042);
    const bordeCaña = malla(new THREE.TorusGeometry(1, 0.008, 8, 30), M.panel, b); bordeCaña.position.set(-0.004, 0.212, 0); bordeCaña.scale.set(0.068, 0.064, 1); bordeCaña.rotation.x = Math.PI / 2;
    for (const y of [0.29, 0.37]) { const h = malla(new THREE.TorusGeometry(1, 0.006, 6, 30), M.metal, b); h.position.set(-0.002, y, 0); h.scale.set(0.06, 0.059, 1); h.rotation.x = Math.PI / 2; }
    return { s, a, b, l1: LARGO.muslo, l2: LARGO.pierna, raiz: V(), fin: V(), medio: V(), polo: V(), rod };
  });
  /* Deslizadores de rodilla (por fuera de la rodilla, se calculan cada cuadro) */
  piernas.forEach((p) => { p.desl = malla(CUPULA, M.deslizador); p.desl.scale.set(0.05, 0.016, 0.034); });

  /* ======================= MANOS (guantes) ======================= */
  /* Ángulos de cada falange en el plano del puño (grados, 0 = adelante, negativo = hacia abajo) */
  const AGARRE = [-42, -118, -168], EN_MANETA = [-10, -40, -85], MANETA_APRETADA = [-24, -78, -130];
  const LFAL = [0.04, 0.026, 0.02], RFAL = [0.0098, 0.0092, 0.0086];
  const manos = [1, -1].map((s) => {
    const mano = new THREE.Group(); mano.position.copy(POSE.puño).setZ(POSE.puño.z * s); g.add(mano);
    const palma = malla(esfera(1, 20), M.guante, mano); palma.position.set(-0.026, 0.02, 0); palma.scale.set(0.034, 0.017, 0.044); palma.rotation.z = 0.26;
    const nud = malla(esfera(1, 18), M.carbono, mano); nud.position.set(-0.008, 0.036, 0); nud.scale.set(0.017, 0.008, 0.04); nud.rotation.z = 0.15;
    const dorso = malla(esfera(1, 16), M.acento, mano); dorso.position.set(-0.03, 0.034, 0); dorso.scale.set(0.016, 0.005, 0.026); dorso.rotation.z = 0.26;
    const dedos = [-0.027, -0.009, 0.009, 0.025].map((z, i) => ({
      z: z * s, i, f: LFAL.map((l, k) => malla(capsula(RFAL[k] * (i === 3 ? 0.88 : 1), l * (i === 3 ? 0.82 : i === 0 ? 0.96 : 1)), M.guante, mano)),
      ang: AGARRE.slice()
    }));
    /* Pulgar: rodea el puño por abajo, del lado de adentro */
    const pul = [malla(capsula(0.0105, 0.032), M.guante, mano), malla(capsula(0.0095, 0.022), M.guante, mano)];
    const zp = -0.036 * s, pp = [V(-0.028, -0.012, zp), V(0, -0.027, zp + 0.004 * s), V(0.022, -0.022, zp + 0.008 * s)];
    pul.forEach((m, k) => { m.position.addVectors(pp[k], pp[k + 1]).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(EJE_Y, V().subVectors(pp[k + 1], pp[k]).normalize()); });
    return { s, mano, dedos };
  });
  const colocarDedo = (d) => {
    const p = V(-0.004, 0.027, d.z), dir = V();
    d.f.forEach((m, k) => {
      const a = THREE.MathUtils.degToRad(d.ang[k]), l = LFAL[k] * (d.i === 3 ? 0.82 : d.i === 0 ? 0.96 : 1);
      dir.set(Math.cos(a), Math.sin(a), 0);
      m.position.copy(p).addScaledVector(dir, l / 2); m.rotation.set(0, 0, a - Math.PI / 2);
      p.addScaledVector(dir, l);
    });
  };

  /* ======================= BOTAS ======================= */
  const pies = [1, -1].map((s) => {
    const pie = new THREE.Group(); pie.position.copy(POSE.tobillo).setZ(POSE.tobillo.z * s); g.add(pie);
    /* Pie: de talón a punta (corte: f = hacia abajo, b = hacia arriba) */
    malla(loft([
      { p: [-0.075, -0.03, 0], f: 0.05, b: 0.035, w: 0.042 },
      { p: [-0.03, -0.02, 0], f: 0.062, b: 0.055, w: 0.047 },
      { p: [0.04, -0.035, 0], f: 0.05, b: 0.035, w: 0.05 },
      { p: [0.11, -0.05, 0], f: 0.036, b: 0.024, w: 0.048 },
      { p: [0.175, -0.058, 0], f: 0.028, b: 0.016, w: 0.04 }
    ], { seg: 28, sub: 4, tapas: [0.8, 0.9], lateral: EJE_Z }), M.bota, pie);
    const suela = malla(new THREE.BoxGeometry(0.27, 0.014, 0.088), M.suela, pie); suela.position.set(0.05, -0.088, 0); suela.rotation.z = -0.05;
    const tacon = malla(new THREE.BoxGeometry(0.065, 0.024, 0.08), M.suela, pie); tacon.position.set(-0.05, -0.096, 0);
    const punta = malla(esfera(1, 16), M.deslizador, pie); punta.position.set(0.13, -0.075, 0.038 * s); punta.scale.set(0.04, 0.016, 0.01);
    const talon = malla(esfera(1, 18), M.carbono, pie); talon.position.set(-0.045, -0.02, 0.046 * s); talon.scale.set(0.035, 0.035, 0.008);
    const tob = malla(esfera(1, 16), M.acento, pie); tob.position.set(0, 0.0, 0.05 * s); tob.scale.set(0.022, 0.022, 0.008);
    return { s, pie };
  });

  /* ---------- IK de dos huesos: raíz, objetivo, largos y polo → codo/rodilla ---------- */
  const tmp = V(), dir = V(), pd = V(), X = V(), Yd = V(), Z = V();
  function orientar(grupo, desde, hacia, polo) {
    Yd.subVectors(hacia, desde).normalize();
    X.copy(polo).addScaledVector(Yd, -polo.dot(Yd)).normalize();
    Z.crossVectors(X, Yd).normalize();
    grupo.position.copy(desde); orientarBase(grupo, X, Yd, Z);
  }
  function resolver(e) {
    dir.subVectors(e.fin, e.raiz); let d = dir.length(); dir.divideScalar(d || 1);
    d = THREE.MathUtils.clamp(d, Math.abs(e.l1 - e.l2) + 1e-3, e.l1 + e.l2 - 1e-3);
    const a = (e.l1 * e.l1 - e.l2 * e.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, e.l1 * e.l1 - a * a));
    pd.copy(e.polo).addScaledVector(dir, -e.polo.dot(dir)).normalize();
    e.medio.copy(e.raiz).addScaledVector(dir, a).addScaledVector(pd, h);
    const finReal = tmp.copy(e.raiz).addScaledVector(dir, d);         // si el objetivo queda lejos, el hueso llega hasta donde alcanza
    orientar(e.a, e.raiz, e.medio, pd);
    orientar(e.b, e.medio, finReal, pd);
  }

  /* ======================= ANIMACIÓN ======================= */
  const E = {
    t: 0, inclS: 0, pitch: 0, agache: 0, embr: 0, freno: 0, gas: 0, pieT: 0, pieDir: 0, marcha: 0, vAnt: 0, acel: 0,
    parado: 0, apoyo: 0, esfuerzo: 0, fase: 0, mirY: 0, mirP: 0, mirYObj: 0, mirPObj: 0, mirT: 2, peso: 0, pesoObj: 0, pesoT: 3, corte: 0
  };
  const lerp = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;
  const ruido = (t, s) => Math.sin(t * 1.31 + s) * 0.5 + Math.sin(t * 2.17 + s * 2.3) * 0.3 + Math.sin(t * 4.73 + s * 0.7) * 0.2;
  const hombroL = (s, sube) => L(V(POSE.hombro.x, POSE.hombro.y + sube, POSE.hombro.z * s));
  const caderaL = (s) => L(V(POSE.articCadera.x, POSE.articCadera.y, POSE.articCadera.z * s));
  const pisoLocal = V(), mundo = V();

  /* e: { v (m/s), incl (rad), freno (0..1), gas (0..1), rpm, rpmMax, embrague (bool), marcha, on (bool), dt }
     También acepta la forma antigua animar(v, incl, freno). */
  function animar(e, incl, freno) {
    if (typeof e !== "object") e = { v: e, incl, freno };
    const dt = Math.min(0.05, e.dt || 1 / 60), k = 1 - Math.exp(-dt * 7);
    E.t += dt;
    const v = Math.abs(e.v || 0);
    E.acel = lerp(E.acel, (v - E.vAnt) / dt, 1 - Math.exp(-dt * 4)); E.vAnt = v;
    E.inclS = lerp(E.inclS, e.incl || 0, k);
    E.agache = lerp(E.agache, ss(v, 17, 30), k * 0.5);                   // ~60–110 km/h: se mete detrás de la cúpula
    E.embr = lerp(E.embr, e.embrague ? 1 : 0, 1 - Math.exp(-dt * 16));
    E.freno = lerp(E.freno, e.freno || 0, 1 - Math.exp(-dt * 12));
    /* Cambio de marcha: golpe del pie y corte de gas */
    const m = e.marcha ?? 0;
    if (m !== E.marcha) { E.pieDir = m > E.marcha ? 1 : -1; E.pieT = 0.3; E.marcha = m; E.corte = 1; }
    E.pieT = Math.max(0, E.pieT - dt); E.corte = Math.max(0, E.corte - dt * 4);
    E.gas = lerp(E.gas, (e.gas || 0) * (1 - E.corte), 1 - Math.exp(-dt * 12));
    /* Esfuerzo: sube al acelerar o frenar fuerte y baja despacio → respira más rápido */
    E.esfuerzo = Math.max(E.esfuerzo - dt * 0.08, Math.min(1, Math.abs(E.acel) / 6 + E.freno * 0.6));
    E.fase += dt * Math.PI * 2 * (0.24 + 0.2 * E.esfuerzo);
    const resp = Math.sin(E.fase);

    /* Detenido: después de un momento baja el pie izquierdo al piso */
    E.parado = v < 0.35 && E.gas < 0.12 ? E.parado + dt : 0;
    const apoyoObj = E.parado > 0.5 ? 1 : 0;
    E.apoyo = lerp(E.apoyo, apoyoObj, 1 - Math.exp(-dt * (apoyoObj ? 3.2 : 6)));
    const ap = ss(E.apoyo, 0, 1);
    g.userData.apoyo = ap;
    /* Cambios de peso y miradas cuando va despacio o detenido */
    E.pesoT -= dt; if (E.pesoT <= 0) { E.pesoT = 2.5 + Math.random() * 4; E.pesoObj = (Math.random() - 0.5) * (v < 2 ? 1 : 0.3); }
    E.peso = lerp(E.peso, E.pesoObj, 1 - Math.exp(-dt * 1.5));
    E.mirT -= dt;
    if (E.mirT <= 0) {
      const tranquilo = v < 3;
      E.mirT = tranquilo ? 1.6 + Math.random() * 3 : 2 + Math.random() * 3;
      E.mirYObj = tranquilo && Math.random() < 0.65 ? (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.55) : (Math.random() - 0.5) * 0.12;
      E.mirPObj = tranquilo ? (Math.random() - 0.3) * 0.18 : 0;
    }
    if (v > 6) { E.mirYObj *= 0.9; E.mirPObj *= 0.9; }                     // andando rápido solo mira al frente
    E.mirY = lerp(E.mirY, E.mirYObj, 1 - Math.exp(-dt * 4)); E.mirP = lerp(E.mirP, E.mirPObj, 1 - Math.exp(-dt * 4));

    /* Cuerpo: colgarse hacia la curva, agacharse con la velocidad, inercia al acelerar/frenar */
    const ii = E.inclS * (1 - ap);
    E.pitch = lerp(E.pitch, THREE.MathUtils.clamp(E.acel * 0.012, -0.12, 0.1) - E.freno * 0.075, k);
    const vib = e.on ? (0.0005 + (e.rpm || 0) / (e.rpmMax || 10500) * 0.002) : 0;
    const jit = () => (Math.random() - 0.5) * vib;
    const lat = -ii * 0.085 + E.peso * 0.012 - ap * 0.025;
    cuerpo.position.set(POSE.cadera.x - E.freno * 0.022 - ap * 0.01 + jit(), POSE.cadera.y - 0.022 * E.agache + resp * 0.0035 + ap * 0.008 + jit(), lat);
    cuerpo.rotation.set(-ii * 0.2 + E.peso * 0.03 - ap * 0.05, E.peso * 0.04 * (1 - E.agache), E.pitch - 0.16 * E.agache + ap * 0.13);
    const pecho = 1 + resp * (0.006 + 0.006 * E.esfuerzo);
    torso.scale.set(1, 1, pecho);
    /* Cabeza: mira al vértice de la curva, mantiene el horizonte y sigue las miradas */
    const viento = ss(v, 15, 40) * 0.012;
    cabeza.rotation.set(ii * 0.42 + ap * 0.1 + ruido(E.t * 3, 1) * viento, ii * 0.42 + ruido(E.t * 2.6, 4) * viento, 0.1 * E.agache - E.pitch * 0.6 - ap * 0.1 + ruido(E.t * 2.2, 7) * viento * 0.6);
    giro.rotation.set(0, E.mirY, E.mirP, "YXZ");

    cuerpo.updateMatrix();
    const sube = resp * 0.0025;
    /* Manos: la izquierda tira del embrague; la derecha gira el acelerador y aprieta el freno */
    manos.forEach((h) => {
      h.mano.position.copy(POSE.puño).setZ(POSE.puño.z * h.s).add(tmp.set(jit(), jit(), 0));
      if (h.s > 0) h.mano.rotation.set(0, 0, 0.5 * E.gas);
      h.dedos.forEach((d) => {
        let obj = AGARRE;
        if (d.i < 2) {
          if (h.s < 0) { const c = E.embr; obj = c < 0.5 ? AGARRE.map((a, k2) => lerp(a, EN_MANETA[k2], c * 2)) : EN_MANETA.map((a, k2) => lerp(a, MANETA_APRETADA[k2], (c - 0.5) * 2)); }
          else obj = EN_MANETA.map((a, k2) => lerp(a, MANETA_APRETADA[k2], E.freno));
        }
        d.ang.forEach((a, k2) => { d.ang[k2] = obj[k2]; });
        colocarDedo(d);
      });
    });
    /* Brazos: hombro (del cuerpo) → muñeca (sigue a la mano) */
    brazos.forEach((b) => {
      b.raiz.copy(hombroL(b.s, sube)).applyMatrix4(cuerpo.matrix);
      h_muñeca(b.s, b.fin);
      const dentro = (b.s < 0 ? 1 : -1) * Math.sign(ii) * Math.min(1, Math.abs(ii) * 2);   // >0: brazo del lado de la curva
      b.polo.copy(POSE.polCodo).setZ(POSE.polCodo.z * b.s * (1 - E.agache * 0.45)).add(tmp.set(0, -0.4 * Math.max(0, dentro) - E.freno * 0.25, 0));
      resolver(b);
    });
    /* Piernas: cadera (del cuerpo) → tobillo (posapiés, o el piso si está detenido) */
    g.updateWorldMatrix(true, false);
    piernas.forEach((p) => {
      p.raiz.copy(caderaL(p.s)).applyMatrix4(cuerpo.matrix);
      p.fin.copy(POSE.tobillo).setZ(POSE.tobillo.z * p.s);
      const dentro = (p.s < 0 ? 1 : -1) * Math.sign(ii) * Math.min(1, Math.abs(ii) * 2.2);  // >0: pierna del lado de la curva
      p.polo.copy(POSE.polRodilla).setZ(POSE.polRodilla.z * p.s * (1 + 1.5 * Math.max(0, dentro) - E.freno * 0.5 - E.agache * 0.3));
      if (p.s < 0 && ap > 0.001) {
        /* Pie al piso: el punto se calcula en el mundo (la moto puede estar inclinada) y vuelve a la moto */
        mundo.copy(POSE.pieSuelo); g.localToWorld(mundo); mundo.y = 0.098; pisoLocal.copy(mundo); g.worldToLocal(pisoLocal);
        const arco = Math.sin(Math.PI * ap);
        p.fin.lerp(pisoLocal, ap).add(tmp.set(0.02 * arco, 0.07 * arco, -0.05 * arco));
        p.polo.lerp(tmp.set(0.6, 0.2, -0.8), ap * 0.7);
      }
      resolver(p);
      /* Deslizador de rodilla: por fuera de la rodilla */
      Yd.subVectors(p.medio, p.raiz).normalize();
      tmp.set(0, 0, p.s).addScaledVector(Yd, -Yd.z * p.s).normalize();
      p.desl.position.copy(p.medio).addScaledVector(tmp, 0.047).addScaledVector(Yd, -0.035);
      orientarBase(p.desl, Yd, tmp, V().crossVectors(Yd, tmp));
    });
    /* Pies: siguen al tobillo de la pierna; el izquierdo golpea la palanca; el derecho pisa el freno trasero */
    pies.forEach((f, i) => {
      const p = piernas[i];
      f.pie.position.copy(tmp.copy(p.b.position).addScaledVector(Yd.set(0, 1, 0).applyQuaternion(p.b.quaternion), p.l2));
      let rz = -0.22, ry = 0, rx = 0;
      if (f.s < 0) {
        const golpe = E.pieT > 0 ? Math.sin((E.pieT / 0.3) * Math.PI) : 0;
        rz += (E.pieDir > 0 ? golpe * 0.4 : -golpe * 0.3) * (1 - ap);
        rz = lerp(rz, -0.08, ap); ry = lerp(0, 0.25, ap); rx = lerp(0, -0.06, ap);
      } else rz -= 0.12 * E.freno;
      f.pie.rotation.set(rx, ry, rz);
    });
  }
  /* Muñeca: punto del guante unido al antebrazo, en coordenadas de la moto */
  function h_muñeca(s, out) {
    const h = manos[s > 0 ? 0 : 1].mano;
    out.copy(MUÑECA).setZ(MUÑECA.z * s);
    h.updateMatrix(); out.applyMatrix4(h.matrix);
    return out;
  }
  g.userData.apoyo = 0;
  animar({ v: 0, incl: 0 });
  E.apoyo = 0; E.parado = 0; animar({ v: 0, incl: 0, dt: 0.001 });

  g.userData.animar = animar;
  /* Para la cámara en primera persona: ojos y hacia dónde mira la cabeza (en coordenadas del mundo).
     No sigue las miradas a los lados (grupo "giro") para que la vista no se mueva sola. */
  g.userData.ojos = (ojo, mira, arriba) => {
    cabeza.updateWorldMatrix(true, false);
    cabeza.localToWorld(ojo.set(0.115, 0.085, 0)); cabeza.localToWorld(mira.set(6, -0.55, 0));
    arriba.set(0, 1, 0).transformDirection(cabeza.matrixWorld);
  };
  g.userData.verCasco = (si) => piezasCasco.forEach((p) => { p.visible = si; });
  return g;
}
