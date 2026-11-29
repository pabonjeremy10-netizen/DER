/* moto.js — La Pulsar NS200 del simulador (mismo modelo), con sus mecanismos animables
   (ruedas, piñones, cadena, pistón/biela/cigüeñal), luces y un piloto. */
"use strict";
(function () {
  const { GEO, M4, V3 } = window.MOTOR;

  // Medidas del modelo (iguales a las del simulador)
  const FRONT = [0.7234, 0.2951], REAR = [-0.6396, 0.3061], FSPR = [-0.02, 0.41];
  const C0 = [0.07, 0.32], P0 = [0.08691, 0.33773], Q0 = [0.10257, 0.44155], ALPHA = 15 * Math.PI / 180;
  const U = [Math.sin(ALPHA), Math.cos(ALPHA)], Wd = [Math.cos(ALPHA), -Math.sin(ALPHA)];
  const pRel = [P0[0] - C0[0], P0[1] - C0[1]];
  const CR = Math.hypot(pRel[0], pRel[1]);
  const TH0 = Math.atan2(pRel[0] * Wd[0] + pRel[1] * Wd[1], pRel[0] * U[0] + pRel[1] * U[1]);
  const ROD = Math.hypot(Q0[0] - P0[0], Q0[1] - P0[1]);
  const S0 = CR * Math.cos(TH0) + Math.sqrt(ROD * ROD - Math.pow(CR * Math.sin(TH0), 2));
  const ROD_A0 = Math.atan2(Q0[1] - P0[1], Q0[0] - P0[0]);

  const EMISIVOS_FUERA = /^(cable_|bat$|ecu$|bobina$|alu$)/;

  async function crearMoto(E, opciones = {}) {
    const piezas = await window.MOTOR.cargarGLB(opciones.url || "moto.glb");
    const M = {}, todas = [];
    for (const p of piezas) {
      if (EMISIVOS_FUERA.test(p.matNombre || "")) p.mat.emis = [0, 0, 0];
      if (/^(Arnes_Cable_|Bateria|Componente_Electrico_)/.test(p.nombre)) continue;     // dentro del chasis: no se ven
      if (p.matNombre === "carpaint") { p.mat.coat = Math.max(p.mat.coat, 0.6); }
      const m = E.malla(p.g, p.mat, p.nombre);
      m.local = M4.ident(); m.base = { emis: p.mat.emis.slice(), alpha: p.mat.alpha, color: p.mat.color.slice() };
      m.matNombre = p.matNombre;
      (M[p.nombre] = M[p.nombre] || []).push(m); todas.push(m);
    }
    const grupo = (re) => todas.filter((m) => re.test(m.nombre));
    const R = {
      delantera: grupo(/^(Rueda_Delantera_|Freno_Delantero_Disco)/).filter((m) => m.nombre !== "Rueda_Delantera_Eje"),
      trasera: grupo(/^(Rueda_Trasera_|Freno_Trasero_Disco|Cadena_Pinon_Trasero)/),
      pinon: grupo(/^Cadena_Pinon_Delantero$/),
      piston: grupo(/^Motor_Piston$/), biela: grupo(/^Motor_Biela$/), cig: grupo(/^Motor_Ciguenal$/),
      faro: grupo(/^Faro_Delantero_(Luz|Foco)$/), faroLente: grupo(/^Faro_Delantero_Lente$/),
      piloto: grupo(/^Piloto_Trasero_(Lente|Lente_Superior)$/), tablero: grupo(/^Tablero_Pantalla$/),
      discoD: grupo(/^Freno_Delantero_Disco$/), carcasa: grupo(/^(Motor_Carter|Motor_Tapa_Transparente|Motor_Culata_Carcasa|Motor_Cilindro|Motor_Tapa_Culata|Motor_Tapa_Logo.*)$/)
    };
    // cadena de rodillos (igual que el simulador: placas + rodillos)
    const cadena = crearCadena(E);
    const piloto = opciones.piloto ? crearPiloto(E) : [];
    const extra = [...cadena.meshes, ...piloto];

    let centro = [0.02, 0.55, 0];
    // despiece: dirección de cada pieza desde el centro de la moto, por sistema
    todas.forEach((m) => {
      const c = m.centro, d = V3.sub(c, centro);
      let dir = V3.norm([d[0] * 1.0, d[1] * 0.9 + 0.05, d[2] * 2.2]);
      if (/^Rueda_Delantera|Freno_Delantero_(Disco|Caliper)/.test(m.nombre)) dir = V3.norm([1, -0.05, d[2] > 0 ? 0.25 : -0.1]);
      if (/^Rueda_Trasera|Freno_Trasero|Cadena_Pinon_Trasero/.test(m.nombre)) dir = V3.norm([-1, -0.05, d[2] > 0 ? 0.25 : -0.1]);
      if (/^Motor_|Embrague|Cadena_Pinon_Delantero/.test(m.nombre)) dir = V3.norm([d[0] * 0.5 + 0.15, -0.05, (d[2] >= 0 ? 1 : -1) * (0.5 + Math.abs(d[2]) * 4) + (/Tapa/.test(m.nombre) ? 0.5 * Math.sign(d[2] || 1) : 0)]);
      if (/^(Asiento|Carenado_Cola|Piloto_Trasero|Chasis_Cubierta|Chasis_Agarradera|Direccional_Trasera)/.test(m.nombre)) dir = V3.norm([-0.35, 1, d[2] * 2]);
      if (/^(Deposito|Carenado_Panel|Carenado_Deposito)/.test(m.nombre)) dir = V3.norm([0.1, 1, d[2] * 2.5]);
      if (/^(Manillar|Tablero|Faro|Carenado_Visor|Direccional_Delantera)/.test(m.nombre)) dir = V3.norm([0.55, 0.9, d[2] * 2]);
      if (/^(Chasis_Principal|Chasis_Tubo|Chasis_Tornilleria|Chasis_Soporte)/.test(m.nombre)) dir = [0, 0.12, 0];
      const dist = V3.len(d);
      m.despiece = { dir, k: 0.25 + 0.35 * Math.min(1, dist / 0.9) + (/^(Chasis_Principal)/.test(m.nombre) ? -0.2 : 0), orden: dist };
    });

    const est = { rueda: 0, cig: 0, despiece: 0, faro: 0, piloto: 0, discoCalor: 0, rayosX: 0, tablero: 0 };

    function actualizar(mundo, s = {}) {
      Object.assign(est, s);
      const rf = M4.rotZAt(-est.rueda * (0.306 / 0.295), FRONT[0], FRONT[1]);
      const rr = M4.rotZAt(-est.rueda, REAR[0], REAR[1]);
      const rp = M4.rotZAt(-est.rueda * 2.93, FSPR[0], FSPR[1]);
      // mecanismo del motor
      const ph = TH0 + est.cig;
      const Pp = [C0[0] + CR * (U[0] * Math.cos(ph) + Wd[0] * Math.sin(ph)), C0[1] + CR * (U[1] * Math.cos(ph) + Wd[1] * Math.sin(ph))];
      const sP = CR * Math.cos(ph) + Math.sqrt(ROD * ROD - Math.pow(CR * Math.sin(ph), 2));
      const Qq = [C0[0] + U[0] * sP, C0[1] + U[1] * sP];
      const rodA = Math.atan2(Qq[1] - Pp[1], Qq[0] - Pp[0]);
      const mPist = M4.trans(U[0] * (sP - S0), U[1] * (sP - S0), 0);
      const mBiela = M4.mul(M4.trans(Pp[0] - P0[0], Pp[1] - P0[1], 0), M4.rotZAt(rodA - ROD_A0, P0[0], P0[1]));
      const mCig = M4.rotZAt(-est.cig, C0[0], C0[1]);
      const ex = est.despiece;
      for (const m of todas) {
        let L = M4.ident();
        if (R.delantera.includes(m)) L = rf; else if (R.trasera.includes(m)) L = rr; else if (R.pinon.includes(m)) L = rp;
        else if (R.piston.includes(m)) L = mPist; else if (R.biela.includes(m)) L = mBiela; else if (R.cig.includes(m)) L = mCig;
        if (ex > 0) {
          const d = m.despiece; const k = Math.max(0, Math.min(1, (ex * 1.35 - d.orden * 0.35)));
          const e = k * k * (3 - 2 * k) * d.k;
          L = M4.mul(M4.trans(d.dir[0] * e, d.dir[1] * e, d.dir[2] * e), L);
        }
        m.model = M4.mul(mundo, L);
      }
      // luces
      R.faro.forEach((m) => { m.mat.emis = V3.mul([1.0, 0.95, 0.85], 18 * est.faro); });
      R.faroLente.forEach((m) => { m.mat.emis = V3.mul([0.9, 0.9, 1.0], 1.2 * est.faro); });
      R.piloto.forEach((m) => { m.mat.emis = V3.mul([1.0, 0.04, 0.03], 9 * est.piloto); });
      R.tablero.forEach((m) => { m.mat.emis = V3.mul([0.5, 0.75, 1.0], 1.2 * est.tablero); });
      R.discoD.forEach((m) => { const h = est.discoCalor; m.mat.emis = [h * 6.0, h * h * 1.6, h * h * h * 0.2]; });
      R.carcasa.forEach((m) => { m.mat.ghost = est.rayosX; });
      cadena.actualizar(mundo, est.rueda * 0.1, ex);
      piloto.forEach((m) => { m.model = M4.mul(mundo, m.local || M4.ident()); m.visible = !!opciones.piloto && ex <= 0; });
    }
    function visible(v) { [...todas, ...extra].forEach((m) => (m.visible = v)); }
    return { M, todas, extra, R, actualizar, visible, est, FRONT, REAR, FSPR, centro };
  }

  /* Cadena de rodillos: eslabones que recorren el contorno piñón–corona */
  function crearCadena(E) {
    const rs = 0.1, fs = 0.04, zc = -0.084, A = FSPR, B = REAR;
    const d = [B[0] - A[0], B[1] - A[1]], D = Math.hypot(d[0], d[1]), th = Math.atan2(d[1], d[0]), be = Math.acos((fs - rs) / D);
    let nt = th + be, nb = th - be; if (Math.sin(nt) < Math.sin(nb)) { const t = nt; nt = nb; nb = t; }
    const pt = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    const tau = Math.PI * 2, dec = (a0, a1) => (((a0 - a1) % tau) + tau) % tau;
    const pts = [];
    const line = (p0, p1) => { for (let i = 0; i < 60; i++) pts.push([p0[0] + (p1[0] - p0[0]) * i / 60, p0[1] + (p1[1] - p0[1]) * i / 60]); };
    const arc = (c, r, a0, a1) => { const sp = dec(a0, a1), n = Math.max(8, Math.ceil(sp * r / 0.004)); for (let i = 0; i < n; i++) pts.push(pt(c, r, a0 - sp * i / n)); };
    line(pt(B, rs, nt), pt(A, fs, nt)); arc(A, fs, nt, nb); line(pt(A, fs, nb), pt(B, rs, nb)); arc(B, rs, nb, nt);
    const cum = [0]; for (let i = 1; i <= pts.length; i++) { const p = pts[i % pts.length], q = pts[i - 1]; cum.push(cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1])); }
    const L = cum[pts.length], N = Math.round(L / 0.0127), pitch = L / N;
    const at = (s) => { s = ((s % L) + L) % L; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
      const p0 = pts[lo % pts.length], p1 = pts[(lo + 1) % pts.length], u = (s - cum[lo]) / Math.max(1e-6, cum[lo + 1] - cum[lo]);
      return { p: [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u], a: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) }; };
    // un eslabón: dos placas y un rodillo
    const plato = GEO.unir([
      { g: GEO.caja([0, 0, 0.0075], [0.0165, 0.0085, 0.0018]) }, { g: GEO.caja([0, 0, -0.0075], [0.0165, 0.0085, 0.0018]) },
      { g: GEO.capsula([-0.00635, 0, -0.009], [-0.00635, 0, 0.009], 0.0034, 0.0034, 1, 10, 6) }
    ]);
    const links = [];
    for (let i = 0; i < N; i++) { const m = E.malla(plato, { color: [0.32, 0.31, 0.3], metal: 0.85, rough: 0.38 }, "Cadena"); m.espejo = true; links.push(m); }
    function actualizar(mundo, s, ex) {
      const off = ex > 0 ? M4.trans(0, -0.25 * Math.min(1, ex * 1.3), -0.25 * Math.min(1, ex * 1.3)) : M4.ident();
      links.forEach((m, i) => { const q = at(s + i * pitch); m.model = M4.mul(mundo, M4.mul(off, M4.mul(M4.trans(q.p[0], q.p[1], zc), M4.rotZ(q.a)))); });
    }
    return { meshes: links, actualizar };
  }

  /* Piloto en posición deportiva (sobre las medidas reales de asiento, manubrio y estribos) */
  function crearPiloto(E) {
    const traje = { color: [0.018, 0.018, 0.02], metal: 0.0, rough: 0.62, coat: 0.12 };
    const panel = { color: [0.075, 0.075, 0.08], metal: 0.0, rough: 0.55 };
    const rojo = { color: [0.75, 0.05, 0.06], metal: 0.0, rough: 0.35, coat: 0.4 };
    const casco = { color: [0.86, 0.86, 0.87], metal: 0.05, rough: 0.18, coat: 1.0 };
    const visor = { color: [0.02, 0.02, 0.025], metal: 0.9, rough: 0.05 };
    const out = [];
    const add = (g, mat, n) => { const m = E.malla(g, mat, n || "Piloto"); m.capa = "piloto"; out.push(m); return m; };
    const lados = [1, -1];
    const cad = [-0.27, 0.985, 0];               // cadera
    const hom = [0.07, 1.33, 0];                 // base del cuello / hombros
    const cab = [0.205, 1.455, 0];               // centro del casco
    // pelvis y torso
    add(GEO.elipsoide([-0.24, 1.0, 0], [0.17, 0.12, 0.175]), traje);
    const dir = V3.norm(V3.sub(hom, cad)), lat = [0, 0, 1], nrm = V3.norm(V3.cross(lat, dir));
    add(GEO.elipsoide(V3.lerp(cad, hom, 0.5), [0.25, 0.135, 0.19], [dir, nrm, lat], 36, 22), traje);
    add(GEO.elipsoide(V3.add(V3.lerp(cad, hom, 0.55), V3.mul(nrm, 0.07)), [0.2, 0.08, 0.12], [dir, nrm, lat]), panel);           // joroba aerodinámica
    add(GEO.elipsoide(V3.add(V3.lerp(cad, hom, 0.5), V3.mul(nrm, -0.01)), [0.26, 0.137, 0.06], [dir, nrm, lat], 30, 14, (p) => p[1] > 0), rojo); // franja
    add(GEO.capsula([0.07, 1.335, -0.17], [0.07, 1.335, 0.17], 0.075, 0.075), traje);   // hombros
    add(GEO.capsula(hom, [0.16, 1.41, 0], 0.055, 0.05), traje);                          // cuello
    // casco
    const fw = V3.norm([1, -0.28, 0]), cu = V3.norm(V3.cross([0, 0, 1], fw));
    add(GEO.elipsoide(cab, [0.152, 0.14, 0.13], [fw, cu, [0, 0, 1]], 40, 28), casco);
    add(GEO.elipsoide(V3.add(cab, [0.012, 0.0, 0]), [0.156, 0.144, 0.134], [fw, cu, [0, 0, 1]], 40, 28,
      (p) => { const d = V3.sub(p, cab); return V3.dot(d, fw) > 0.07 && Math.abs(d[2]) < 0.105 && V3.dot(d, cu) > -0.035 && V3.dot(d, cu) < 0.05; }), visor);
    add(GEO.elipsoide(V3.add(cab, V3.add(V3.mul(fw, -0.02), V3.mul(cu, 0.02))), [0.153, 0.141, 0.131], [fw, cu, [0, 0, 1]], 40, 28,
      (p) => { const d = V3.sub(p, cab); return Math.abs(d[2]) < 0.03 && V3.dot(d, cu) > 0.06; }), rojo);
    add(GEO.elipsoide(V3.add(cab, [-0.1, 0.07, 0]), [0.07, 0.03, 0.05], [fw, cu, [0, 0, 1]]), casco);   // alerón trasero del casco
    lados.forEach((sz) => {
      const z = (v) => [v[0], v[1], v[2] * sz];
      // brazos
      const sh = z([0.075, 1.33, 0.18]), el = z([0.115, 1.12, 0.29]), gr = z([0.31, 1.035, 0.33]);
      add(GEO.capsula(sh, el, 0.062, 0.052), traje);
      add(GEO.capsula(el, V3.lerp(el, gr, 0.86), 0.05, 0.042), traje);
      add(GEO.capsula(V3.lerp(sh, el, 0.15), V3.lerp(sh, el, 0.85), 0.064, 0.055, 1, 20, 10), panel);
      add(GEO.elipsoide(V3.lerp(el, gr, 0.97), [0.06, 0.042, 0.05], [V3.norm(V3.sub(gr, el)), [0, 1, 0], [0, 0, 1]]), traje);   // guante
      add(GEO.elipsoide(el, [0.06, 0.06, 0.06]), panel);    // codera
      // piernas
      const hp = z([-0.24, 0.99, 0.12]), kn = z([0.11, 0.82, 0.215]), an = z([-0.12, 0.36, 0.205]);
      add(GEO.capsula(hp, kn, 0.092, 0.07), traje);
      add(GEO.capsula(kn, an, 0.066, 0.05), traje);
      add(GEO.elipsoide(kn, [0.075, 0.075, 0.07]), panel);      // rodillera
      add(GEO.elipsoide(V3.add(kn, z([0.0, -0.02, 0.05])), [0.05, 0.04, 0.03]), rojo);     // deslizador
      add(GEO.elipsoide(z([-0.075, 0.30, 0.205]), [0.13, 0.065, 0.055], [V3.norm([1, -0.35, 0]), V3.norm([0.35, 1, 0]), [0, 0, 1]]), traje);   // bota
      add(GEO.capsula(V3.lerp(kn, an, 0.6), an, 0.058, 0.055), panel);
    });
    return out;
  }

  window.MOTO = { crearMoto, FRONT, REAR };
})();
