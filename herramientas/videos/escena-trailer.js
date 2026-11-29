/* escena-trailer.js — Cortos de estudio de la moto para la portada:
   motor por dentro (rayos X), despiece, frenos, transmisión y la moto completa. */
"use strict";
(function () {
  const { GEO, M4, V3, rng, smooth, clamp, ease } = window.MOTOR;
  window.ESCENAS = window.ESCENAS || {};

  const DT = 4.5;                                  // duración de cada corto
  const CAPITULOS = ["motor", "despiece", "frenos", "transmision", "moto"];

  ESCENAS.trailer = async function (E, op = {}) {
    const R = rng(11);
    // piso de estudio (refleja la moto)
    { const g = GEO.param(64, 8, (u, v) => { const a = u * Math.PI * 2, r = Math.pow(v, 1.6) * 40; return [Math.cos(a) * r, 0, Math.sin(a) * r]; });
      for (let i = 0; i < g.nor.length; i += 3) { g.nor[i] = 0; g.nor[i + 1] = 1; g.nor[i + 2] = 0; }
      const m = E.malla(g, { color: [0.012, 0.012, 0.014], rough: 0.32, mode: 2 }, "Piso"); m.espejo = false; m.sombra = false; }
    // anillo de barras de luz alrededor (se mueven lentamente)
    const barras = [];
    for (let i = 0; i < 46; i++) {
      const rojo = R() < 0.32, largo = 1.2 + R() * 3.4, alto = 0.025 + R() * 0.03;
      const m = E.malla(GEO.caja([0, 0, 0], [largo, alto, alto]), { color: [0, 0, 0], rough: 1, emis: rojo ? [7.5, 0.55, 0.45] : [5.5, 5.4, 5.2] }, "Barra");
      m.sombra = false;
      barras.push({ m, rad: 6.5 + R() * 7, y: 0.15 + Math.pow(R(), 1.4) * 4.2, a0: R() * Math.PI * 2, vel: (0.025 + R() * 0.05) * (R() < 0.5 ? 1 : -1), largo, brillo: 0.5 + R() * 0.8, fase: R() * 6 });
    }
    const moto = await window.MOTO.crearMoto(E, { piloto: false });
    const CM = [0.02, 0.55, 0];

    function plano(t) {
      const k = Math.min(CAPITULOS.length - 1, Math.floor(t / DT));
      return { k, u: (t - k * DT) / DT, tl: t - k * DT };
    }
    // cámara de cada corto: { eye, target, fov, apertura }
    function camara(k, u, tl) {
      const orb = (r, az, y, tgt) => [tgt[0] + Math.cos(az) * r, y, tgt[2] + Math.sin(az) * r];
      if (k === 0) { // motor por dentro, lado izquierdo (+Z)
        const tgt = [0.1, 0.44, 0.04], az = 1.15 + ease.sine(u) * 0.3, r = 1.32 - ease.out(u) * 0.3;
        return { eye: orb(r, az, 0.6 + u * 0.05, tgt), target: tgt, fov: 30, apertura: 0.012 };
      }
      if (k === 1) { // despiece
        const tgt = [0.02, 0.6, 0], az = 0.62 + ease.sine(u) * 0.42;
        return { eye: orb(4.0 - u * 0.3, az, 1.45 - u * 0.2, tgt), target: tgt, fov: 34, apertura: 0.004 };
      }
      if (k === 2) { // frenos: disco delantero
        const tgt = [0.72, 0.3, 0.06], az = 0.95 - ease.sine(u) * 0.3, r = 0.82 - ease.out(u) * 0.16;
        return { eye: orb(r, az, 0.36 + u * 0.05, tgt), target: tgt, fov: 30, apertura: 0.01 };
      }
      if (k === 3) { // transmisión: recorre la cadena (lado -Z)
        const x = 0.0 - ease.io(u) * 0.55, tgt = [x - 0.08, 0.3, -0.08];
        return { eye: [x + 0.32, 0.22 + u * 0.03, -0.66], target: tgt, fov: 34, apertura: 0.008 };
      }
      const tgt = [0.0, 0.55, 0], az = 0.42 + ease.sine(u) * 0.5; // moto completa, tres cuartos de frente
      return { eye: orb(3.4 - u * 0.3, az, 0.45 + u * 0.1, tgt), target: tgt, fov: 32, apertura: 0.006 };
    }

    function estadoMoto(t) {
      const { k, u, tl } = plano(t);
      let rueda = 0, cig = t * 9, rayos = 0, ex = 0, calor = 0, faro = 0.25, piloto = 0.4;
      if (k === 0) { rayos = smooth(0.6, 1.6, tl); cig = Math.max(0, tl - 0.9) * 13 + Math.max(0, tl - 0.9) * Math.max(0, tl - 0.9) * 2.0; }
      if (k === 1) { const a = smooth(0.35, 2.7, tl), b = 1 - smooth(3.6, 4.4, tl); ex = Math.min(a, b) * 1.0; }
      if (k === 2) { // la rueda gira y frena; el disco se calienta
        const w0 = 15, tb = 1.2, te = 3.3; let ang;
        if (tl < tb) ang = w0 * tl; else { const d = Math.min(tl, te) - tb, tt = te - tb; ang = w0 * tb + w0 * (d - d * d / (2 * tt)); }
        rueda = ang; calor = 0.82 * smooth(tb, te, tl) * (1 - smooth(3.9, 4.5, tl) * 0.4);
      }
      if (k === 3) rueda = tl * 9;
      if (k === 4) { faro = smooth(0.2, 1.0, tl); piloto = 1; rueda = 0; }
      return { rueda, cig, rayosX: rayos, despiece: ex, discoCalor: calor, faro, piloto, tablero: k === 4 ? 1 : 0.3 };
    }

    function estado(t, i, K) {
      const D = CAPITULOS.length * DT;
      t = ((t % D) + D) % D;
      const { k, u, tl } = plano(t);
      moto.actualizar(M4.ident(), estadoMoto(t));
      barras.forEach((b) => {
        const a = b.a0 + t * b.vel * 2.2;
        const c = [Math.cos(a) * b.rad, b.y, Math.sin(a) * b.rad];
        b.m.model = M4.mul(M4.trans(c[0], c[1], c[2]), M4.rotY(-a + Math.PI / 2));
        const pulso = 0.75 + 0.25 * Math.sin(t * 1.3 + b.fase);
        b.m.mat.emis = b.m.mat.emis.map((v, j) => (b.base || (b.base = b.m.mat.emis.slice()))[j] * b.brillo * pulso);
      });
      const c = camara(k, u, tl);
      // lente: profundidad de campo + antialias por sub-muestras
      const fw = V3.norm(V3.sub(c.target, c.eye)), rt = V3.norm(V3.cross(fw, [0, 1, 0])), up = V3.cross(rt, fw);
      let eye = c.eye;
      if (K > 1) { const r = c.apertura * Math.sqrt((i + 0.5) / K), th = i * 2.39996 + 0.7; eye = V3.add(eye, V3.add(V3.mul(rt, Math.cos(th) * r), V3.mul(up, Math.sin(th) * r))); }
      const jit = K > 1 ? [(((i * 0.618) % 1) - 0.5) * 0.8, (((i * 0.382 + 0.25) % 1) - 0.5) * 0.8] : [0, 0];
      // luz que barre la carrocería en el último corto
      const barr = k === 4 ? [Math.cos(tl * 0.9 - 1.6) * 3.2, 2.6, Math.sin(tl * 0.9 - 1.6) * 3.2] : [2.5, 2.8, 2.4];
      const luces = [
        { pos: [-2.2, 1.3, -2.4], color: [1, 0.12, 0.08], i: 5.5, alcance: 9 },          // contraluz rojo
        { pos: [2.6, 1.6, -2.2], color: [0.85, 0.9, 1], i: 4.5, alcance: 9 },             // contraluz frío
        { pos: [-2.4, 1.1, 2.6], color: [1, 0.95, 0.9], i: 3.2, alcance: 9 },             // relleno
        { pos: barr, dir: V3.norm(V3.sub(CM, barr)), color: [1, 0.96, 0.9], i: k === 4 ? 26 : 10, cono: [0.25, 0.55], alcance: 12 }
      ];
      if (k === 3) luces.push({ pos: [0.2, 0.75, -1.4], color: [0.9, 0.92, 1], i: 2.2, alcance: 4 });
      if (k === 2) luces.push({ pos: [0.95, 0.3, 0.25], color: [1, 0.45, 0.15], i: 0.35 * estadoMoto(t).discoCalor, alcance: 0.9 });
      return {
        cam: { eye, target: c.target, fov: c.fov, jitter: jit, near: 0.03, far: 120, shift: [0, 0] },
        sun: { dir: [0.25, 1, 0.35], color: [1, 0.98, 0.95], i: 1.7, sombra: { centro: [0, 0.5, 0], radio: 1.6 } },
        luces, env: { modo: 0, i: 1.0 }, amb: { arriba: [0.05, 0.05, 0.055], abajo: [0.012, 0.01, 0.01] },
        fog: { color: [0.004, 0.003, 0.004], dens: 1 / 24, altura: 0 }, pisoReflejo: 1, semilla: t * 24 + i
      };
    }
    function post(t) {
      const D = CAPITULOS.length * DT; t = ((t % D) + D) % D;
      const { tl } = plano(t);
      // fundido a negro entre cortos (y al final/inicio, para repetirse sin corte)
      const f = Math.max(1 - smooth(0, 0.22, tl), smooth(DT - 0.18, DT, tl));
      return { exposicion: 1.12, bloom: 0.3, umbral: 1.0, vineta: 0.5, grano: 0.011, fundido: f, semilla: t * 24, tinte: [1, 0.985, 0.975] };
    }
    function telemetria(t) { const { k, tl } = plano(t); return { capitulo: CAPITULOS[k], tl: +tl.toFixed(2) }; }
    return { duracion: CAPITULOS.length * DT, estado, post, telemetria, info: { DT, CAPITULOS } };
  };
})();
