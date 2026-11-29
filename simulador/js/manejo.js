/* ==================================================================
 *  manejo.js — Pista de pruebas: la moto anda de verdad
 *
 *  Dos usos:
 *   1. Mini juego (modo "libre"): misiones cortas para entender cómo
 *      funciona la moto andando: encender, embrague, marchas, frenar
 *      antes de la curva e inclinarse. Con los mismos controles del
 *      simulador (W, Espacio, Shift, ↑ ↓, E) y A D o ← → para girar.
 *   2. Prueba de manejo (modo "prueba"): después de un arreglo, se
 *      rueda la moto y una lista revisa si el arreglo funcionó, con el
 *      estado REAL de la moto (piezas que falten, frenos, temperatura,
 *      batería…). Nada se inventa: lo decide la simulación.
 *
 *  Cómo se mueve: la moto se queda en el centro de la escena (así sus
 *  mecanismos, sombras y cámara siguen igual) y lo que se mueve es la
 *  pista, al revés. La moto solo se inclina en las curvas.
 *  La forma de la pista y la dinámica están en js/pista.js.
 * ================================================================== */
import * as THREE from "three";
import * as P from "./pista.js";

const KMH = 3.6;
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function crearManejo(ctx) {
  /* ctx: { scene, camera, controls, renderer, sim, CFG, flyTo(t,p,dur), setGear(g), toggleEngine(), flash(t), estado(),
            fx(), LS, IS_CHALLENGE, motoObjetos(), preparar(on, opts), app } */
  const { scene, sim } = ctx;
  let activo = false, modo = "libre", opciones = {};
  let pista = null, mundo = null, recursos = null;
  const moto = { x: 0, z: 0, psi: 0, incl: 0, u: 0, recorrido: 0 };
  let iCerca = 0, lateral = 0, fueraVia = false, dirAuto = false, camI = 0, rayos = false;
  const teclas = { izq: false, der: false, tIzq: false, tDer: false };
  let objetosMoto = [];
  let guardado = null;
  /* Grupo que inclina la moto en las curvas: durante el manejo las piezas de la moto viven aquí */
  const pivote = new THREE.Group(); pivote.name = "Moto_Inclinacion";

  /* ---------------- Texturas dibujadas (sin archivos) ---------------- */
  const maxAniso = () => { try { return ctx.renderer.capabilities.getMaxAnisotropy(); } catch (e) { return 4; } };
  function lienzo(w, h, dibujar, rep = [1, 1], wrap = true) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; dibujar(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    t.anisotropy = Math.min(8, maxAniso());
    return t;
  }
  let semilla = 7;
  const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const texPasto = () => lienzo(256, 256, (g, w, h) => {
    g.fillStyle = "#4d7631"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = rnd(); g.fillStyle = v < 0.33 ? "#3f6627" : v < 0.66 ? "#5a873a" : "#6b9446";
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 2 + rnd() * 4);
    }
    for (let i = 0; i < 14; i++) { g.fillStyle = "rgba(120,100,50,.10)"; g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 16, 0, 7); g.fill(); }
  });
  const texAsfalto = () => lienzo(256, 512, (g, w, h) => {
    g.fillStyle = "#3a3c40"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 44 + rnd() * 40; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
    g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(w * 0.25, 0, w * 0.1, h); g.fillRect(w * 0.65, 0, w * 0.1, h);   // huellas de llantas
    g.fillStyle = "#e9e9e4"; g.fillRect(w * 0.03, 0, w * 0.022, h); g.fillRect(w * 0.948, 0, w * 0.022, h);      // líneas de borde
    g.fillStyle = "#f2c230"; g.fillRect(w * 0.492, 0, w * 0.016, h * 0.4);                                       // línea central a trazos
  }, [1, 1]);
  const texBordillo = () => lienzo(32, 128, (g, w, h) => { g.fillStyle = "#d8261e"; g.fillRect(0, 0, w, h / 2); g.fillStyle = "#f4f4f0"; g.fillRect(0, h / 2, w, h / 2); });
  const texCuadros = () => lienzo(256, 64, (g, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#111" : "#f4f4f0"; g.fillRect(i * 16, j * 16, 16, 16); } }, [1, 1], false);
  const texCielo = () => {
    const c = document.createElement("canvas"); c.width = 8; c.height = 512; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#5d8fcf"); gr.addColorStop(0.45, "#9cc0e6"); gr.addColorStop(0.62, "#cfdde8"); gr.addColorStop(1, "#c4cfc0");
    g.fillStyle = gr; g.fillRect(0, 0, 8, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const texPancarta = () => lienzo(1024, 128, (g, w, h) => {
    g.fillStyle = "#15171b"; g.fillRect(0, 0, w, h); g.fillStyle = "#e8553f"; g.fillRect(0, h - 14, w, 14);
    g.fillStyle = "#fff"; g.font = "800 66px system-ui, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("DER · PISTA DE PRUEBAS", w / 2, h / 2 - 4);
  }, [1, 1], false);
  const texTabla = (n) => lienzo(128, 192, (g, w, h) => {
    g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, w, h); g.fillStyle = "#d8261e"; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22);
    g.fillStyle = "#111"; g.font = "800 76px system-ui, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, w / 2, h / 2 + 2);
  }, [1, 1], false);
  const texVelocidad = (n) => lienzo(256, 256, (g, w, h) => {
    g.fillStyle = "#d8261e"; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill();
    g.fillStyle = "#111"; g.font = "800 104px system-ui, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 128, 120);
    g.font = "700 30px system-ui, Arial, sans-serif"; g.fillText("km/h", 128, 190);
  }, [1, 1], false);
  const texFlecha = (derecha) => lienzo(256, 128, (g, w, h) => {
    g.fillStyle = "#f2c230"; g.fillRect(0, 0, w, h); g.fillStyle = "#111";
    for (let k = 0; k < 3; k++) {
      const x0 = 40 + k * 66; g.beginPath();
      if (derecha) { g.moveTo(x0, 16); g.lineTo(x0 + 26, 16); g.lineTo(x0 + 62, 64); g.lineTo(x0 + 26, 112); g.lineTo(x0, 112); g.lineTo(x0 + 36, 64); }
      else { g.moveTo(w - x0, 16); g.lineTo(w - x0 - 26, 16); g.lineTo(w - x0 - 62, 64); g.lineTo(w - x0 - 26, 112); g.lineTo(w - x0, 112); g.lineTo(w - x0 - 36, 64); }
      g.closePath(); g.fill();
    }
  }, [1, 1], false);

  /* ---------------- Construcción del mundo (una sola vez) ---------------- */
  function geoDe(c, conNormal = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(c.pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(c.uv, 2));
    if (conNormal) { const nor = new Float32Array(c.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); }
    g.setIndex(c.idx);
    return g;
  }
  /* Grupo orientado con la vía en el punto i: X = hacia adelante, Z = a la derecha */
  function enVia(i, lateralM, obj) {
    const [lx, lz] = P.izquierda(pista, i);
    obj.position.set(pista.x[i] + lx * lateralM, 0, pista.z[i] + lz * lateralM);
    obj.rotation.y = pista.psi[i];
    return obj;
  }
  /* Letrero que mira hacia la moto que llega (hacia -X del grupo) */
  function cartel(tex, w, h, alto, poste = true) {
    const g = new THREE.Group();
    const cara = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xe6e6e6, toneMapped: false }));
    cara.rotation.y = -Math.PI / 2; cara.position.y = alto; g.add(cara);
    const dorso = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0x6b7078, roughness: 0.7 }));
    dorso.rotation.y = Math.PI / 2; dorso.position.set(0.02, alto, 0); g.add(dorso);
    if (poste) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, alto, 8), new THREE.MeshStandardMaterial({ color: 0x9aa1aa, metalness: 0.6, roughness: 0.4 })); p.position.set(0.04, alto / 2 - h / 2 + 0.02, 0); g.add(p); }
    return g;
  }

  function construir() {
    pista = P.crearPista();
    const deco = P.escenografia(pista), L = deco.limites;
    mundo = new THREE.Group(); mundo.name = "Pista_Pruebas"; mundo.visible = false; scene.add(mundo);
    recursos = { cielo: texCielo() };

    /* Pasto */
    const tp = texPasto(); tp.repeat.set(1600 / 7, 1600 / 7);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tp, roughness: 1, metalness: 0 }));
    pasto.position.set(L.cx, -0.08, L.cz);   // cada capa a su altura: sin parpadeo a lo lejos pasto.receiveShadow = true; mundo.add(pasto);

    /* Vía: asfalto con líneas (la textura se repite cada 10 m) */
    const via = new THREE.Mesh(geoDe(P.cinta(pista, P.ANCHO / 2, -P.ANCHO / 2, 0, 10)), new THREE.MeshStandardMaterial({ map: texAsfalto(), roughness: 0.92, metalness: 0 }));
    via.receiveShadow = true; mundo.add(via);
    /* Berma de tierra a los lados (suaviza el borde con el pasto) */
    const berma = new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 1 });
    [[P.ANCHO / 2 + 1.6, P.ANCHO / 2], [-P.ANCHO / 2, -P.ANCHO / 2 - 1.6]].forEach(([a, b]) => { const m = new THREE.Mesh(geoDe(P.cinta(pista, a, b, -0.03, 10)), berma); m.receiveShadow = true; mundo.add(m); });
    /* Bordillos rojo y blanco en las curvas */
    const tb = texBordillo(), matB = new THREE.MeshStandardMaterial({ map: tb, roughness: 0.7 });
    P.tramosBordillo(pista).forEach(([a, b]) => {
      [[P.ANCHO / 2 + P.BORDILLO, P.ANCHO / 2], [-P.ANCHO / 2, -P.ANCHO / 2 - P.BORDILLO]].forEach(([la, lb]) => {
        const m = new THREE.Mesh(geoDe(P.cinta(pista, la, lb, 0.006, 2, a, b)), matB); m.receiveShadow = true; mundo.add(m);
      });
    });
    /* Línea de meta a cuadros y pórtico con pancarta */
    const meta = new THREE.Mesh(geoDe(P.cinta(pista, P.ANCHO / 2, -P.ANCHO / 2, 0.004, 2, 0, 2)), new THREE.MeshStandardMaterial({ map: texCuadros(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mundo.add(meta);
    {
      const g = new THREE.Group(), acero = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.5, roughness: 0.5 });
      const ancho = P.ANCHO + 3.6;
      for (const s of [-1, 1]) { const poste = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.8, 0.4), acero); poste.position.set(0, 2.9, s * ancho / 2); g.add(poste); }
      const viga = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.0, ancho + 0.4), acero); viga.position.y = 5.5; g.add(viga);
      const tex = texPancarta();
      for (const lado of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(ancho - 0.6, 0.86), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        p.rotation.y = lado < 0 ? -Math.PI / 2 : Math.PI / 2; p.position.set(lado * 0.19, 5.5, 0); g.add(p);
      }
      mundo.add(enVia(1, 0, g));
    }
    /* Árboles (pinos y frondosos) en dos mallas instanciadas */
    {
      const tronco = new THREE.CylinderGeometry(0.16, 0.24, 1, 6); tronco.translate(0, 0.5, 0);
      const pino = new THREE.ConeGeometry(1, 1, 7); pino.translate(0, 0.5, 0);
      const copa = new THREE.IcosahedronGeometry(1, 0); copa.translate(0, 1, 0);
      const arb = deco.arboles, nP = arb.filter((a) => a.tipo === 0).length;
      const mT = new THREE.InstancedMesh(tronco, new THREE.MeshStandardMaterial({ color: 0x5b4532, roughness: 1 }), arb.length);
      const mP = new THREE.InstancedMesh(pino, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), Math.max(1, nP));
      const mC = new THREE.InstancedMesh(copa, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), Math.max(1, arb.length - nP));
      const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), esc3 = new THREE.Vector3(), col = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
      let ip = 0, ic = 0;
      arb.forEach((a, i) => {
        q.setFromAxisAngle(Y, a.giro);
        const altoT = a.tipo === 0 ? a.alto * 0.25 : a.alto * 0.45;
        M4.compose(pos.set(a.x, 0, a.z), q, esc3.set(a.ancho * 0.8, altoT, a.ancho * 0.8)); mT.setMatrixAt(i, M4);
        col.setHSL(0.27 + a.tono * 0.07, 0.42 + a.tono * 0.15, 0.2 + a.tono * 0.1);
        if (a.tipo === 0) { M4.compose(pos.set(a.x, altoT * 0.75, a.z), q, esc3.set(a.ancho * 2.2, a.alto * 0.8, a.ancho * 2.2)); mP.setMatrixAt(ip, M4); mP.setColorAt(ip, col); ip++; }
        else { M4.compose(pos.set(a.x, altoT * 0.8, a.z), q, esc3.set(a.ancho * 2.6, a.alto * 0.32, a.ancho * 2.6)); mC.setMatrixAt(ic, M4); mC.setColorAt(ic, col.offsetHSL(0.03, 0, 0.03)); ic++; }
      });
      [mT, mP, mC].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false; mundo.add(m); });
    }
    /* Conos en el vértice de las curvas cerradas */
    {
      const cono = new THREE.ConeGeometry(0.18, 0.55, 14); cono.translate(0, 0.3, 0);
      const base = new THREE.BoxGeometry(0.42, 0.04, 0.42); base.translate(0, 0.02, 0);
      const mC = new THREE.InstancedMesh(cono, new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.6 }), deco.conos.length);
      const mB = new THREE.InstancedMesh(base, new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 }), deco.conos.length);
      const M4 = new THREE.Matrix4();
      deco.conos.forEach((c, i) => { M4.makeTranslation(c.x, 0, c.z); mC.setMatrixAt(i, M4); mB.setMatrixAt(i, M4); });
      [mC, mB].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; mundo.add(m); });
    }
    /* Letreros: tablas de frenado, velocidad aconsejada y flechas */
    const cacheTex = {};
    deco.letreros.forEach((l) => {
      let g;
      if (l.tipo === "frena") g = cartel(cacheTex["f" + l.texto] || (cacheTex["f" + l.texto] = texTabla(l.texto)), 0.8, 1.2, 1.3);
      else if (l.tipo === "curva") g = cartel(cacheTex["c" + l.texto] || (cacheTex["c" + l.texto] = texVelocidad(l.texto)), 1.1, 1.1, 2.1);
      else g = cartel(cacheTex["a" + l.lado] || (cacheTex["a" + l.lado] = texFlecha(l.lado < 0)), 1.6, 0.8, 1.0);
      g.position.set(l.x, 0, l.z); g.rotation.y = l.psi; mundo.add(g);
    });
    /* Montañas lejanas (se pierden en la neblina) */
    {
      const mat = new THREE.MeshStandardMaterial({ color: 0x6f8696, roughness: 1, flatShading: true });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + rnd() * 0.2, r = 560 + rnd() * 120, h = 50 + rnd() * 90;
        const m = new THREE.Mesh(new THREE.ConeGeometry(90 + rnd() * 90, h, 6), mat);
        m.position.set(L.cx + Math.cos(a) * r, h / 2 - 2, L.cz + Math.sin(a) * r); m.rotation.y = rnd() * 3; mundo.add(m);
      }
    }
    /* Luz de exterior (cielo azul arriba, pasto abajo) y sol suave */
    recursos.hemi = new THREE.HemisphereLight(0xdcecff, 0x4e5f3c, 0.9); recursos.hemi.visible = false; scene.add(recursos.hemi);
    recursos.sol = new THREE.DirectionalLight(0xfff1dc, 1.1); recursos.sol.position.set(-40, 80, 30); recursos.sol.visible = false; scene.add(recursos.sol);
    recursos.curvas = pista.curvas.filter((c) => c.radio <= 45);
    recursos.deco = deco;
  }

  /* ---------------- Interfaz ---------------- */
  const ui = document.createElement("div");
  ui.id = "manejo-ui"; ui.hidden = true;
  ui.innerHTML = `
    <div class="mj-top">
      <div class="mj-tit"><b id="mj-titulo">Pista de pruebas</b><small id="mj-sub">Mini juego: mira cómo funciona la moto andando</small></div>
      <div class="mj-acc">
        <button class="mj-b" id="mj-cam" title="Cambiar la cámara (C)">🎥 <span>Detrás</span></button>
        <button class="mj-b" id="mj-rx" aria-pressed="false" title="Ver el motor por dentro mientras anda (I)">🔍 <span>Rayos X</span></button>
        <button class="mj-b" id="mj-auto" aria-pressed="false" title="Dirección automática: la moto sigue la vía y tú manejas acelerador, embrague, marchas y freno (G)">🧭 <span>Dirección: tú</span></button>
        <button class="mj-b mj-salir" id="mj-salir" title="Salir de la pista (Esc)">✕ <span>Salir</span></button>
      </div>
    </div>
    <aside class="mj-card" id="mj-lista" aria-live="polite"></aside>
    <div class="mj-aviso" id="mj-aviso" role="status" hidden></div>
    <button class="mj-b mj-volver" id="mj-volver" hidden>↩ Volver a la vía</button>
    <div class="mj-hud">
      <div class="mj-flujo" id="mj-flujo" aria-label="Camino de la fuerza"></div>
      <div class="mj-medidores">
        <div class="mj-mar"><b id="mj-gear">N</b><small>marcha</small></div>
        <div class="mj-vel"><b id="mj-kmh">0</b><small>km/h</small></div>
        <div class="mj-rpm"><div class="mj-rpm-bar"><i id="mj-rpm-fill"></i></div><span><b id="mj-rpm">0</b> rpm</span>
          <div class="mj-ciclo" id="mj-ciclo"><span>Admisión</span><span>Compresión</span><span>Explosión</span><span>Escape</span></div></div>
      </div>
      <p class="mj-estado" id="mj-estado"></p>
      <div class="mj-ind"><span id="mj-temp">🌡 85 °C</span><span id="mj-volt">🔋 12,6 V</span><span id="mj-incl">↔ 0°</span><span id="mj-vuelta">⏱ 0:00.0</span></div>
    </div>
    <div class="mj-teclas"><kbd>E</kbd> motor · <kbd>W</kbd> acelera · <kbd>Espacio</kbd> frena · <kbd>Shift</kbd> embrague · <kbd>↑</kbd><kbd>↓</kbd> marchas · <kbd>A</kbd><kbd>D</kbd> giran · <kbd>C</kbd> cámara</div>
    <div class="mj-tactil" aria-label="Controles táctiles">
      <div class="mj-izq">
        <button class="mj-t" data-t="izq" aria-label="Girar a la izquierda">◀</button>
        <button class="mj-t" data-t="der" aria-label="Girar a la derecha">▶</button>
      </div>
      <div class="mj-der">
        <button class="mj-t mj-chico" data-t="motor">⏻<small>Motor</small></button>
        <button class="mj-t mj-chico" data-t="bajar">−<small>Marcha</small></button>
        <button class="mj-t mj-chico" data-t="subir">+<small>Marcha</small></button>
        <button class="mj-t" data-t="embrague">Embrague</button>
        <button class="mj-t mj-freno" data-t="freno">Freno</button>
        <button class="mj-t mj-gas" data-t="gas">Gas</button>
      </div>
    </div>
    <div class="mj-modal" id="mj-fin" hidden></div>`;
  (ctx.app || document.body).appendChild(ui);
  const $ = (s) => ui.querySelector(s);
  const el = { gear: $("#mj-gear"), kmh: $("#mj-kmh"), rpm: $("#mj-rpm"), fill: $("#mj-rpm-fill"), ciclo: [...ui.querySelectorAll("#mj-ciclo span")], estado: $("#mj-estado"),
    temp: $("#mj-temp"), volt: $("#mj-volt"), incl: $("#mj-incl"), vuelta: $("#mj-vuelta"), flujo: $("#mj-flujo"), lista: $("#mj-lista"), aviso: $("#mj-aviso"), fin: $("#mj-fin"), volver: $("#mj-volver") };

  /* Avisos grandes en el centro (se van solos) */
  let avisoT = 0;
  function aviso(txt, tipo = "", seg = 3.2) { el.aviso.textContent = txt; el.aviso.className = "mj-aviso " + tipo; el.aviso.hidden = false; avisoT = seg; }

  /* ---------------- Cámaras ---------------- */
  const CAMARAS = [
    { n: "Detrás", t: [1.1, 0.72, 0], p: [-3.4, 1.5, -0.7] },
    { n: "Lado", t: [0.05, 0.45, 0], p: [0.15, 0.62, -2.5], rayos: true },
    { n: "Motor", t: [0.05, 0.38, 0], p: [0.3, 0.55, -1.45], rayos: true },
    { n: "Frente", t: [0, 0.6, 0], p: [2.6, 0.85, 0.9] }
  ];
  function ponerCamara(i, dur = 0.9) {
    camI = (i + CAMARAS.length) % CAMARAS.length; const c = CAMARAS[camI];
    ctx.flyTo(new THREE.Vector3(...c.t), new THREE.Vector3(...c.p), dur);
    $("#mj-cam span").textContent = c.n;
    if (c.rayos && !rayos) ponerRayos(true);
  }
  function ponerRayos(on) { rayos = on; ctx.rayosX(on); const b = $("#mj-rx"); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); }
  function ponerAuto(on) {
    dirAuto = on; const b = $("#mj-auto"); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on);
    b.querySelector("span").textContent = on ? "Dirección: automática" : "Dirección: tú";
    try { ctx.LS.set("manejoAuto", on); } catch (e) { /* nada */ }
  }

  /* ---------------- Misiones del mini juego ---------------- */
  const MISIONES = [
    { t: "Enciende el motor", a: "Tecla E o el botón ⏻. El motor de arranque hace girar el cigüeñal hasta que hay compresión y chispa.", ok: () => sim.on },
    { t: "Aprieta el embrague y mete primera", a: "Mantén Shift (embrague) y pulsa ↑. Con el embrague apretado el motor queda separado de la caja: por eso la marcha entra suave.", ok: () => sim.gear >= 1 },
    { t: "Suelta el embrague y acelera suave", a: "Suelta Shift y mantén W. El embrague patina un momento hasta que el motor y la rueda giran a la par.", ok: () => sim.v > 3 },
    { t: "Sube hasta tercera", a: "Cuando pase de 7.000 rpm: Shift + ↑. Marcha corta = más fuerza; marcha larga = más velocidad con menos rpm.", ok: () => sim.gear >= 3 && sim.v > 6 },
    { t: "Llega a 60 km/h", a: "Sigue subiendo de marcha en la recta. Prueba la cámara «Lado» (C): verás la cadena moviendo la rueda y el pistón por dentro.", ok: () => sim.v * KMH >= 60 },
    { t: "Frena antes de una curva cerrada", a: "Frena (Espacio) en la recta, entre las tablas 100 y 50, y entra a la velocidad del letrero redondo. En la curva la moto se inclina más cuanto más rápido vas.", ok: () => juego.curvasBien >= 1 },
    { t: "Completa una vuelta", a: "Sigue la vía hasta la meta. Si te sales, el pasto frena la moto.", ok: () => juego.vueltas >= 1 }
  ];
  const juego = { mision: 0, vueltas: 0, curvasBien: 0, tVuelta: 0, corriendo: false, mejor: 0, mitad: false, prevI: 0 };

  /* ---------------- Prueba de manejo (después de un arreglo) ---------------- */
  let prueba = null;
  function nuevaPrueba() {
    const items = [
      { id: "motor", t: "El motor enciende" },
      { id: "avanza", t: "Avanza en primera" },
      { id: "cambios", t: "Sube hasta tercera" },
      { id: "frena", t: "Frena desde más de 30 km/h hasta parar" },
      { id: "luces", t: "Faro y piloto encendidos" },
      { id: "bateria", t: "La batería carga (más de 13 V)" },
      { id: "temp", t: "La temperatura se mantiene normal" },
      { id: "recorrido", t: "Recorre 400 m" }
    ];
    if (opciones.origen === "aceite") items.splice(1, 0, { id: "aceite", t: "Testigo de aceite apagado y sin goteo" });
    return { items: items.map((i) => Object.assign(i, { estado: "pend", nota: "" })), intentoMotor: false, intentoMarcha: false, tGas: 0, freno: null,
      tMotor: 0, tVolt: 0, tempMax: 0, metros: 0, terminada: false, cierre: 0 };
  }
  const item = (id) => prueba && prueba.items.find((i) => i.id === id);
  function marcar(id, estado, nota = "") {
    const it = item(id); if (!it || it.estado === estado || it.estado === "mal") return;
    it.estado = estado; it.nota = nota; pintarLista();
    if (estado === "ok") ctx.sfx && ctx.sfx("encaje");
    if (estado === "mal") aviso("✘ " + it.t + ": " + nota, "mal", 4.5);
  }
  function revisarPrueba(dt) {
    const pr = prueba; if (!pr || pr.terminada) return;
    const f = ctx.fx() || {}, s = sim, i = s.info || {};
    /* Motor */
    if (s.on) { marcar("motor", "ok"); pr.tMotor += dt; }
    else if (pr.intentoMotor && f.noStart) marcar("motor", "mal", f.why || "El motor no arranca.");
    /* Aceite (el cambio ya se hizo: al encender, el testigo se apaga) */
    if (pr.tMotor > 3) marcar("aceite", "ok");
    /* Avanza */
    if (s.gear >= 1 && i.engaged && s.v > 2) marcar("avanza", "ok");
    if (s.on && s.gear >= 1 && !i.clutchPulled && s.thr > 0.5 && s.v < 0.5) pr.tGas += dt; else pr.tGas = 0;
    if (pr.tGas > 2.5 && (f.noDrive || f.noRoll)) marcar("avanza", "mal", f.noRoll ? "La rueda no puede girar: falta una pieza de la rueda." : "El motor acelera pero la fuerza no llega a la rueda (transmisión).");
    /* Cambios */
    if (s.gear >= 3 && s.v > 5) marcar("cambios", "ok");
    if (pr.intentoMarcha && f.noShift) marcar("cambios", "mal", "No se puede cambiar de marcha: falta la palanca de cambios.");
    /* Frenos: se mide la desaceleración de una frenada desde más de 30 km/h */
    if (!pr.freno && s.brk > 0.6 && s.v > 8.3) pr.freno = { v0: s.v, d: 0 };
    if (pr.freno) {
      pr.freno.d += s.v * dt;
      if (s.brk < 0.3 && s.v > 1.5) pr.freno = null;                   // soltó el freno antes de parar: no cuenta
      else if (s.v < 0.8) {
        const dec = (pr.freno.v0 * pr.freno.v0 - s.v * s.v) / (2 * Math.max(0.5, pr.freno.d));
        const txt = `de ${Math.round(pr.freno.v0 * KMH)} km/h a 0 en ${pr.freno.d.toFixed(1)} m`;
        if (dec >= 3.5) marcar("frena", "ok", txt); else marcar("frena", "mal", `Frena muy poco: ${txt}. Revisa discos, pinzas y el circuito hidráulico.`);
        pr.freno = null;
      }
    }
    /* Luces */
    if (s.on && pr.tMotor > 1) { if (f.noFaro || f.noPiloto) marcar("luces", "mal", f.noFaro ? "El faro no enciende: no ves ni te ven." : "El piloto trasero no enciende: no te ven de noche ni al frenar."); else marcar("luces", "ok"); }
    /* Batería */
    if (s.on && (s.volt || 0) >= 13.2) pr.tVolt += dt; else pr.tVolt = 0;
    if (pr.tVolt > 2) marcar("bateria", "ok");
    if (f.drain && pr.tMotor > 1 && (!s.on || (s.volt || 12.6) < 12)) marcar("bateria", "mal", "La batería no carga y se agota: revisa el regulador-rectificador.");
    /* Temperatura: se mide después de 8 s encendido (si el motor venía caliente del arreglo, primero se estabiliza) */
    if (s.on && pr.tMotor > 8) pr.tempMax = Math.max(pr.tempMax, s.temp || 85);
    if (pr.tMotor > 8 && (s.temp || 85) > 105) marcar("temp", "mal", `Llegó a ${Math.round(s.temp)} °C: la refrigeración no funciona.`);
    else if (pr.tMotor > 25 && pr.tempMax < 100) marcar("temp", "ok", `Máximo ${Math.round(pr.tempMax)} °C`);
    /* Recorrido */
    if (s.on) pr.metros += s.v * dt;
    if (pr.metros >= 400) marcar("recorrido", "ok");
    /* ¿Terminó? */
    const malos = pr.items.filter((x) => x.estado === "mal"), pend = pr.items.filter((x) => x.estado === "pend");
    if (malos.length || !pend.length) { pr.cierre += dt; if (pr.cierre > (malos.length ? 2.2 : 1.2)) terminarPrueba(); }
  }
  function terminarPrueba() {
    const pr = prueba; if (!pr || pr.terminada) return;
    pr.terminada = true;
    const malos = pr.items.filter((x) => x.estado === "mal"), bien = !malos.length;
    try { ctx.sfx && ctx.sfx(bien ? "logro" : "error"); } catch (e) { /* nada */ }
    el.fin.innerHTML = `<div class="mj-modal-card ${bien ? "ok" : "mal"}">
        <div class="mj-big">${bien ? "✔" : "✘"}</div>
        <h2>${bien ? "¡El arreglo funcionó!" : "El arreglo todavía no funciona"}</h2>
        <p>${bien ? "En la prueba de manejo la moto arrancó, avanzó, cambió de marcha, frenó bien y no se calentó." : "La prueba de manejo encontró esto:"}</p>
        <ul class="mj-res">${pr.items.map((x) => `<li class="${x.estado}"><i>${x.estado === "ok" ? "✔" : x.estado === "mal" ? "✘" : "–"}</i><span>${esc(x.t)}${x.nota ? `<small>${esc(x.nota)}</small>` : ""}</span></li>`).join("")}</ul>
        ${bien ? "" : `<p class="mj-nota">Vuelve al taller, revisa la pieza que falta o quedó mal y haz otra prueba.</p>`}
        <div class="mj-fila"><button class="mj-b mj-prim" data-fin="salir">${opciones.origen === "desafio" ? "Volver al desafío" : opciones.origen === "libre" ? "Salir" : "Volver al taller"}</button>
          <button class="mj-b" data-fin="seguir">Seguir manejando</button></div></div>`;
    el.fin.hidden = false;
    if (opciones.alTerminar) try { opciones.alTerminar({ ok: bien, items: pr.items.map((x) => ({ id: x.id, estado: x.estado, nota: x.nota })) }); } catch (e) { /* nada */ }
  }
  el.fin.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fin]"); if (!b) return;
    el.fin.hidden = true;
    if (b.dataset.fin === "salir") salir();
    else { modo = "libre"; prueba = null; pintarLista(); $("#mj-titulo").textContent = "Pista de pruebas"; $("#mj-sub").textContent = "Manejo libre"; }
  });

  /* ---------------- Lista de la izquierda (misiones o prueba) ---------------- */
  function pintarLista() {
    if (modo === "prueba" && prueba) {
      const hechos = prueba.items.filter((x) => x.estado === "ok").length;
      el.lista.innerHTML = `<h3>Prueba de manejo <small>${hechos}/${prueba.items.length}</small></h3>
        <p class="mj-intro">${esc(opciones.titulo ? "Después de: " + opciones.titulo + ". " : "")}Rueda la moto como lo harías al entregarla: la lista se marca sola con lo que pasa de verdad.</p>
        <ul>${prueba.items.map((x) => `<li class="${x.estado}"><i>${x.estado === "ok" ? "✔" : x.estado === "mal" ? "✘" : "○"}</i><span>${esc(x.t)}${x.id === "recorrido" && x.estado === "pend" ? ` <small>${Math.round(prueba.metros)} m</small>` : ""}${x.nota && x.estado === "ok" ? ` <small>${esc(x.nota)}</small>` : ""}</span></li>`).join("")}</ul>`;
      return;
    }
    const m = MISIONES[juego.mision];
    el.lista.innerHTML = m
      ? `<h3>Misión ${juego.mision + 1} de ${MISIONES.length}</h3><p class="mj-mis">${esc(m.t)}</p><p class="mj-ayuda">${esc(m.a)}</p>
         <div class="mj-pasos">${MISIONES.map((_, k) => `<i class="${k < juego.mision ? "ok" : k === juego.mision ? "now" : ""}"></i>`).join("")}</div>`
      : `<h3>¡Misiones completas!</h3><p class="mj-ayuda">Ahora haz tu mejor vuelta. Cambia de cámara (C) y mira la cadena, el embrague y el pistón mientras la moto anda.</p>
         <p class="mj-mis">Vueltas: ${juego.vueltas}${juego.mejor ? ` · Mejor: ${fmtT(juego.mejor)}` : ""}</p>`;
  }
  function revisarMisiones() {
    const m = MISIONES[juego.mision]; if (!m) return;
    if (m.ok()) {
      juego.mision++; try { ctx.sfx && ctx.sfx("encaje"); } catch (e) { /* nada */ }
      aviso(juego.mision < MISIONES.length ? "✔ " + m.t : "🏁 ¡Completaste todas las misiones!", "ok", 2.4);
      pintarLista();
    }
  }

  /* ---------------- Camino de la fuerza (abajo) ---------------- */
  let flujoPrev = "";
  function pintarFlujo() {
    const s = sim, i = s.info || {}, f = ctx.fx() || {};
    const gira = s.rpm > 50, une = i.engaged && !i.clutchPulled, pasa = gira && une && !f.noDrive;
    const emb = i.clutchPulled ? ["apretado", "corta"] : i.slip ? ["patinando", "medio"] : s.gear > 0 ? ["unido", pasa ? "pasa" : "corta"] : ["—", ""];
    const nodos = [
      ["Motor", gira ? `${Math.round(s.rpm / 100) * 100} rpm` : s.starting ? "arrancando" : "apagado", gira ? "pasa" : ""],
      ["Embrague", emb[0], emb[1]],
      ["Caja", s.gear === 0 ? "neutro" : `${s.gear}ª`, s.gear > 0 && pasa ? "pasa" : s.gear === 0 ? "corta" : ""],
      ["Cadena", f.noDrive ? "no transmite" : s.v > 0.3 ? "girando" : "quieta", f.noDrive ? "rota" : pasa || s.v > 0.3 ? "pasa" : ""],
      ["Rueda", `${Math.round(s.v * KMH)} km/h`, s.v > 0.3 ? "pasa" : ""]
    ];
    const html = nodos.map(([n, v, c], k) => `${k ? `<b class="fl ${c === "pasa" && nodos[k - 1][2] === "pasa" ? "on" : ""}">›</b>` : ""}<span class="${c}"><em>${n}</em>${v}</span>`).join("");
    if (html !== flujoPrev) { el.flujo.innerHTML = html; flujoPrev = html; }
  }

  /* ---------------- Entradas ---------------- */
  function alTecla(e) {
    if (!activo) return;
    const k = e.key.toLowerCase();
    if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
    const bloquear = () => { e.stopImmediatePropagation(); };
    if (k === "escape") { bloquear(); if (!el.fin.hidden) { el.fin.hidden = true; return; } salir(); return; }
    if (k === "a" || k === "arrowleft") { teclas.izq = true; bloquear(); e.preventDefault(); return; }
    if (k === "d" || k === "arrowright") { teclas.der = true; bloquear(); e.preventDefault(); return; }
    if (e.repeat) { if (["c", "i", "g"].includes(k)) bloquear(); return; }
    if (k === "c") { bloquear(); ponerCamara(camI + 1); return; }
    if (k === "i") { bloquear(); ponerRayos(!rayos); return; }
    if (k === "g") { bloquear(); ponerAuto(!dirAuto); return; }
    if (k === "e" && prueba) prueba.intentoMotor = true;
    if ((k === "arrowup" || k === "arrowdown") && prueba) prueba.intentoMarcha = true;
    if (["w", " ", "shift", "arrowup", "arrowdown", "e", "m"].includes(k)) return;   // los maneja el simulador
    bloquear();                                                                       // el resto (paneles, taller…) no se usa aquí
  }
  function alSoltar(e) {
    if (!activo) return;
    const k = e.key.toLowerCase();
    if (k === "a" || k === "arrowleft") teclas.izq = false;
    if (k === "d" || k === "arrowright") teclas.der = false;
  }
  window.addEventListener("keydown", alTecla, true);
  window.addEventListener("keyup", alSoltar, true);
  window.addEventListener("blur", () => { teclas.izq = teclas.der = teclas.tIzq = teclas.tDer = false; });

  ui.querySelectorAll(".mj-t").forEach((b) => {
    const t = b.dataset.t;
    const abajo = (e) => {
      e.preventDefault(); b.classList.add("down");
      if (t === "izq") teclas.tIzq = true; else if (t === "der") teclas.tDer = true;
      else if (t === "gas") sim.keys.w = true; else if (t === "freno") sim.brakeBtn = true; else if (t === "embrague") sim.clutchBtn = true;
      else if (t === "motor") { if (prueba) prueba.intentoMotor = true; ctx.toggleEngine(); }
      else if (t === "subir" || t === "bajar") { if (prueba) prueba.intentoMarcha = true; ctx.setGear(sim.gear + (t === "subir" ? 1 : -1)); }
    };
    const arriba = () => {
      b.classList.remove("down");
      if (t === "izq") teclas.tIzq = false; else if (t === "der") teclas.tDer = false;
      else if (t === "gas") sim.keys.w = false; else if (t === "freno") sim.brakeBtn = false; else if (t === "embrague") sim.clutchBtn = false;
    };
    b.addEventListener("pointerdown", abajo);
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, arriba));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  $("#mj-cam").addEventListener("click", () => ponerCamara(camI + 1));
  $("#mj-rx").addEventListener("click", () => ponerRayos(!rayos));
  $("#mj-auto").addEventListener("click", () => ponerAuto(!dirAuto));
  $("#mj-salir").addEventListener("click", () => salir());
  el.volver.addEventListener("click", () => volverAVia());

  /* ---------------- Mover la moto y el mundo ---------------- */
  function colocarEn(i, adelanto = 0) {
    const j = (i + Math.round(adelanto) + pista.n) % pista.n;
    moto.x = pista.x[j]; moto.z = pista.z[j]; moto.psi = pista.psi[j]; moto.incl = 0; moto.u = 0;
    iCerca = j; juego.prevI = j; lateral = 0;
  }
  function volverAVia() {
    const c = P.cercano(pista, moto.x, moto.z, -1);
    colocarEn(c.i); sim.v = Math.min(sim.v, 2);
    el.volver.hidden = true; aviso("De vuelta en la vía", "", 1.6);
  }
  function aplicarMundo() {
    const c = Math.cos(moto.psi), s = Math.sin(moto.psi);
    mundo.rotation.set(0, -moto.psi, 0);
    mundo.position.set(-(moto.x * c - moto.z * s), 0, -(moto.x * s + moto.z * c));
    pivote.rotation.x = -moto.incl;                                 // gira sobre el eje de la moto (la línea del piso)
  }
  /* ¿Pasó el índice k entre el cuadro anterior y este? (solo hacia adelante) */
  const paso = (a, b, k) => { const n = pista.n, av = (b - a + n) % n; return av > 0 && av < n / 2 && ((k - a + n) % n) <= av && ((k - a + n) % n) > 0; };

  let hudT = 0;
  function tick(dt) {
    if (!activo) return;
    const s = sim, v = s.v;
    /* Dirección: teclas, botones o piloto automático */
    let giro = (teclas.der || teclas.tDer ? 1 : 0) - (teclas.izq || teclas.tIzq ? 1 : 0);
    if (dirAuto && giro === 0) giro = P.giroAuto(pista, moto, v, iCerca);
    P.pasoMoto(moto, v, giro, dt);
    const c = P.cercano(pista, moto.x, moto.z, iCerca);
    const antes = iCerca; iCerca = c.i; lateral = c.lateral;
    fueraVia = Math.abs(lateral) > P.ANCHO / 2 + 0.3;
    s.arrastre = fueraVia ? 380 + 5 * v * v : 0;                      // el pasto frena (lo usa stepSim)
    el.volver.hidden = !(fueraVia && (Math.abs(lateral) > P.ANCHO / 2 + 6 || (v < 0.5 && s.on)));
    if (c.dist > 45) volverAVia();
    aplicarMundo();

    /* Vueltas, curvas y cronómetro */
    if (!juego.corriendo && v > 0.5) { juego.corriendo = true; juego.tVuelta = 0; }
    if (juego.corriendo) juego.tVuelta += dt;
    if (paso(antes, iCerca, Math.floor(pista.n / 2))) juego.mitad = true;
    if (paso(antes, iCerca, 0)) {
      if (!juego.mitad && juego.vueltas === 0) juego.tVuelta = 0;      // salida lanzada: el reloj cuenta desde la meta
      if (juego.mitad) {
        juego.vueltas++; const t = juego.tVuelta; juego.mitad = false; juego.tVuelta = 0;
        const nuevo = !juego.mejor || t < juego.mejor; if (nuevo) { juego.mejor = t; try { ctx.LS.set("manejoMejor", t); } catch (e) { /* nada */ } }
        aviso(`🏁 Vuelta ${juego.vueltas}: ${fmtT(t)}${nuevo ? " · ¡mejor vuelta!" : ""}`, "ok", 3);
        if (modo === "libre") pintarLista();
      }
    }
    recursos.curvas.forEach((cv) => {
      if (!paso(antes, iCerca, cv.vertice)) return;
      const lim = P.velCurva(cv.radio), kmh = v * KMH;
      if (kmh < 4) return;
      if (kmh <= lim + 6) { juego.curvasBien++; aviso(`✔ Buena curva: ${Math.round(kmh)} km/h (aconsejado ${Math.round(lim / 5) * 5})`, "ok", 2.4); }
      else aviso(`Entraste a ${Math.round(kmh)} km/h: frena antes de la curva (aconsejado ${Math.round(lim / 5) * 5})`, "mal", 3.2);
    });
    if (fueraVia && v > 2 && avisoT <= 0) aviso("Fuera de la vía: el pasto frena la moto", "mal", 1.6);

    if (modo === "prueba") revisarPrueba(dt); else revisarMisiones();

    /* Aviso central */
    if (avisoT > 0) { avisoT -= dt; if (avisoT <= 0) el.aviso.hidden = true; }
    /* Tablero (10 veces por segundo) */
    hudT += dt; if (hudT < 0.1) return; hudT = 0;
    el.gear.textContent = s.gear === 0 ? "N" : String(s.gear);
    el.kmh.textContent = String(Math.round(v * KMH));
    el.rpm.textContent = String(Math.round(s.rpm / 10) * 10);
    const pct = Math.min(100, s.rpm / ctx.CFG.max * 100); el.fill.style.width = pct + "%"; el.fill.classList.toggle("hot", pct > 85);
    el.ciclo.forEach((n, k) => n.classList.toggle("on", k === s.stroke));
    const t = Math.round(s.temp || 85); el.temp.textContent = `🌡 ${t} °C`; el.temp.className = t >= 105 ? "mal" : t >= 96 ? "aviso" : "";
    const vo = s.volt || 12.6; el.volt.textContent = `🔋 ${vo.toFixed(1).replace(".", ",")} V`; el.volt.className = vo < 12 ? "mal" : vo < 13.2 && s.on ? "aviso" : "";
    el.incl.textContent = `↔ ${Math.round(Math.abs(moto.incl) * 180 / Math.PI)}°`;
    el.vuelta.textContent = `⏱ ${fmtT(juego.tVuelta)}${juego.mejor ? ` · mejor ${fmtT(juego.mejor)}` : ""}`;
    const est = ctx.estado(); if (el.estado.textContent !== est) el.estado.textContent = est;
    pintarFlujo();
    if (modo === "prueba" && prueba && !prueba.terminada) { const r = item("recorrido"); if (r && r.estado === "pend") pintarLista(); }
  }

  /* ---------------- Entrar y salir ---------------- */
  function iniciar(op = {}) {
    if (activo) return;
    if (!mundo) construir();
    opciones = op; modo = op.modo === "prueba" ? "prueba" : "libre";
    activo = true;
    ctx.preparar(true, op);
    objetosMoto = ctx.motoObjetos();
    pivote.rotation.set(0, 0, 0); scene.add(pivote);
    objetosMoto.forEach((o) => pivote.add(o));
    /* Escena de exterior */
    guardado = { bg: scene.background, fog: scene.fog, maxD: ctx.controls.maxDistance, minD: ctx.controls.minDistance, polar: ctx.controls.maxPolarAngle, near: ctx.camera.near, far: ctx.camera.far };
    ctx.camera.near = 0.1; ctx.camera.far = 1600; ctx.camera.updateProjectionMatrix();   // la pista se ve hasta las montañas
    scene.background = recursos.cielo; scene.fog = new THREE.Fog(0xcfdde8, 70, 720);
    mundo.visible = true; recursos.hemi.visible = true; recursos.sol.visible = true;
    ctx.controls.maxDistance = 14; ctx.controls.minDistance = 0.5; ctx.controls.maxPolarAngle = Math.PI * 0.49;
    /* La moto arranca quieta, unos metros antes de la meta */
    sim.v = 0; sim.arrastre = 0;
    colocarEn(pista.n - 14);
    juego.mision = 0; juego.vueltas = 0; juego.curvasBien = 0; juego.tVuelta = 0; juego.corriendo = false; juego.mitad = false;
    try { juego.mejor = ctx.LS.get("manejoMejor", 0) || 0; } catch (e) { juego.mejor = 0; }
    prueba = modo === "prueba" ? nuevaPrueba() : null;
    if (prueba && (sim.on || sim.starting)) ctx.toggleEngine();     // la prueba empieza con la moto apagada: encenderla es lo primero que se revisa
    $("#mj-titulo").textContent = modo === "prueba" ? "Prueba de manejo" : "Pista de pruebas";
    $("#mj-sub").textContent = modo === "prueba" ? "¿Funcionó el arreglo? Rueda la moto y revisa la lista" : "Mini juego: mira cómo funciona la moto andando";
    let auto = false; try { auto = ctx.LS.get("manejoAuto", null); } catch (e) { auto = null; }
    ponerAuto(auto === null ? window.matchMedia("(pointer: coarse)").matches : !!auto);
    ponerRayos(false);
    el.fin.hidden = true; el.aviso.hidden = true; el.volver.hidden = true; flujoPrev = "";
    ui.hidden = false;
    pintarLista();
    aplicarMundo();
    ponerCamara(0, 1.2);
    aviso(modo === "prueba" ? "Enciende el motor (E) y sal a la pista" : "Enciende el motor (E) para empezar", "", 3.5);
  }
  function salir() {
    if (!activo) return;
    activo = false;
    sim.v = 0; sim.arrastre = 0; sim.keys.w = false; sim.brakeBtn = false; sim.clutchBtn = false;
    teclas.izq = teclas.der = teclas.tIzq = teclas.tDer = false;
    pivote.rotation.set(0, 0, 0);
    objetosMoto.forEach((o) => scene.add(o)); objetosMoto = []; scene.remove(pivote);
    mundo.visible = false; recursos.hemi.visible = false; recursos.sol.visible = false;
    if (guardado) {
      scene.background = guardado.bg; scene.fog = guardado.fog; ctx.controls.maxDistance = guardado.maxD; ctx.controls.minDistance = guardado.minD; ctx.controls.maxPolarAngle = guardado.polar;
      ctx.camera.near = guardado.near; ctx.camera.far = guardado.far; ctx.camera.updateProjectionMatrix(); guardado = null;
    }
    if (rayos) ponerRayos(false);
    ui.hidden = true; el.fin.hidden = true;
    const op = opciones, res = prueba ? { terminada: prueba.terminada, ok: prueba.terminada && !prueba.items.some((x) => x.estado === "mal") } : null;
    prueba = null;
    ctx.preparar(false, op);
    if (op.alSalir) try { op.alSalir(res); } catch (e) { console.warn(e); }
  }
  function estado() {
    return { activo, modo, x: +moto.x.toFixed(2), z: +moto.z.toFixed(2), psi: +moto.psi.toFixed(3), incl: +moto.incl.toFixed(3), i: iCerca, lateral: +lateral.toFixed(2), fueraVia,
      mision: juego.mision, vueltas: juego.vueltas, curvasBien: juego.curvasBien, auto: dirAuto, camara: CAMARAS[camI].n,
      prueba: prueba ? { terminada: prueba.terminada, items: prueba.items.map((x) => x.id + ":" + x.estado), metros: Math.round(prueba.metros) } : null,
      mundo: mundo ? { px: +mundo.position.x.toFixed(2), pz: +mundo.position.z.toFixed(2), ry: +mundo.rotation.y.toFixed(3) } : null, largo: pista ? Math.round(pista.largo) : 0 };
  }
  return { iniciar, salir, tick, activo: () => activo, estado, ui };
}
