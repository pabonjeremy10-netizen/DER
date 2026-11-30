/* ==================================================================
 *  entorno.js — Lo que se VE en la pista de pruebas
 *
 *  Todo es procedural (sin archivos): texturas dibujadas en canvas,
 *  geometría generada y shaders cortos. La forma de la pista y el
 *  relieve (números puros) vienen de js/pista.js.
 *
 *    crearAtmosfera(renderer)  cielo con gradiente, sol y nubes, niebla y
 *                              mapa de entorno (reflejos en metales y visor)
 *    crearMundoVisual(pista)   terreno con relieve, asfalto PBR, orillas,
 *                              guardarraíles, hierba, árboles y cordillera
 *    crearEfectos(scene)       líneas de viento, humo de escape y de llanta
 *
 *  PARÁMETROS PARA AJUSTAR (todos en el objeto AJUSTES de abajo):
 *    sol.intensidad / sol.color     fuerza y tono de la luz directa
 *    cielo.cenit / cielo.horizonte  colores del cielo
 *    cielo.nubes                    0 = despejado … 1 = muy nublado
 *    niebla.densidad                más alto = más bruma en el horizonte
 *    exposicion                     brillo general (tone mapping ACES)
 *    hierba.cantidad / arboles…     densidad de vegetación (rendimiento)
 * ================================================================== */
import * as THREE from "three";
import * as P from "./pista.js";

export const AJUSTES = {
  exposicion: 0.92,
  sol: { color: 0xfff0d8, intensidad: 2.6, dir: [-0.42, 0.62, 0.36] },      // dir: hacia dónde está el sol
  ambiente: { cielo: 0xbfd6ee, suelo: 0x55603e, intensidad: 0.45 },
  entornoIntensidad: 0.9,                                                       // reflejos del mapa de entorno
  cielo: { cenit: 0x2f6db8, horizonte: 0xc9dbe9, suelo: 0x8f9a7a, nubes: 0.48 },
  niebla: { color: 0xc4d4e2, densidad: 0.00125 },
  hierba: { cantidad: 9000, maxDist: 34 },
  colinas: { color: 0x6f8a78 }
};

