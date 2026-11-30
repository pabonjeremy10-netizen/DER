/* ==================================================================
 *  pista.js — La pista de pruebas del modo manejo (sin Three.js)
 *
 *  Todo es matemática con números: la forma de la pista, dónde va cada
 *  árbol o letrero, cómo gira y se inclina la moto y el piloto automático.
 *  js/manejo.js toma estos datos y arma la escena 3D. Así esta parte se
 *  puede probar sin navegador.
 *
 *  Medidas en metros. La moto mira hacia +X; su izquierda es -Z.
 *  Rumbo (psi): 0 = hacia +X; crece al girar a la izquierda.
 * ================================================================== */

export const ANCHO = 8;                 // ancho de la vía
export const BORDILLO = 0.9;            // ancho de los bordillos rojo y blanco de las curvas
export const G = 9.81;

/* Puntos por donde pasa la pista (x, z). Recta principal larga para subir de marcha,
   una horquilla para practicar la frenada, una chicana y curvas rápidas. */
const PUNTOS = [
  [-70, 0], [20, 0], [110, 0], [158, -18], [172, -62], [150, -104], [104, -118], [70, -102],
  [42, -124], [6, -148], [-48, -152], [-104, -140], [-150, -104], [-160, -52], [-136, -14], [-104, -1]
];

/* Recta de arrancada: 1 km derecho para ir a fondo (0-100 km/h y 400 m), con una horquilla al final
   para volver por la recta de regreso. Es un óvalo largo, así todo lo demás funciona igual. */
const PUNTOS_RECTA = [
  [-60, 0], [200, 0], [500, 0], [800, 0], [950, 0], [990, 0], [1030, -20], [1048, -52], [1030, -84], [990, -104],
  [950, -104], [600, -104], [250, -104], [-60, -104], [-100, -104], [-140, -84], [-158, -52], [-140, -20], [-100, 0]
];
export const PISTAS = {
  circuito: { puntos: PUNTOS, nombre: "Circuito de curvas" },
  recta: { puntos: PUNTOS_RECTA, nombre: "Recta de arrancada" }
};

/* ---------- Curva cerrada Catmull-Rom centrípeta ---------- */
function catmull(P, nSeg) {
  const n = P.length, out = [];
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < nSeg; k++) {
      const t = t1 + (t2 - t1) * (k / nSeg);
      const L = (a, b, ta, tb) => [(tb - t) / (tb - ta) * a[0] + (t - ta) / (tb - ta) * b[0], (tb - t) / (tb - ta) * a[1] + (t - ta) / (tb - ta) * b[1]];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  return out;
}

/* ---------- Pista: puntos cada metro con su dirección, normal y curvatura ---------- */
export function crearPista(ds = 1, tipo = "circuito") {
  const fino = catmull((PISTAS[tipo] || PISTAS.circuito).puntos, 80);
  const acum = [0];
  for (let i = 1; i <= fino.length; i++) {
    const a = fino[i - 1], b = fino[i % fino.length];
    acum.push(acum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const largoFino = acum[fino.length];
  const n = Math.round(largoFino / ds), paso = largoFino / n;
  const x = new Float64Array(n), z = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * paso;
    while (acum[j + 1] < s) j++;
    const u = (s - acum[j]) / Math.max(1e-9, acum[j + 1] - acum[j]);
    const a = fino[j], b = fino[(j + 1) % fino.length];
    x[i] = a[0] + (b[0] - a[0]) * u; z[i] = a[1] + (b[1] - a[1]) * u;
  }
  const tx = new Float64Array(n), tz = new Float64Array(n), psi = new Float64Array(n), curv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l; psi[i] = Math.atan2(-tz[i], tx[i]);
  }
  for (let i = 0; i < n; i++) {
    let dp = psi[(i + 1) % n] - psi[(i - 1 + n) % n];
    while (dp > Math.PI) dp -= 2 * Math.PI; while (dp < -Math.PI) dp += 2 * Math.PI;
    curv[i] = dp / (2 * paso);                       // > 0: curva a la izquierda
  }
  /* Curvatura suavizada (para letreros y bordillos) */
  const curvS = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += curv[(i + k + n) % n]; curvS[i] = s / 13; }
  const pista = { n, ds: paso, largo: n * paso, x, z, tx, tz, psi, curv, curvS, ancho: ANCHO, tipo: PISTAS[tipo] ? tipo : "circuito" };
  pista.curvas = buscarCurvas(pista);
  return pista;
}

