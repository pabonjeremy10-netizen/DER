/* ==================================================================
 *  taller-ambiente.js — Ambiente del taller
 *  - Lámparas LED de techo con luz de área (calidad alta)
 *  - Sombras suaves de la moto sobre el piso
 *  - Caballete trasero, calza delantera, gato, compresor,
 *    letreros de seguridad y marcas de llantas
 *  - Partículas de polvo flotando en la luz
 *  - Fusión de geometrías fijas para dibujar el taller con muchas menos llamadas
 *  - Calidad: alta / media / baja
 * ================================================================== */
import * as THREE from "three";

export function mejorarTaller(o) {
  const { scene, renderer, workshop, api, luzPrincipal, RectAreaLightUniformsLib, mergeGeometries } = o;
  const { RX, RZ, RH, canvasTex, std } = api;
  const col = (c, m = 0.2, r = 0.5) => std({ color: c, metalness: m, roughness: r });
  const sombra = [];                        // objetos cerca de la moto que proyectan sombra
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = workshop) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  };

  /* ---------- 1. Lámparas LED de techo ---------- */
  const lamparas = new THREE.Group(); workshop.add(lamparas);
  const carcasa = col(0xd9dde2, 0.6, 0.4), tubo = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  const areas = [];
  let uniformsListos = false;
  [[-0.7, 0.2], [0.7, 0.2], [0, -1.5], [-2.4, 3.6]].forEach(([x, z], i) => {
    add(new THREE.BoxGeometry(1.25, 0.05, 0.16), carcasa, x, RH - 0.34, z, 0, 0, 0, lamparas);
    add(new THREE.BoxGeometry(1.18, 0.012, 0.11), tubo, x, RH - 0.37, z, 0, 0, 0, lamparas);
    for (const dx of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), col(0x222222), x + dx, RH - 0.17, z, 0, 0, 0, lamparas);
    if (i < 3) {
      const ra = new THREE.RectAreaLight(0xf2f6ff, 7, 1.18, 0.11);
      ra.position.set(x, RH - 0.38, z); ra.lookAt(x, 0, z);
      workshop.add(ra); areas.push(ra);
    }
  });

  /* ---------- 2. Sombras: la luz principal proyecta la sombra de la moto ---------- */
  luzPrincipal.shadow.camera.left = -1.7; luzPrincipal.shadow.camera.right = 1.7;
  luzPrincipal.shadow.camera.top = 1.7; luzPrincipal.shadow.camera.bottom = -1.7;
  luzPrincipal.shadow.camera.near = 0.5; luzPrincipal.shadow.camera.far = 12;
  luzPrincipal.shadow.bias = -0.0004; luzPrincipal.shadow.normalBias = 0.02;
  luzPrincipal.shadow.radius = 4;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  /* ---------- 3. Equipo de taller alrededor de la moto ---------- */
  const rojoPintura = col(0xb5241b, 0.35, 0.45), acero = col(0x3a4048, 0.7, 0.45), goma = std({ color: 0x141416, roughness: 0.9 });
  const tuboEntre = (a, b, r, mat) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = add(new THREE.CylinderGeometry(r, r, len, 12), mat, 0, 0, 0);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    sombra.push(m); return m;
  };
  /* Caballete trasero (levanta el basculante para que la rueda gire libre) */
  for (const z of [-0.17, 0.17]) {
    tuboEntre(new THREE.Vector3(-1.05, 0.035, z), new THREE.Vector3(-0.63, 0.035, z), 0.016, rojoPintura);
    tuboEntre(new THREE.Vector3(-0.63, 0.035, z), new THREE.Vector3(-0.62, 0.25, z), 0.016, rojoPintura);
    sombra.push(add(new THREE.BoxGeometry(0.05, 0.02, 0.04), goma, -0.62, 0.262, z));
    sombra.push(add(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 16), goma, -1.05, 0.035, z + Math.sign(z) * 0.03, Math.PI / 2));
  }
  tuboEntre(new THREE.Vector3(-1.05, 0.035, -0.17), new THREE.Vector3(-1.05, 0.035, 0.17), 0.016, rojoPintura);
  tuboEntre(new THREE.Vector3(-1.05, 0.035, 0), new THREE.Vector3(-1.32, 0.6, 0), 0.014, rojoPintura);
  sombra.push(add(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 12), goma, -1.33, 0.62, 0, Math.PI / 2));
  /* Calza de la rueda delantera */
  sombra.push(add(new THREE.BoxGeometry(0.62, 0.008, 0.26), acero, 0.86, 0.004, 0));
  for (const z of [-0.085, 0.085]) {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.2, 0); s.lineTo(0.2, 0.25); s.quadraticCurveTo(0.12, 0.27, 0.06, 0.14); s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }); g.translate(0, 0, -0.004);
    sombra.push(add(g, acero, 0.92, 0.008, z));
  }
  sombra.push(add(new THREE.BoxGeometry(0.03, 0.03, 0.2), acero, 1.11, 0.24, 0));
  /* Gato hidráulico de piso */
  add(new THREE.BoxGeometry(0.62, 0.12, 0.26), rojoPintura, 1.7, 0.09, 1.5, 0, 0.5);
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20), acero, 1.47, 0.17, 1.62);
  tuboEntre(new THREE.Vector3(1.95, 0.1, 1.36), new THREE.Vector3(2.45, 0.85, 1.08), 0.014, acero);
  for (const [x, z] of [[1.48, 1.55], [1.48, 1.78], [1.95, 1.27], [1.95, 1.5]]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14), goma, x, 0.035, z, Math.PI / 2, 0.5);
  /* Compresor de aire junto a la pared */
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.78, 28), rojoPintura, RX - 0.7, 0.3, 2.9, 0, 0, Math.PI / 2);
  for (const dx of [-0.39, 0.39]) add(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), rojoPintura, RX - 0.7 + dx, 0.3, 2.9, 0, 0, dx > 0 ? -Math.PI / 2 : Math.PI / 2);
  add(new THREE.BoxGeometry(0.3, 0.2, 0.22), col(0x2d3138, 0.5, 0.5), RX - 0.75, 0.6, 2.9);
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 20), acero, RX - 0.55, 0.62, 2.78, Math.PI / 2);
  add(new THREE.TorusGeometry(0.16, 0.012, 8, 30), std({ color: 0xf2c230, roughness: 0.6 }), RX - 0.02, 1.4, 2.2, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(0.12, 0.012, 8, 30), std({ color: 0xf2c230, roughness: 0.6 }), RX - 0.02, 1.4, 2.2, 0, Math.PI / 2);
  /* Letreros de seguridad en la pared del frente */
  const letrero = (titulo, linea, fondo, x) => {
    const t = canvasTex(256, 320, (g, w, h) => {
      g.fillStyle = "#f5f2ea"; g.fillRect(0, 0, w, h); g.fillStyle = fondo; g.fillRect(0, 0, w, 92);
      g.fillStyle = "#fff"; g.font = "800 40px system-ui"; g.textAlign = "center"; g.fillText(titulo, w / 2, 62);
      g.fillStyle = "#1a1a1a"; g.font = "700 26px system-ui"; linea.forEach((l, i) => g.fillText(l, w / 2, 160 + i * 40));
      g.strokeStyle = "#1a1a1a"; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    });
    add(new THREE.PlaneGeometry(0.42, 0.52), new THREE.MeshBasicMaterial({ map: t }), x, 1.75, -RZ + 0.02);
  };
  letrero("ATENCIÓN", ["Use gafas", "de protección"], "#e0a21a", -1.4);
  letrero("PELIGRO", ["Riesgo", "eléctrico"], "#c9352b", -0.85);
  letrero("OBLIGATORIO", ["Guantes al", "manipular aceite"], "#2f6fd0", -4.2);
  /* Marcas de llantas en el piso */
  const marcas = canvasTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = `rgba(10,10,12,${0.08 + Math.random() * 0.1})`; g.lineWidth = 16 + Math.random() * 10;
      g.beginPath(); const y = 80 + Math.random() * 350; g.moveTo(-20, y); g.bezierCurveTo(300, y - 120 + Math.random() * 240, 700, y - 120 + Math.random() * 240, 1044, y + (Math.random() - 0.5) * 200); g.stroke();
    }
  });
  marcas.wrapS = marcas.wrapT = THREE.ClampToEdgeWrapping;
  add(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: marcas, transparent: true, depthWrite: false }), 0.5, 0.0009, 0.9, -Math.PI / 2).renderOrder = -1;

  sombra.forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.userData.keep = true; });

  /* ---------- 4. Polvo flotando en la luz ---------- */
  const N = 420, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 3.4; pos[i * 3 + 1] = 0.2 + Math.random() * 2.8; pos[i * 3 + 2] = (Math.random() - 0.5) * 3.2;
    vel[i * 3] = (Math.random() - 0.5) * 0.02; vel[i * 3 + 1] = (Math.random() - 0.5) * 0.01; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dot = document.createElement("canvas"); dot.width = dot.height = 32;
  { const g = dot.getContext("2d"), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const polvo = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.014, map: new THREE.CanvasTexture(dot), color: 0xfff1d6, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  polvo.userData.keep = true; workshop.add(polvo);
  let tPolvo = 0;

  /* ---------- 5. Fusionar geometrías fijas (menos llamadas de dibujo = más fluido) ---------- */
  function fusionar() {
    const grupos = new Map();
    workshop.children.slice().forEach((m) => {
      if (!m.isMesh || m.userData.keep || m.userData.receive || m.isInstancedMesh) return;
      const mat = m.material; if (!mat || Array.isArray(mat) || mat.transparent) return;
      if (!grupos.has(mat)) grupos.set(mat, []);
      grupos.get(mat).push(m);
    });
    let antes = 0, despues = 0;
    grupos.forEach((lista, mat) => {
      if (lista.length < 2) return;
      try {
        const geos = lista.map((m) => {
          m.updateMatrix();
          let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          ["position", "normal", "uv"].forEach((k) => { if (!g.attributes[k] && k === "uv") g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
          Object.keys(g.attributes).forEach((k) => { if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); });
          return g.applyMatrix4(m.matrix);
        });
        const merged = mergeGeometries(geos, false);
        if (!merged) return;
        const mm = new THREE.Mesh(merged, mat); mm.receiveShadow = true; mm.name = "Taller_Fusionado";
        lista.forEach((m) => workshop.remove(m));
        workshop.add(mm);
        antes += lista.length; despues++;
      } catch (e) { console.warn("No se pudo fusionar un grupo del taller", e); }
    });
    return { antes, despues };
  }

  /* ---------- 6. Calidad gráfica ---------- */
  let calidad = "alta";
  function setCalidad(q) {
    calidad = q;
    const dpr = window.devicePixelRatio || 1;
    /* La resolución es lo que más pesa: en pantallas grandes se limita */
    renderer.setPixelRatio(Math.min(dpr, q === "alta" ? 1.5 : q === "media" ? 1.25 : 1));
    renderer.shadowMap.autoUpdate = false;     // el simulador avisa cuándo recalcular las sombras
    const sombras = q !== "baja";
    const tam = q === "alta" ? 2048 : 1024;
    if (renderer.shadowMap.enabled !== sombras || luzPrincipal.shadow.mapSize.x !== tam) {
      renderer.shadowMap.enabled = sombras;
      luzPrincipal.castShadow = sombras;
      luzPrincipal.shadow.mapSize.set(tam, tam);
      if (luzPrincipal.shadow.map) { luzPrincipal.shadow.map.dispose(); luzPrincipal.shadow.map = null; }
      scene.traverse((ob) => { if (ob.material) [].concat(ob.material).forEach((m) => { m.needsUpdate = true; }); });
    }
    if (q === "alta" && !uniformsListos) { RectAreaLightUniformsLib.init(); uniformsListos = true; }
    areas.forEach((a) => { a.visible = q === "alta"; });
    polvo.visible = q !== "baja";
  }

  function tick(dt) {
    if (!polvo.visible || !workshop.visible) return;
    tPolvo += dt;
    const p = pg.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      p[k] += (vel[k] + Math.sin(tPolvo * 0.3 + i) * 0.004) * dt;
      p[k + 1] += (vel[k + 1] - 0.003) * dt;
      p[k + 2] += (vel[k + 2] + Math.cos(tPolvo * 0.25 + i * 0.7) * 0.004) * dt;
      if (p[k + 1] < 0.15) p[k + 1] = 3.0;
      if (Math.abs(p[k]) > 1.7) p[k] *= -0.98;
      if (Math.abs(p[k + 2]) > 1.6) p[k + 2] *= -0.98;
    }
    pg.attributes.position.needsUpdate = true;
  }

  return { setCalidad, tick, fusionar, getCalidad: () => calidad };
}
