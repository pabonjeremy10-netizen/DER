/* escena-ruta.js — La moto con su piloto en una carretera de montaña al atardecer (video del acceso).
   Vuelta cerrada: el video se repite sin cortes. */
"use strict";
(function () {
  const { GEO, M4, V3, rng, smooth, clamp } = window.MOTOR;
  window.ESCENAS = window.ESCENAS || {};

  /* ---------- Trazado ---------- */
  function trazado() {
    const C = [[0, 0], [80, -6], [140, 14], [150, 74], [100, 104], [40, 96], [-10, 120], [-56, 92], [-52, 36]];
    const n = C.length, raw = [];
    const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 400; j++) raw.push(cr(C[(i - 1 + n) % n], C[i], C[(i + 1) % n], C[(i + 2) % n], j / 400));
    // re-muestreo cada 0.5 m
    const cum = [0]; for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = cum[raw.length], DS = 0.5, N = Math.round(L / DS), ds = L / N, P = [];
    let k = 0;
    for (let i = 0; i < N; i++) { const s = i * ds; while (cum[k + 1] < s) k++; const u = (s - cum[k]) / (cum[k + 1] - cum[k]); const a = raw[k], b = raw[(k + 1) % raw.length]; P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    const T = [], K = [];
    for (let i = 0; i < N; i++) { const a = P[(i - 1 + N) % N], b = P[(i + 1) % N]; const t = V3.norm([b[0] - a[0], 0, b[1] - a[1]]); T.push(t); }
    for (let i = 0; i < N; i++) { const a = T[(i - 2 + N) % N], b = T[(i + 2) % N]; K.push(((a[0] * b[2] - a[2] * b[0])) / (4 * ds)); }   // curvatura con signo
    // suaviza la curvatura (el piloto entra y sale de la curva progresivamente)
    const Ks = K.map((_, i) => { let s = 0; for (let j = -24; j <= 24; j++) s += K[(i + j + N) % N]; return s / 49; });
    return { P, T, K: Ks, N, ds, L };
  }

  function perfilVelocidad(tr) {
    const { N, ds, K } = tr, VMAX = 37, ALAT = 9.4, AACC = 4.0, AFRE = 7.5;
    const vmax = K.map((k) => Math.min(VMAX, Math.sqrt(ALAT / Math.max(Math.abs(k), 1e-4))));
    const v = vmax.slice();
    for (let pas = 0; pas < 3; pas++) {
      for (let i = 1; i < N * 2; i++) { const a = (i - 1) % N, b = i % N; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * AACC * ds)); }
      for (let i = N * 2; i > 0; i--) { const a = i % N, b = (i - 1) % N; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * AFRE * ds)); }
    }
    const t = [0]; for (let i = 1; i <= N; i++) t.push(t[i - 1] + ds / ((v[i - 1] + v[i % N]) / 2));
    return { v, t, T: t[N] };
  }

  ESCENAS.ruta = async function (E, op = {}) {
    const tr = trazado(), pv = perfilVelocidad(tr);
    const { P, T, K, N, ds, L } = tr;
    const ANCHO = 7.4, CARRIL = 1.85;
    const R = rng(7);
    const lado = (i) => { const t = T[i]; return [-t[2], 0, t[0]]; };      // normal a la derecha del sentido de marcha
    // ---- carretera
    {
      const pos = [], nor = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) { const j = i % N, p = P[j], n = lado(j);
        for (const u of [0, 1]) { const o = (u - 0.5) * ANCHO; pos.push(p[0] + n[0] * o, 0, p[1] + n[2] * o); nor.push(0, 1, 0); uv.push(u, i * ds); } }
      for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const m = E.malla({ pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) }, { mode: 1, rough: 0.8 }, "Carretera");
      m.espejo = false; m.sombra = false; m.lejos = 1;
      // bermas y terreno
      const pos2 = [], nor2 = [], idx2 = [];
      const bandas = [-60, -14, -6, -ANCHO / 2 - 0.02, ANCHO / 2 + 0.02, 6, 14, 60];
      for (let i = 0; i <= N; i += 2) { const j = i % N, p = P[j], n = lado(j);
        bandas.forEach((o) => { pos2.push(p[0] + n[0] * o, -0.02 - Math.max(0, Math.abs(o) - 6) * 0.004, p[1] + n[2] * o); nor2.push(0, 1, 0); }); }
      const nb = bandas.length, filas = pos2.length / 3 / nb;
      for (let r = 0; r < filas - 1; r++) for (let c = 0; c < nb - 1; c++) { if (c === 3) continue; const a = r * nb + c; idx2.push(a, a + 1, a + nb, a + 1, a + nb + 1, a + nb); }
      const g = E.malla({ pos: new Float32Array(pos2), nor: new Float32Array(nor2), idx: new Uint32Array(idx2) }, { mode: 3 }, "Terreno"); g.espejo = false; g.sombra = false; g.lejos = 3;
      const suelo = E.malla(GEO.caja([50, -0.8, 60], [2400, 1, 2400]), { mode: 3 }, "Suelo"); suelo.espejo = false; suelo.sombra = false; suelo.lejos = 4;
    }
    // ---- defensas metálicas en las curvas y postes reflectivos
    {
      const poste = [], riel = [];
      for (const sd of [-1, 1]) {
        let i = 0;
        while (i < N) {
          const curva = Math.abs(K[i]) > 1 / 75 && sd === -Math.sign(K[i]);
          if (curva) { const p = P[i], n = lado(i), o = sd * (ANCHO / 2 + 0.9);
            const c = [p[0] + n[0] * o, 0.35, p[1] + n[2] * o];
            if (i % 4 === 0) poste.push({ g: GEO.caja(c, [0.09, 0.75, 0.09]) });
            const q = P[(i + 1) % N], n2 = lado((i + 1) % N);
            const a = [p[0] + n[0] * (o - sd * 0.06), q[0] + n2[0] * (o - sd * 0.06)], b = [p[1] + n[2] * (o - sd * 0.06), q[1] + n2[2] * (o - sd * 0.06)];
            const nn = [-n[0] * sd, 0, -n[2] * sd];
            riel.push({ g: { pos: new Float32Array([a[0], 0.48, b[0], a[1], 0.48, b[1], a[0], 0.78, b[0], a[1], 0.78, b[1]]), nor: new Float32Array([...nn, ...nn, ...nn, ...nn]), idx: new Uint32Array([0, 1, 2, 1, 3, 2]) } });
          }
          i++;
        }
        for (let i = 0; i < N; i += 50) { const p = P[i], n = lado(i), o = sd * (ANCHO / 2 + 1.6);
          poste.push({ g: GEO.caja([p[0] + n[0] * o, 0.5, p[1] + n[2] * o], [0.1, 1.0, 0.1]), color: [3, 3, 3] }); }
      }
      E.malla(GEO.unir(poste), { color: [0.25, 0.25, 0.26], metal: 0.6, rough: 0.5 }, "Postes").sombra = false;
      E.malla(GEO.unir(riel), { color: [0.3, 0.31, 0.33], metal: 0.75, rough: 0.45 }, "Defensa").sombra = false;
      // reflectores ámbar
      const refl = [];
      for (const sd of [-1, 1]) for (let i = 0; i < N; i += 50) { const p = P[i], n = lado(i), o = sd * (ANCHO / 2 + 1.6 - 0.06 * sd);
        refl.push({ g: GEO.caja([p[0] + n[0] * o, 0.88, p[1] + n[2] * o], [0.07, 0.12, 0.07]) }); }
      const rm = E.malla(GEO.unir(refl), { color: [1, 0.6, 0.1], emis: [2.4, 1.1, 0.15], rough: 0.3 }, "Reflectores"); rm.sombra = false;
    }
    // ---- bosque
    {
      const cerca = (x, z, d) => { for (let i = 0; i < N; i += 6) { const p = P[i]; if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < d * d) return true; } return false; };
      const arboles = [];
      let intentos = 0;
      while (arboles.length < 1500 && intentos < 30000) {
        intentos++;
        const i = Math.floor(R() * N), p = P[i], n = lado(i), sd = R() < 0.5 ? -1 : 1, o = sd * (8.5 + Math.pow(R(), 1.6) * 90);
        const x = p[0] + n[0] * o + (R() - 0.5) * 6, z = p[1] + n[2] * o + (R() - 0.5) * 6;
        if (cerca(x, z, 8)) continue;
        const h = 9 + R() * 11, r = h * (0.2 + R() * 0.07);
        const c = [0.6 + R() * 0.5, 0.75 + R() * 0.5, 0.55 + R() * 0.4];
        arboles.push({ g: GEO.caja([x, h * 0.15, z], [0.32, h * 0.3, 0.32]), color: [0.35, 0.25, 0.18] });
        for (let k = 0; k < 4; k++) { const f = 0.75 + k * 0.1; arboles.push({ g: GEO.cono([x, h * (0.18 + k * 0.17), z], r * (1 - k * 0.2), h * (0.42 - k * 0.05), 11), color: c.map((v) => v * f) }); }
      }
      for (let lote = 0; lote < 4; lote++) {
        const parte = arboles.slice(lote * arboles.length / 4, (lote + 1) * arboles.length / 4);
        const m = E.malla(GEO.unir(parte), { color: [0.05, 0.085, 0.045], rough: 0.85 }, "Bosque"); m.espejo = false; m.sombra = false; m.lejos = 2;
      }
      // cordillera lejana
      const montes = [];
      for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2 + R() * 0.1, d = 650 + R() * 200, h = 35 + R() * 75;
        montes.push({ g: GEO.cono([50 + Math.cos(a) * d, -2, 60 + Math.sin(a) * d], h * (1.6 + R()), h, 7), color: [0.6 + R() * 0.3, 0.7, 0.8] }); }
      const mm = E.malla(GEO.unir(montes), { color: [0.06, 0.07, 0.08], rough: 1 }, "Montes"); mm.espejo = false; mm.sombra = false; mm.lejos = 5;
    }

    const moto = await window.MOTO.crearMoto(E, { piloto: true });

    // ---- estado a lo largo de la vuelta
    const sDe = (t) => { t = ((t % pv.T) + pv.T) % pv.T; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pv.t[m] <= t) lo = m; else hi = m; }
      const u = (t - pv.t[lo]) / (pv.t[lo + 1] - pv.t[lo]); return (lo + u) * ds; };
    const muestra = (s) => { s = ((s % L) + L) % L; const f = s / ds, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f);
      return { p: [P[i][0] + (P[j][0] - P[i][0]) * u, P[i][1] + (P[j][1] - P[i][1]) * u], t: V3.norm(V3.lerp(T[i], T[j], u)), k: K[i] + (K[j] - K[i]) * u, v: pv.v[i] + (pv.v[j] - pv.v[i]) * u }; };

    function pose(t) {
      const s = sDe(t), m = muestra(s);
      const n = [-m.t[2], 0, m.t[0]];
      const pos = [m.p[0] + n[0] * CARRIL, 0, m.p[1] + n[2] * CARRIL];
      const yaw = Math.atan2(-m.t[2], m.t[0]);
      const zl = [Math.sin(yaw), 0, Math.cos(yaw)];
      // la curvatura apunta hacia el interior; inclinación hacia ese lado
      const dT = [-m.t[2] * m.k, 0, m.t[0] * m.k];
      const lean = Math.atan(m.v * m.v * Math.abs(m.k) / 9.81) * Math.sign(V3.dot(dT, zl) || 1);
      const mundo = M4.mul(M4.trans(pos[0], 0, pos[2]), M4.mul(M4.rotY(yaw), M4.rotX(Math.max(-0.8, Math.min(0.8, lean)))));
      return { s, m, pos, yaw, zl, lean, mundo, v: m.v };
    }

    const D = pv.T;
    const TOMAS = [
      { // como la foto: de frente, bajo y con teleobjetivo
        cam: (q, u) => ({ f: 8.2 - u * 2.2, y: 1.05, z: 3.1, fov: 23, tf: 0.15, ty: 0.78 }) },
      { cam: (q, u) => ({ f: 0.6 - u * 1.4, y: 0.62, z: -4.6, fov: 31, tf: 0.0, ty: 0.72 }) },
      { cam: (q, u) => ({ f: -5.8 + u * 0.8, y: 1.75, z: 0.9, fov: 46, tf: 7, ty: 0.55 }) },
      { cam: (q, u) => ({ f: 3.1 - u * 0.4, y: 0.34, z: 1.35 + u * 0.25, fov: 40, tf: 0.4, ty: 0.58, tz: 0.05 }) }
    ];
    const DUR_TOMA = D / TOMAS.length;

    function camara(t, q) {
      const k = Math.floor((((t % D) + D) % D) / DUR_TOMA) % TOMAS.length, u = ((((t % D) + D) % D) - k * DUR_TOMA) / DUR_TOMA;
      const c = TOMAS[k].cam(q, u);
      const fw = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)], zl = q.zl;
      const base = [q.pos[0], 0, q.pos[2]];
      const eye = V3.add(base, V3.add(V3.add(V3.mul(fw, c.f), [0, c.y, 0]), V3.mul(zl, c.z)));
      // el objetivo sigue a la moto inclinada (punto sobre el eje de inclinación)
      const ty = c.ty, lean = q.lean;
      const tgt = V3.add(base, V3.add(V3.add(V3.mul(fw, c.tf), [0, ty * Math.cos(lean), 0]), V3.mul(zl, ty * Math.sin(lean) + (c.tz || 0))));
      // vibración sutil de cámara montada en vehículo
      const sh = 0.006 * q.v / 30;
      eye[1] += Math.sin(t * 31.0) * sh + Math.sin(t * 17.3) * sh * 0.7;
      return { eye, target: tgt, fov: c.fov, toma: k, u };
    }

    const sol = V3.norm([-0.55, 0.16, 0.35]);
    function estado(t, i, K) {
      const q = pose(t);
      const rueda = q.s / 0.306;
      moto.actualizar(q.mundo, { rueda, cig: rueda * 3.1, faro: 1, piloto: 1, tablero: 1 });
      const c = camara(t, q);
      const jit = K > 1 ? [(((i * 0.618) % 1) - 0.5) * 0.9, (((i * 0.382 + 0.25) % 1) - 0.5) * 0.9] : [0, 0];
      const faroW = M4.apply(q.mundo, [0.68, 0.95, 0]), dirW = V3.norm(V3.sub(M4.apply(q.mundo, [6, 0.25, 0]), faroW));
      return {
        cam: { eye: c.eye, target: c.target, fov: c.fov, shift: [op.desplazar || 0, 0], jitter: jit, near: 0.08, far: 1500 },
        sun: { dir: sol, color: [1.0, 0.64, 0.4], i: 3.4, sombra: { centro: [q.pos[0], 0.6, q.pos[2]], radio: 3.2 } },
        luces: [
          { pos: faroW, dir: dirW, color: [1, 0.95, 0.85], i: 55, cono: [0.2, 0.4], alcance: 70 },
          { pos: M4.apply(q.mundo, [-0.95, 0.85, 0]), color: [1, 0.05, 0.03], i: 0.25, alcance: 3 }
        ],
        env: { modo: 1, i: 0.75 },
        amb: { arriba: [0.36, 0.38, 0.52], abajo: [0.12, 0.09, 0.07] },
        fog: { color: [0.33, 0.3, 0.33], dens: 1 / 340, altura: 0.012, fondo: 0 },
        semilla: t * 24 + i
      };
    }
    function telemetria(t) {
      const q = pose(t), kmh = q.v * 3.6;
      const cambios = [0, 32, 52, 72, 92, 112, 999];
      let g = 1; while (g < 6 && kmh > cambios[g]) g++;
      const lo = cambios[g - 1], hi = Math.min(cambios[g], 140);
      const rpm = 3600 + clamp((kmh - lo) / (hi - lo)) * 6200;
      const c = camara(t, q);
      return { kmh: Math.round(kmh), rpm: Math.round(rpm / 10) * 10, marcha: g, inclinacion: Math.round(q.lean * 180 / Math.PI), toma: c.toma };
    }
    function post(t) { return { exposicion: 1.05, bloom: 0.22, umbral: 1.1, vineta: 0.42, grano: 0.018, semilla: t * 24, tinte: [1.03, 0.99, 0.96] }; }
    return { duracion: D, estado, post, telemetria, info: { L, T: D, vmin: Math.min(...pv.v), vmax: Math.max(...pv.v), kmax: Math.max(...K.map(Math.abs)) } };
  };
})();