/* Normal izquierda de la vía en el punto i */
export const izquierda = (p, i) => [p.tz[i], -p.tx[i]];

/* Curvas importantes: tramos con radio menor de 70 m. Se guarda el vértice (radio mínimo). */
function buscarCurvas(p) {
  const res = [], n = p.n;
  let i0 = -1;
  for (let k = 0; k <= n; k++) {
    const i = k % n, en = Math.abs(p.curvS[i]) > 1 / 70;
    if (en && i0 < 0) i0 = k;
    if ((!en || k === n) && i0 >= 0) {
      let mejor = i0 % n;
      for (let q = i0; q < k; q++) if (Math.abs(p.curvS[q % n]) > Math.abs(p.curvS[mejor])) mejor = q % n;
      if (k - i0 >= 6) res.push({ inicio: i0 % n, fin: (k - 1) % n, vertice: mejor, radio: 1 / Math.abs(p.curvS[mejor]), lado: Math.sign(p.curvS[mejor]) });
      i0 = -1;
    }
  }
  return res;
}

/* ---------- Punto de la vía más cercano (busca cerca del anterior) ---------- */
export function cercano(p, x, z, desde = -1, ventana = 60) {
  let mejor = 0, md = Infinity;
  const revisar = (i) => { const d = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2; if (d < md) { md = d; mejor = i; } };
  if (desde < 0) { for (let i = 0; i < p.n; i++) revisar(i); }
  else for (let k = -ventana; k <= ventana; k++) revisar((desde + k + p.n) % p.n);
  const [lx, lz] = izquierda(p, mejor);
  const lateral = (x - p.x[mejor]) * lx + (z - p.z[mejor]) * lz;    // > 0: a la izquierda del centro
  return { i: mejor, lateral, dist: Math.sqrt(md) };
}

/* ---------- Dinámica de la moto ----------
   giro: -1 izquierda … +1 derecha (teclas o piloto automático).
   La curvatura máxima depende de la velocidad: inclinada a 42° como máximo (tan φ = v²·κ / g).
   La inclinación sale de la misma fórmula: así la moto se ve como una moto real en curva. */
export const KMAX_LENTO = 0.22;                 // a paso de caminata: radio de ~4,5 m
export const INCL_MAX = 42 * Math.PI / 180;
export const kMax = (v) => Math.min(KMAX_LENTO, G * Math.tan(INCL_MAX) / Math.max(1.5, v) ** 2);

export function pasoMoto(m, v, giro, dt) {
  m.u += (giro - m.u) * Math.min(1, dt * 3.2);                 // el manubrio no gira de golpe
  const k = -m.u * kMax(v);
  const w = v * k;
  m.psi += w * dt;
  m.x += v * Math.cos(m.psi) * dt;
  m.z -= v * Math.sin(m.psi) * dt;
  const objetivo = Math.max(-INCL_MAX, Math.min(INCL_MAX, Math.atan(v * w / G)));   // > 0: inclinada a la izquierda
  m.incl += (objetivo - m.incl) * Math.min(1, dt * 5);
  m.recorrido += v * dt;
  return m;
}

/* Piloto automático (persecución pura): apunta a un punto de la vía un poco más adelante. */
export function giroAuto(p, m, v, iCerca) {
  const mira = Math.max(6, Math.min(24, 5 + 0.5 * v));
  const j = (iCerca + Math.round(mira / p.ds)) % p.n;
  const dx = p.x[j] - m.x, dz = p.z[j] - m.z;
  const fx = Math.cos(m.psi), fz = -Math.sin(m.psi);              // adelante
  const lx = -Math.sin(m.psi), lz = -Math.cos(m.psi);             // izquierda
  const a = Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz);
  const k = 2 * Math.sin(a) / Math.max(4, Math.hypot(dx, dz));
  return Math.max(-1, Math.min(1, -k / kMax(v)));
}

/* Velocidad máxima sugerida para una curva (inclinación cómoda de 32°), en km/h */
export const velCurva = (radio) => Math.sqrt(G * radio * Math.tan(32 * Math.PI / 180)) * 3.6;

/* Próxima curva cerrada: cuántos metros faltan para su entrada, a qué velocidad entrar (m/s)
   y si ya hay que frenar. FRENADA: lo que frena la moto con el freno a fondo (m/s²), con margen. */