const sRGB = (t) => { t.colorSpace = THREE.SRGBColorSpace; return t; };
function lienzo(w, h, dibujar) { const c = document.createElement("canvas"); c.width = w; c.height = h; dibujar(c.getContext("2d"), w, h); return c; }
function textura(canvas, { rep = [1, 1], color = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.anisotropy = aniso; if (color) sRGB(t); return t;
}
/* Azar con semilla (mismo dibujo cada vez) */
function azar(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/* Ruido para canvas: llena un ImageData con fbm (0..255) que se repite sin costura */
function campoRuido(w, h, celdas, octavas, semilla) {
  const R = azar(semilla), out = new Float32Array(w * h);
  let amp = 1, tot = 0, c = celdas;
  for (let o = 0; o < octavas; o++) {
    const g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = R();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = (x / w) * c, fy = (y / h) * c, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
      const a = g[(iy % c) * c + (ix % c)], b = g[(iy % c) * c + ((ix + 1) % c)], cc = g[((iy + 1) % c) * c + (ix % c)], d = g[((iy + 1) % c) * c + ((ix + 1) % c)];
      out[y * w + x] += amp * (a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v);
    }
    tot += amp; amp *= 0.5; c *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

/* ==================================================================
 *  1. ATMÓSFERA: cielo, sol, nubes, niebla y reflejos
 * ================================================================== */
const VERT_CIELO = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    gl_Position.z = gl_Position.w * 0.99999;      // siempre al fondo
  }`;
const FRAG_CIELO = /* glsl */`
  uniform vec3 cenit, horizonte, suelo, solDir, solColor;
  uniform float nubes, tiempo, conNubes;
  uniform vec2 desplaza;
  varying vec3 vDir;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rv(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * rv(p); p = p * 2.02 + 17.1; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    /* Gradiente: el horizonte es claro y lechoso, el cenit azul profundo */
    vec3 col = mix(horizonte, cenit, pow(clamp(h, 0.0, 1.0), 0.45));
    col = mix(col, suelo, smoothstep(0.0, -0.08, h));
    /* Sol: disco y halo (dispersión de Mie aproximada) */
    float mu = max(dot(d, solDir), 0.0);
    col += solColor * (pow(mu, 900.0) * 18.0 + pow(mu, 32.0) * 0.32 + pow(mu, 4.0) * 0.08);
    /* Nubes: capa proyectada sobre un plano alto, con borde suave y panza más oscura */
    if (conNubes > 0.5 && h > 0.0) {
      vec2 uv = d.xz / (h + 0.12) * 1.4 + desplaza + vec2(tiempo * 0.004, tiempo * 0.0015);
      float n = fbm(uv);
      float cob = 1.0 - nubes;
      float den = smoothstep(cob - 0.05, cob + 0.32, n) * smoothstep(0.0, 0.18, h);
      float luz = clamp(0.55 + 0.6 * (fbm(uv + solDir.xz * 0.06) - n) * 4.0, 0.35, 1.0);
      vec3 cn = mix(vec3(0.62, 0.66, 0.72), vec3(1.0, 0.98, 0.95), luz) + solColor * pow(mu, 8.0) * 0.25;
      col = mix(col, cn, den * 0.92);
    }
    gl_FragColor = vec4(col * 1.2, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function crearAtmosfera(renderer) {
  const A = AJUSTES, solDir = new THREE.Vector3(...A.sol.dir).normalize();
  const lin = (hex) => new THREE.Color(hex);           // Color(hex) ya convierte de sRGB a lineal
  const uniforms = {
    cenit: { value: lin(A.cielo.cenit) }, horizonte: { value: lin(A.cielo.horizonte) }, suelo: { value: lin(A.cielo.suelo) },
    solDir: { value: solDir }, solColor: { value: lin(A.sol.color) }, nubes: { value: A.cielo.nubes },
    tiempo: { value: 0 }, conNubes: { value: 1 }, desplaza: { value: new THREE.Vector2() }
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT_CIELO, fragmentShader: FRAG_CIELO, side: THREE.BackSide, depthWrite: false, fog: false });
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  cielo.scale.setScalar(1300); cielo.frustumCulled = false; cielo.renderOrder = -10; cielo.name = "Cielo"; cielo.visible = false;

  /* Mapa de entorno: el mismo cielo (sin nubes, más barato) y un suelo verde-tierra, prefiltrado con PMREM */
  let entorno = null;
  try {
    const esc = new THREE.Scene();
    const m2 = mat.clone(); m2.uniforms = THREE.UniformsUtils.clone(uniforms); m2.uniforms.conNubes.value = 0; m2.uniforms.solDir.value = solDir;
    const domo = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m2); domo.scale.setScalar(50); esc.add(domo);
    const pm = new THREE.PMREMGenerator(renderer);
    entorno = pm.fromScene(esc, 0, 0.1, 100).texture;
    pm.dispose(); m2.dispose();
  } catch (e) { console.warn("Sin mapa de entorno del cielo", e); }

  /* Luces: hemisférica suave (relleno) y sol con sombra suave alrededor de la moto */
  const hemi = new THREE.HemisphereLight(A.ambiente.cielo, A.ambiente.suelo, A.ambiente.intensidad);
  const sol = new THREE.DirectionalLight(A.sol.color, A.sol.intensidad);
  sol.position.copy(solDir).multiplyScalar(16); sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.00025; sol.shadow.normalBias = 0.025; sol.shadow.radius = 3;
  Object.assign(sol.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 2, far: 40 });
  sol.target.position.set(0, 0.4, 0);
  const niebla = new THREE.FogExp2(A.niebla.color, A.niebla.densidad);
  return { cielo, uniforms, entorno, hemi, sol, niebla, solDir };
}

/* ==================================================================
 *  2. TEXTURAS PBR PROCEDURALES
 * ================================================================== */
/* Asfalto: 1 repetición = 10 m de vía (u = ancho, v = largo). Color, rugosidad y relieve. */
function texturasAsfalto() {
  const W = 512, H = 1024, R = azar(91);
  const grano = campoRuido(W, H, 64, 3, 5), manchas = campoRuido(W, H, 4, 4, 9), grietas = campoRuido(W, H, 16, 3, 13);
  const huella = (u) => Math.exp(-((u - 0.3) ** 2) / 0.004) + Math.exp(-((u - 0.7) ** 2) / 0.004);   // dos carriles de goma
  const desgaste = campoRuido(W, H, 32, 2, 21);
  const col = lienzo(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / W;
      let v = 52 + grano[i] * 34 + (manchas[i] - 0.5) * 26 - huella(u) * 15;           // gris con agregado y goma
      if (R() < 0.012) v += 30 + R() * 40;                                             // piedritas claras
      if (Math.abs(grietas[i] - 0.5) < 0.006 && manchas[i] > 0.55) v -= 25;            // grietas finas
      d[i * 4] = v; d[i * 4 + 1] = v + 1; d[i * 4 + 2] = v + 4; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    /* Parches de reparación (más oscuros, bordes rectos) */
    for (let k = 0; k < 3; k++) { g.fillStyle = `rgba(20,21,24,${0.25 + R() * 0.2})`; g.fillRect(R() * W * 0.8, R() * H * 0.9, 40 + R() * 120, 30 + R() * 90); }
    /* Pintura vial con desgaste: líneas blancas de borde y línea central amarilla a trazos */
    const pintar = (x0, ancho, y0, y1, rgb) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + ancho; x++) {
        const w = desgaste[(y % H) * W + (x % W)];
        if (w < 0.32) continue;                                                        // pintura gastada: se ve el asfalto
        g.fillStyle = `rgba(${rgb},${Math.min(0.95, (w - 0.25) * 2.2)})`; g.fillRect(x, y, 1, 1);
      }
    };
    pintar(Math.round(W * 0.03), Math.round(W * 0.022), 0, H, "236,236,230");
    pintar(Math.round(W * 0.948), Math.round(W * 0.022), 0, H, "236,236,230");
    pintar(Math.round(W * 0.492), Math.round(W * 0.016), 0, Math.round(H * 0.4), "240,196,52");
  });
  const rug = lienzo(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let i = 0; i < W * H; i++) { const u = (i % W) / W; const v = 225 - huella(u) * 55 + (grano[i] - 0.5) * 30; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  });
  const rel = lienzo(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let i = 0; i < W * H; i++) { const v = grano[i] * 200 + (Math.abs(grietas[i] - 0.5) < 0.006 && manchas[i] > 0.55 ? -90 : 0); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.max(0, v); d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  });
  return { map: textura(col, { color: true, aniso: 16 }), roughnessMap: textura(rug, { aniso: 16 }), bumpMap: textura(rel, { aniso: 16 }) };
}
/* Detalle del pasto (se multiplica por los colores del terreno) */
function texturaPasto() {
  const W = 512, R = azar(33), n = campoRuido(W, W, 16, 4, 3);
  return textura(lienzo(W, W, (g) => {
    const img = g.createImageData(W, W), d = img.data;
    for (let i = 0; i < W * W; i++) { const v = Math.min(255, 222 + (n[i] - 0.5) * 70); d[i * 4] = v * 0.94; d[i * 4 + 1] = v; d[i * 4 + 2] = v * 0.86; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 9000; k++) {                                                   // hojitas
      const x = R() * W, y = R() * W, l = 3 + R() * 7, t = R();
      g.strokeStyle = t < 0.5 ? "rgba(70,105,40,.55)" : t < 0.8 ? "rgba(150,185,95,.5)" : "rgba(120,110,70,.4)";
      g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - l); g.stroke();
    }
  }), { rep: [1, 1], color: true, aniso: 8 });
}
/* Tierra/grava de las orillas */
function texturaTierra() {
  const W = 256, R = azar(44), n = campoRuido(W, W, 8, 4, 8);
  return textura(lienzo(W, W, (g) => {
    const img = g.createImageData(W, W), d = img.data;
    for (let i = 0; i < W * W; i++) { const v = n[i]; d[i * 4] = 120 + v * 60; d[i * 4 + 1] = 102 + v * 50; d[i * 4 + 2] = 74 + v * 36; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 1800; k++) { const c = 90 + R() * 110; g.fillStyle = `rgb(${c},${c * 0.92},${c * 0.8})`; g.beginPath(); g.arc(R() * W, R() * W, 0.6 + R() * 1.6, 0, 7); g.fill(); }
  }), { color: true });
}
/* Bordillo: rojo y blanco de concreto, con suciedad de llantas */
function texturaBordillo() {
  const W = 64, H = 256, n = campoRuido(W, H, 8, 3, 17);
  return textura(lienzo(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, rojo = y < H / 2, sucio = (n[i] - 0.5) * 40 - (x < W * 0.35 ? 22 : 0);
      d[i * 4] = (rojo ? 196 : 232) + sucio; d[i * 4 + 1] = (rojo ? 38 : 230) + sucio; d[i * 4 + 2] = (rojo ? 32 : 222) + sucio; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }), { color: true });
}
/* Mata de hierba (alfa recortada) */
function texturaMata() {
  const W = 128, R = azar(71);
  return textura(lienzo(W, W, (g) => {
    for (let k = 0; k < 46; k++) {
      const x0 = W * (0.15 + R() * 0.7), alto = W * (0.45 + R() * 0.5), dobla = (R() - 0.5) * W * 0.35;
      const gr = g.createLinearGradient(0, W, 0, W - alto);
      gr.addColorStop(0, "#2f4a1c"); gr.addColorStop(0.6, R() < 0.3 ? "#9aa85a" : "#5f8c35"); gr.addColorStop(1, "#b9c47a");
      g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - 2.2, W); g.quadraticCurveTo(x0 + dobla * 0.4, W - alto * 0.6, x0 + dobla, W - alto); g.quadraticCurveTo(x0 + dobla * 0.4 + 1, W - alto * 0.6, x0 + 2.2, W); g.fill();
    }
  }), { color: true });
}
/* Follaje: manchas de hojas para las copas */
function texturaFollaje() {
  const W = 256, R = azar(5);
  return textura(lienzo(W, W, (g) => {
    g.fillStyle = "#d6dccb"; g.fillRect(0, 0, W, W);                                   // claro: el color lo pone cada árbol
    for (let k = 0; k < 2600; k++) { const c = 0.5 + R() * 0.5; g.fillStyle = `rgba(${200 * c},${222 * c},${185 * c},.85)`; g.beginPath(); g.ellipse(R() * W, R() * W, 2 + R() * 4, 1 + R() * 2.5, R() * 3, 0, 7); g.fill(); }
  }), { rep: [2, 2], color: true });
}
/* Corteza */
function texturaCorteza() {
  const W = 64, H = 256, n = campoRuido(W, H, 8, 3, 29);
  return textura(lienzo(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, s = Math.sin(x * 0.6 + n[i] * 8) * 0.5 + 0.5, v = 60 + s * 40 + n[i] * 30; d[i * 4] = v; d[i * 4 + 1] = v * 0.82; d[i * 4 + 2] = v * 0.66; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }), { color: true });
}

/* ==================================================================
 *  3. GEOMETRÍA DEL MUNDO
 * ================================================================== */
/* Franja vertical que sigue la vía a un costado (para guardarraíles) */
function franjaVertical(p, lateral, y0, y1, paso = 2) {
  const pos = [], nor = [], uv = [], idx = [];
  let k = 0;
  for (let i = 0; i <= p.n; i += paso) {
    const j = i % p.n, [lx, lz] = P.izquierda(p, j), x = p.x[j] + lx * lateral, z = p.z[j] + lz * lateral, s = Math.sign(lateral) || 1;
    pos.push(x, y0, z, x, y1, z); nor.push(-lx * s, 0, -lz * s, -lx * s, 0, -lz * s); uv.push(i * p.ds / 4, 0, i * p.ds / 4, 1);
    if (k > 0) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); return g;
}
/* Cinta horizontal de la vía con normales hacia arriba */
function cinta(p, a, b, y, rep, desde, hasta) {
  const c = P.cinta(p, a, b, y, rep, desde, hasta), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(c.pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(c.uv, 2));
  const nor = new Float32Array(c.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setIndex(c.idx); return g;
}

export function crearMundoVisual(pista, deco, opciones = {}) {
  const A = AJUSTES, L = deco.limites, R = azar(2026), mundo = new THREE.Group();
  const extension = Math.max(L.x1 - L.x0, L.z1 - L.z0), lado = Math.max(1700, extension + 1000);
  const recursos = [];                                                    // para liberar memoria si hiciera falta
  const guarda = (x) => { recursos.push(x); return x; };
  const ancho = P.ANCHO / 2;

  /* ---- Terreno con relieve: rejilla con alturas y colores por vértice ---- */
  {
    const N = 180, geo = new THREE.PlaneGeometry(lado, lado, N, N).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const verde1 = new THREE.Color(0x4f7a2f), verde2 = new THREE.Color(0x7d9a45), seco = new THREE.Color(0x9b9160), tierra = new THREE.Color(0x7a6548);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + L.cx, z = pos.getZ(i) + L.cz, d = P.distViaRapida(pista, x, z);
      pos.setY(i, P.alturaTerreno(x, z, d));
      const n1 = P.ruido(x * 0.02, z * 0.02, 3), n2 = P.ruido(x * 0.004 + 50, z * 0.004, 3);
      c.copy(verde1).lerp(verde2, n1); c.lerp(seco, Math.max(0, n2 - 0.45) * 1.6);
      if (d < ancho + 9) c.lerp(tierra, (1 - (d - ancho) / 9) * 0.55);                // orillas pisadas
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const tp = guarda(texturaPasto()); tp.repeat.set(lado / 9, lado / 9);
    const terreno = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tp, vertexColors: true, roughness: 0.97, metalness: 0, envMapIntensity: 0.35 }));
    terreno.position.set(L.cx, 0, L.cz); terreno.receiveShadow = true; terreno.name = "Terreno"; mundo.add(terreno);
  }

  /* ---- Vía: asfalto PBR (color + rugosidad + relieve) ---- */
  const asf = texturasAsfalto();
  const via = new THREE.Mesh(cinta(pista, ancho, -ancho, 0, 10), new THREE.MeshStandardMaterial({ ...asf, bumpScale: 1.6, roughness: 1, metalness: 0, envMapIntensity: 0.6 }));
  via.receiveShadow = true; via.name = "Asfalto"; mundo.add(via);
  /* Orillas de tierra y grava, un poco por debajo del asfalto */
  const tt = texturaTierra(), matT = new THREE.MeshStandardMaterial({ map: tt, roughness: 1, envMapIntensity: 0.3 });
  [[ancho + 2.2, ancho], [-ancho, -ancho - 2.2]].forEach(([a, b]) => { const m = new THREE.Mesh(cinta(pista, a, b, -0.025, 3), matT); m.receiveShadow = true; mundo.add(m); });
  /* Bordillos de concreto rojo y blanco en las curvas (con borde elevado) */
  const tb = texturaBordillo(), matB = new THREE.MeshStandardMaterial({ map: tb, roughness: 0.75, envMapIntensity: 0.5 });
  P.tramosBordillo(pista).forEach(([a, b]) => {
    [[ancho + P.BORDILLO, ancho], [-ancho, -ancho - P.BORDILLO]].forEach(([la, lb]) => {
      const m = new THREE.Mesh(cinta(pista, la, lb, 0.012, 2, a, b), matB); m.receiveShadow = true; mundo.add(m);
    });
  });

  /* ---- Guardarraíles metálicos a los dos lados (viga en W y postes) ---- */
  {
    const lat = ancho + 7;
    const acero = new THREE.MeshStandardMaterial({ color: 0xc3c8cf, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.1, side: THREE.DoubleSide });
    for (const s of [1, -1]) {
      [[0.52, 0.64], [0.66, 0.78]].forEach(([y0, y1], k) => {                      // dos "ondas" de la viga
        const m = new THREE.Mesh(franjaVertical(pista, s * (lat + k * 0.04), y0, y1, 2), acero); m.castShadow = false; m.receiveShadow = true; mundo.add(m);
      });
    }
    const poste = new THREE.BoxGeometry(0.09, 0.8, 0.14); poste.translate(0, 0.4, 0);
    const n = Math.ceil(pista.n / 4) * 2, postes = new THREE.InstancedMesh(poste, new THREE.MeshStandardMaterial({ color: 0x8d939b, metalness: 0.7, roughness: 0.45 }), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); let k = 0;
    for (let i = 0; i < pista.n && k < n; i += 4) for (const s of [1, -1]) {
      const [lx, lz] = P.izquierda(pista, i), l2 = s * (lat + 0.12);
      q.setFromAxisAngle(Y, pista.psi[i]); M.compose(new THREE.Vector3(pista.x[i] + lx * l2, 0, pista.z[i] + lz * l2), q, new THREE.Vector3(1, 1, 1)); postes.setMatrixAt(k++, M);
    }
    postes.count = k; postes.instanceMatrix.needsUpdate = true; postes.frustumCulled = false; mundo.add(postes);
  }

  /* ---- Matas de hierba instanciadas (tres planos cruzados, se mecen con el viento) ---- */
  const uniformViento = { value: 0 };
  {
    const plano = new THREE.PlaneGeometry(1, 1); plano.translate(0, 0.5, 0);
    const partes = [0, Math.PI / 3, (2 * Math.PI) / 3].map((a) => plano.clone().rotateY(a));
    const geo = new THREE.BufferGeometry();
    const juntar = (attr, n) => { const out = new Float32Array(partes.reduce((s, g) => s + g.attributes[attr].array.length, 0)); let o = 0; partes.forEach((g) => { out.set(g.attributes[attr].array, o); o += g.attributes[attr].array.length; }); return new THREE.BufferAttribute(out, n); };
    geo.setAttribute("position", juntar("position", 3)); geo.setAttribute("uv", juntar("uv", 2));
    const nor = new Float32Array(geo.attributes.position.count * 3); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    const idx = []; partes.forEach((_, k) => idx.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 2, k * 4 + 3, k * 4 + 1)); geo.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ map: texturaMata(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (sh) => {                                                  // vaivén: más arriba, más se mueve
      sh.uniforms.uViento = uniformViento;
      sh.vertexShader = "uniform float uViento;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float fase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.27;
        transformed.x += sin(uViento * 1.7 + fase) * 0.07 * position.y;
        transformed.z += cos(uViento * 1.3 + fase) * 0.05 * position.y;`);
    };
    const cant = Math.round(A.hierba.cantidad * Math.min(1.8, pista.largo / 835) * (opciones.calidad === "baja" ? 0.35 : 1));
    const matas = new THREE.InstancedMesh(geo, mat, cant), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (let k = 0; k < cant; k++) {
      const i = Math.floor(R() * pista.n), s = R() < 0.5 ? 1 : -1, off = ancho + 2.4 + Math.pow(R(), 1.6) * A.hierba.maxDist;
      if (Math.abs(off - (ancho + 7)) < 0.4) continue;
      const [lx, lz] = P.izquierda(pista, i), x = pista.x[i] + lx * s * off + (R() - 0.5) * 2, z = pista.z[i] + lz * s * off + (R() - 0.5) * 2;
      const d = P.distViaRapida(pista, x, z); if (d < ancho + 2.3) continue;
      const e = 0.35 + R() * 0.55;
      q.setFromAxisAngle(Y, R() * 6.28); M.compose(new THREE.Vector3(x, P.alturaTerreno(x, z, d) - 0.03, z), q, new THREE.Vector3(e * (0.9 + R() * 0.6), e, e));
      matas.setMatrixAt(k, M); matas.setColorAt(k, c.setHSL(0.2 + R() * 0.07, 0.35 + R() * 0.2, 0.55 + R() * 0.25));
    }
    matas.instanceMatrix.needsUpdate = true; if (matas.instanceColor) matas.instanceColor.needsUpdate = true;
    matas.frustumCulled = false; matas.name = "Hierba"; mundo.add(matas);
  }

  /* ---- Árboles orgánicos: copas de varias capas (frondosos) y pinos escalonados ---- */
  {
    const bulto = new THREE.IcosahedronGeometry(1, 2), pb = bulto.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pb.count; i++) { v.fromBufferAttribute(pb, i); const n = P.ruido(v.x * 2.1 + 9, v.z * 2.1 + v.y * 1.7, 3); v.multiplyScalar(0.82 + n * 0.38); pb.setXYZ(i, v.x, v.y * 0.86, v.z); }
    bulto.computeVertexNormals();
    const piso = new THREE.ConeGeometry(1, 1, 10, 3, false), pp = piso.attributes.position;
    for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); if (v.y < 0.45) { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z) * (0.85 + 0.25 * Math.sin(a * 5 + v.y * 9)); pp.setXYZ(i, Math.cos(a) * r, v.y - (Math.sin(a * 3) * 0.06), Math.sin(a) * r); } }
    piso.translate(0, 0.5, 0); piso.computeVertexNormals();
    const tronco = new THREE.CylinderGeometry(0.12, 0.2, 1, 7); tronco.translate(0, 0.5, 0);
    const arb = deco.arboles;
    const capas = { hoja: [], pino: [], tronco: [] };
    arb.forEach((a) => {
      const d = P.distViaRapida(pista, a.x, a.z), y = P.alturaTerreno(a.x, a.z, d), giro = a.giro;
      if (a.tipo === 0) {                                                          // pino: tronco y 3-4 pisos
        const alto = a.alto * 1.15, base = a.ancho * 2.2;
        capas.tronco.push([a.x, y, a.z, base * 0.5, alto * 0.35, giro]);
        const pisos = 3 + (a.tono > 0.5 ? 1 : 0);
        for (let k = 0; k < pisos; k++) { const t = k / pisos, r = base * (1 - t * 0.62); capas.pino.push([a.x, y + alto * (0.18 + t * 0.62), a.z, r, alto * 0.42 * (1 - t * 0.25), giro + k, a.tono]); }
      } else {                                                                      // frondoso: tronco y 4-5 bultos
        const alto = a.alto * 0.9, r = a.ancho * 2.1;
        capas.tronco.push([a.x, y, a.z, r * 0.6, alto * 0.55, giro]);
        const nb = 4 + (a.tono > 0.6 ? 1 : 0);
        for (let k = 0; k < nb; k++) {
          const ang = giro + (k / nb) * Math.PI * 2, off = k === 0 ? 0 : r * 0.55, rr = r * (k === 0 ? 0.95 : 0.62 + (k % 2) * 0.15);
          capas.hoja.push([a.x + Math.cos(ang) * off, y + alto * (k === 0 ? 0.78 : 0.62 + (k % 3) * 0.08), a.z + Math.sin(ang) * off, rr, rr * 0.9, ang, a.tono]);
        }
      }
    });
    const follaje = texturaFollaje(), corteza = texturaCorteza();
    const hacer = (geo, mat, lista, ancho3) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, lista.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
      lista.forEach(([x, y, z, r, h, giro, tono], i) => {
        q.setFromAxisAngle(Y, giro); M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r, h, ancho3 ? r : r)); m.setMatrixAt(i, M);
        if (tono !== undefined) m.setColorAt(i, c.setHSL(0.24 + tono * 0.08, 0.38 + tono * 0.18, 0.42 + tono * 0.14));
      });
      m.count = lista.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; mundo.add(m); return m;
    };
    hacer(tronco, new THREE.MeshStandardMaterial({ map: corteza, roughness: 1 }), capas.tronco, true);
    hacer(bulto, new THREE.MeshStandardMaterial({ map: follaje, roughness: 0.92, envMapIntensity: 0.35 }), capas.hoja, true);
    hacer(piso, new THREE.MeshStandardMaterial({ map: follaje, roughness: 0.95, envMapIntensity: 0.3 }), capas.pino, true);
  }

  /* ---- Cordillera lejana: anillo con silueta de ruido (se pierde en la bruma) ---- */
  {
    const S = 220, Rr = extension / 2 + 560, pos = [], col = [], idx = [], c = new THREE.Color(A.colinas.color), cTop = new THREE.Color(0xa9bccb);
    for (let k = 0; k <= S; k++) {
      const a = (k / S) * Math.PI * 2, n = P.ruido(Math.cos(a) * 3 + 40, Math.sin(a) * 3 + 40, 5), h = 40 + n * n * 230;
      const x = L.cx + Math.cos(a) * Rr, z = L.cz + Math.sin(a) * Rr;
      pos.push(x, -20, z, L.cx + Math.cos(a) * (Rr - 60), h, L.cz + Math.sin(a) * (Rr - 60));
      col.push(c.r, c.g, c.b, cTop.r, cTop.g, cTop.b);
      if (k > 0) { const b = (k - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const cord = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 }));
    cord.frustumCulled = false; mundo.add(cord);
  }

  return { mundo, viento: uniformViento };
}

/* ==================================================================
 *  4. EFECTOS: viento, humo de escape y humo de llanta
 * ================================================================== */
const VERT_HUMO = /* glsl */`
  attribute float vida; attribute float talla; attribute vec3 tinte;
  varying float vVida; varying vec3 vTinte;
  void main() {
    vVida = vida; vTinte = tinte;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = talla * (1.0 + (1.0 - vida) * 3.0) * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG_HUMO = /* glsl */`
  varying float vVida; varying vec3 vTinte;
  void main() {
    vec2 q = gl_PointCoord - 0.5; float r = length(q);
    if (r > 0.5 || vVida <= 0.0) discard;
    float a = smoothstep(0.5, 0.0, r) * vVida * 0.42;
    gl_FragColor = vec4(vTinte, a);
    #include <colorspace_fragment>
  }`;

export function crearEfectos(scene) {
  /* Líneas de viento: segmentos que pasan junto a la moto (aditivos, más visibles a alta velocidad) */
  const NV = 90, pv = new Float32Array(NV * 6), datos = [], R = azar(12);
  for (let i = 0; i < NV; i++) {
    const y = 0.2 + R() * 2.6, z = (R() < 0.5 ? -1 : 1) * (0.7 + R() * 3.2), x = -15 + R() * 30;
    datos.push({ x, y, z, largo: 0.6 + R() * 1.6 });
  }
  const gv = new THREE.BufferGeometry(); gv.setAttribute("position", new THREE.BufferAttribute(pv, 3));
  const mv = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const viento = new THREE.LineSegments(gv, mv); viento.frustumCulled = false; viento.visible = false; scene.add(viento);

  /* Humo: un solo grupo de partículas para escape y llanta */
  const NP = 160, pos = new Float32Array(NP * 3), vida = new Float32Array(NP), talla = new Float32Array(NP), tinte = new Float32Array(NP * 3), vel = new Float32Array(NP * 3);
  const gp = new THREE.BufferGeometry();
  gp.setAttribute("position", new THREE.BufferAttribute(pos, 3)); gp.setAttribute("vida", new THREE.BufferAttribute(vida, 1));
  gp.setAttribute("talla", new THREE.BufferAttribute(talla, 1)); gp.setAttribute("tinte", new THREE.BufferAttribute(tinte, 3));
  const mp = new THREE.ShaderMaterial({ vertexShader: VERT_HUMO, fragmentShader: FRAG_HUMO, transparent: true, depthWrite: false, fog: false });
  const humo = new THREE.Points(gp, mp); humo.frustumCulled = false; humo.visible = false; humo.renderOrder = 5; scene.add(humo);
  let sig = 0, acumE = 0, acumL = 0;
  function emitir(x, y, z, vx, vy, vz, t, r, g, b) {
    const i = sig; sig = (sig + 1) % NP;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    vida[i] = 1; talla[i] = t; tinte[i * 3] = r; tinte[i * 3 + 1] = g; tinte[i * 3 + 2] = b;
  }

  /* estado: { v (m/s), rpm, rpmMax, thr, frio (bool), patina (0..1), escape: Vector3, rueda: Vector3, activo } */
  function tick(dt, e) {
    viento.visible = humo.visible = e.activo;
    if (!e.activo) return;
    /* Viento: aparece desde ~50 km/h y se intensifica */
    const fuerza = THREE.MathUtils.clamp((e.v - 14) / 22, 0, 1);
    mv.opacity = fuerza * 0.32;
    if (fuerza > 0) {
      for (let i = 0; i < NV; i++) {
        const d = datos[i]; d.x -= e.v * dt * 1.15;
        if (d.x < -18) { d.x = 18 + R() * 8; d.y = 0.2 + R() * 2.6; d.z = (R() < 0.5 ? -1 : 1) * (0.7 + R() * 3.2); }
        const l = d.largo * (0.4 + fuerza);
        pv.set([d.x, d.y, d.z, d.x + l, d.y, d.z], i * 6);
      }
      gv.attributes.position.needsUpdate = true;
    }
    /* Humo de escape: en frío, o con el motor muy revolucionado y acelerando */
    const alto = e.rpm / e.rpmMax;
    const tasaE = e.on ? (e.frio ? 14 : 0) + (alto > 0.72 && e.thr > 0.6 ? 26 * (alto - 0.6) : 0) : 0;
    acumE += tasaE * dt;
    while (acumE >= 1) { acumE -= 1; const p = e.escape; emitir(p.x, p.y, p.z + (R() - 0.5) * 0.02, -0.8 - R() * 0.6, 0.25 + R() * 0.25, (R() - 0.5) * 0.2, 0.06 + R() * 0.03, 0.78, 0.8, 0.84); }
    /* Humo de llanta: al patinar la rueda trasera en la salida */
    acumL += (e.patina > 0 ? 60 * e.patina : 0) * dt;
    while (acumL >= 1) { acumL -= 1; const p = e.rueda; emitir(p.x - R() * 0.2, 0.06 + R() * 0.08, p.z + (R() - 0.5) * 0.3, -1.5 - R() * 2, 0.35 + R() * 0.5, (R() - 0.5) * 0.8, 0.16 + R() * 0.12, 0.86, 0.86, 0.88); }
    /* Mover: el mundo pasa hacia atrás (-X) a la velocidad de la moto */
    for (let i = 0; i < NP; i++) {
      if (vida[i] <= 0) continue;
      vida[i] -= dt * (talla[i] > 0.12 ? 0.55 : 0.9);
      pos[i * 3] += (vel[i * 3] - e.v) * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3 + 1] *= 0.985;
    }
    gp.attributes.position.needsUpdate = true; gp.attributes.vida.needsUpdate = true; gp.attributes.talla.needsUpdate = true; gp.attributes.tinte.needsUpdate = true;
  }
  return { tick, ocultar() { viento.visible = humo.visible = false; vida.fill(0); } };
}