export const FRENADA = 6.2;
export function proximaCurva(p, i, v, alcance = 320) {
  let mejor = null;
  for (const c of p.curvas) {
    if (c.radio > 70) continue;
    const dIni = ((c.inicio - i + p.n) % p.n) * p.ds, dVer = ((c.vertice - i + p.n) % p.n) * p.ds;
    const dentro = dVer < dIni;                                       // ya pasó la entrada: está en la curva
    const d = dentro ? 0 : dIni;
    if (d > alcance || (dentro && dVer > 60)) continue;
    if (!mejor || d < mejor.dist) mejor = { dist: d, vRec: velCurva(c.radio) / 3.6, radio: c.radio, lado: c.lado, dentro };
  }
  if (!mejor) return null;
  const vr = mejor.vRec, frenar = v > vr ? (v * v - vr * vr) / (2 * FRENADA) : 0;   // metros que necesita para bajar a vRec
  mejor.margen = mejor.dist - frenar - v * 0.45;                                  // < 0: si no frena ya, no alcanza
  mejor.nivel = v <= vr + 0.8 ? "ok" : mejor.margen < 0 ? "frena" : mejor.margen < v * 1.6 ? "prepara" : "info";
  return mejor;
}

/* ---------- Escenografía: árboles, conos y letreros (siempre en el mismo lugar) ---------- */
function azar(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function limites(p) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.n; i++) { x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]); }
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
/* Distancia mínima de un punto a la vía (revisando un punto de cada 3) */
export function distVia(p, x, z) {
  let md = Infinity;
  for (let i = 0; i < p.n; i += 3) md = Math.min(md, (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2);
  return Math.sqrt(md);
}

export function escenografia(p) {
  const R = azar(20261128), L = limites(p);
  const arboles = [];
  let intentos = 0;
  while (arboles.length < 460 && intentos < 30000) {
    intentos++;
    const x = L.x0 - 130 + R() * (L.x1 - L.x0 + 260), z = L.z0 - 130 + R() * (L.z1 - L.z0 + 260);
    const d = distVia(p, x, z);
    if (d < ANCHO / 2 + 9) continue;
    if ((d > 35 && R() < 0.45) || (d > 80 && R() < 0.5)) continue;   // más árboles cerca de la vía
    if (arboles.some((a) => (a.x - x) ** 2 + (a.z - z) ** 2 < 16)) continue;
    arboles.push({ x, z, alto: 5 + R() * 7, ancho: 0.8 + R() * 0.6, tipo: R() < 0.6 ? 0 : 1, giro: R() * Math.PI * 2, tono: R() });
  }
  const marcas = [];
  if (p.tipo === "recta") [100, 200, 300, 400, 500, 1000 - 60].forEach((m, k) => {   // carteles de distancia a la izquierda de la recta
    const j = Math.round(m / p.ds) % p.n, [ax, az] = izquierda(p, j), off = ANCHO / 2 + 2.4;
    marcas.push({ texto: k === 5 ? "FIN" : m + " m", j, x: p.x[j] + ax * off, z: p.z[j] + az * off, psi: p.psi[j], meta400: m === 400 });
  });
  const conos = [], letreros = [];
  p.curvas.forEach((c) => {
    if (c.radio > 45) return;
    const i = c.vertice, [lx, lz] = izquierda(p, i), lado = c.lado;      // lado > 0: curva a la izquierda (adentro = izquierda)
    for (let k = -2; k <= 2; k++) {                                      // conos en el vértice, por dentro
      const j = (i + k * 4 + p.n) % p.n, [ax, az] = izquierda(p, j), off = lado * (ANCHO / 2 + BORDILLO + 0.8);
      conos.push({ x: p.x[j] + ax * off, z: p.z[j] + az * off });
    }
    /* Tablas de frenado antes de la curva, por fuera */
    [100, 50].forEach((m) => {
      const j = (c.inicio - Math.round(m / p.ds) + p.n) % p.n, [ax, az] = izquierda(p, j), off = -lado * (ANCHO / 2 + 2.2);
      letreros.push({ tipo: "frena", texto: String(m), x: p.x[j] + ax * off, z: p.z[j] + az * off, psi: p.psi[j] });
    });
    /* Letrero de velocidad aconsejada, por fuera, antes de las tablas */
    { const j = (c.inicio - Math.round(140 / p.ds) + p.n) % p.n, [ax, az] = izquierda(p, j), off = -lado * (ANCHO / 2 + 2.6);
      letreros.push({ tipo: "curva", texto: String(Math.round(velCurva(c.radio) / 5) * 5), lado, x: p.x[j] + ax * off, z: p.z[j] + az * off, psi: p.psi[j] }); }
    /* Flechas (chevrones) por fuera en el vértice */
    for (let k = -1; k <= 1; k++) {
      const j = (i + k * 9 + p.n) % p.n, [ax, az] = izquierda(p, j), off = -lado * (ANCHO / 2 + BORDILLO + 2.4);
      letreros.push({ tipo: "flecha", lado, x: p.x[j] + ax * off, z: p.z[j] + az * off, psi: p.psi[j] });
    }
  });
  return { arboles, conos, letreros, marcas, limites: L };
}

/* ---------- Mallas como listas de números (las arma manejo.js con Three.js) ---------- */
/* Cinta a lo largo de la vía entre dos distancias laterales (izquierda +). v avanza con los metros. */
export function cinta(p, latA, latB, y, metrosPorV, desde = 0, hasta = p.n) {
  const filas = hasta - desde + 1, pos = new Float32Array(filas * 2 * 3), uv = new Float32Array(filas * 2 * 2), idx = [];
  for (let r = 0; r < filas; r++) {
    const i = (desde + r) % p.n, [lx, lz] = izquierda(p, i), s = (desde + r) * p.ds;
    [latA, latB].forEach((lat, c) => {
      const k = r * 2 + c;
      pos[k * 3] = p.x[i] + lx * lat; pos[k * 3 + 1] = y; pos[k * 3 + 2] = p.z[i] + lz * lat;
      uv[k * 2] = c; uv[k * 2 + 1] = s / metrosPorV;
    });
  }
  for (let r = 0; r < filas - 1; r++) {
    const a = r * 2, b = r * 2 + 1, c = r * 2 + 2, d = r * 2 + 3;
    /* Caras hacia arriba (+Y): se revisa el sentido de cada triángulo */
    const tri = (i0, i1, i2) => {
      const ux = pos[i1 * 3] - pos[i0 * 3], uz = pos[i1 * 3 + 2] - pos[i0 * 3 + 2], vx = pos[i2 * 3] - pos[i0 * 3], vz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
      const ny = uz * vx - ux * vz;                                  // componente y de u × v
      if (ny >= 0) idx.push(i0, i1, i2); else idx.push(i0, i2, i1);
    };
    tri(a, b, c); tri(b, d, c);
  }
  return { pos, uv, idx };
}

/* Tramos con bordillo: donde la vía curva (radio < 90 m) */
export function tramosBordillo(p) {
  const res = []; let i0 = -1;
  for (let k = 0; k <= p.n; k++) {
    const en = k < p.n && Math.abs(p.curvS[k]) > 1 / 90;
    if (en && i0 < 0) i0 = k;
    if (!en && i0 >= 0) { if (k - i0 > 8) res.push([Math.max(0, i0 - 6), Math.min(p.n, k + 6)]); i0 = -1; }
  }
  return res;
}

/* ---------- Relieve del terreno (puro, sin Three.js) ----------
   Ruido "value noise" suave con varias octavas. La vía y sus orillas quedan planas (y = 0) y el
   terreno sube o baja poco a poco a partir de RELIEVE.plano metros de la vía. */
export const RELIEVE = { plano: 16, rampa: 70, alto: 9, escala: 0.0065 };
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function ruidoValor(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
/* fbm: suma de octavas, resultado entre 0 y 1 */
export function ruido(x, z, octavas = 4) {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let o = 0; o < octavas; o++) { s += amp * ruidoValor(x * f, z * f); tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}
/* Altura del terreno en (x, z); d = distancia a la vía (distVia). Negativo cerca: queda bajo el asfalto. */
export function alturaTerreno(x, z, d) {
  if (d < RELIEVE.plano) return -0.1;
  const t = Math.min(1, (d - RELIEVE.plano) / RELIEVE.rampa), suave = t * t * (3 - 2 * t);
  const n = ruido(x * RELIEVE.escala, z * RELIEVE.escala, 4) - 0.35;            // más colinas que hoyos
  return -0.1 + suave * n * RELIEVE.alto * (1 + Math.min(1, d / 400) * 2.2);    // lejos: colinas más altas
}
/* Distancia a la vía con búsqueda gruesa y luego fina (rápida para miles de puntos) */
export function distViaRapida(p, x, z) {
  let md = Infinity, mi = 0;
  for (let i = 0; i < p.n; i += 12) { const d = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2; if (d < md) { md = d; mi = i; } }
  for (let k = -12; k <= 12; k++) { const i = (mi + k + p.n) % p.n, d = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2; if (d < md) md = d; }
  return Math.sqrt(md);
}
