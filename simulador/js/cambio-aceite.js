/* ==================================================================
 *  cambio-aceite.js — Caso práctico: cambio de aceite paso a paso
 *
 *  El estudiante avanza con «Siguiente paso». Cada paso explica qué se hace
 *  y por qué, mueve la cámara y lo muestra en la moto: bandeja de drenaje,
 *  tapón, chorro de aceite usado, filtro, botella de aceite nuevo y mirilla.
 *  Las llaves y el torquímetro salen del tablero (js/herramientas.js).
 *
 *  Todo lo que se agrega vive en un grupo propio y se borra al salir:
 *  no cambia las piezas de la moto ni el modo taller.
 * ================================================================== */
import * as THREE from "three";

/* Puntos del motor (medidos sobre el modelo de la Pulsar NS200) */
const TAPON = new THREE.Vector3(0.09, 0.247, 0.02);          // tapón de drenaje, debajo del carter
const LLENADO = new THREE.Vector3(0.03, 0.468, 0.133);       // tapa de llenado, arriba de la tapa del embrague
const N_LLENADO = new THREE.Vector3(0, 0.55, 0.83).normalize();
const FILTRO = new THREE.Vector3(0.17, 0.3, 0.139);          // tapa del filtro de aceite
const MIRILLA = new THREE.Vector3(-0.0075, 0.2895, 0.1222);  // base de la mirilla (el nivel sube desde aquí)
/* La botella espera en el piso junto a la rueda delantera: fuera de la línea de las cámaras de cada paso
   (antes quedaba entre la cámara y el tapón de drenaje y tapaba lo que se estaba haciendo). */
const PISO_BOTELLA = new THREE.Vector3(0.82, 0, 0.34);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const VISTAS = {
  general: [V(0.07, 0.32, 0.05), V(0.75, 0.62, 1.05)],
  tapa: [V(0.03, 0.47, 0.13), V(0.25, 0.68, 0.62)],
  drenaje: [V(0.09, 0.15, 0.04), V(0.52, 0.28, 0.72)],
  filtro: [V(0.17, 0.3, 0.14), V(0.38, 0.42, 0.62)],
  llenar: [V(0.1, 0.52, 0.13), V(0.45, 0.8, 0.9)],
  mirilla: [V(-0.008, 0.298, 0.12), V(0.08, 0.37, 0.45)],
  trapo: [V(0.3, 0.02, 0.27), V(0.44, 0.2, 0.52)]
};
const TRAPO = new THREE.Vector3(0.3, 0.003, 0.27);

export const CUANDO = {
  titulo: "¿Cuándo se debe hacer un cambio de aceite?",
  intro: "El aceite lubrica, enfría y limpia el motor por dentro. Con el uso se ensucia y pierde sus propiedades, aunque el nivel siga bien. Por eso se cambia antes de que falle, no cuando el motor ya suena.",
  grupos: [
    { t: "Por kilometraje", x: ["Cada vez que se cumpla el intervalo del manual de la moto o el del aceite que usas.", "Ejemplo: la botella de aceite Bajaj 20W50 4T indica un intervalo de cambio de 7.500 km.", "Cambia también el filtro de aceite (o al menos revísalo) en cada cambio, según el manual."] },
    { t: "Por tiempo", x: ["Aunque casi no la uses: el aceite envejece en el motor.", "Se cambia por kilómetros o por tiempo, lo que ocurra primero (mira el tiempo que indica el manual)."] },
    { t: "Antes de tiempo (uso severo)", x: ["Mucho trancón, polvo o lluvia, viajes muy cortos, carga pesada o pasajero siempre.", "En estos casos el aceite se gasta más rápido: haz el cambio antes del intervalo normal."] },
    { t: "Señales de que ya toca", x: ["El nivel está por debajo de la marca mínima de la mirilla.", "El aceite está negro y espeso o huele a quemado.", "Los cambios entran duros o el motor suena y se calienta más de lo normal.", "Si el aceite se ve lechoso (como café con leche) hay refrigerante mezclado: no basta con cambiarlo, hay que revisar el motor."] },
    { t: "Qué aceite usar", x: ["Aceite para motor de 4 tiempos con embrague en aceite (norma JASO MA o MA2) y la viscosidad del manual, por ejemplo 20W50 4T.", "No uses aceite de carro: puede hacer patinar el embrague.", "Usa la cantidad que dice el manual: ni de menos ni de más."] }
  ]
};

const PASOS = [
  { t: "Prepara todo", ver: "general",
    x: "Ten a la mano: aceite nuevo de 4 tiempos con la viscosidad del manual (aquí, Bajaj 20W50 4T), filtro de aceite nuevo, arandela nueva para el tapón, bandeja de drenaje, embudo, llaves, torquímetro, guantes y un trapo.",
    pq: "Si te falta algo a mitad del trabajo, la moto queda abierta y sin aceite." },
  { t: "Calienta el motor 2 a 3 minutos", ver: "general",
    x: "Enciéndelo, déjalo en mínimo unos minutos y apágalo. Aquí se simula en pocos segundos.",
    pq: "El aceite tibio es más líquido: sale más rápido y arrastra la suciedad. Cuidado: el escape y el aceite quedan calientes; usa guantes." },
  { t: "Pon la moto derecha y nivelada", ver: "mirilla",
    x: "Sobre el caballete o un soporte, en piso plano. No la dejes apoyada en la pata lateral.",
    pq: "Inclinada, queda aceite viejo atrapado y después la mirilla marca mal." },
  { t: "Quita la tapa de llenado", ver: "tapa",
    x: "Gírala con la mano y déjala sobre el trapo, limpia y boca arriba.",
    pq: "Deja entrar aire: así el aceite sale parejo y sin borbotones." },
  { t: "Bandeja abajo y afloja el tapón de drenaje", ver: "drenaje",
    x: "Con la bandeja debajo del motor, afloja el tapón con la llave. La última vuelta se da con la mano, empujando el tapón hacia el motor, y se retira rápido.",
    pq: "Así el chorro no te cae en la mano y el tapón no se pierde dentro de la bandeja." },
  { t: "Deja escurrir todo el aceite", ver: "drenaje",
    x: "Espera hasta que solo caigan gotas. En la vida real son unos 5 a 10 minutos; aquí va acelerado.",
    pq: "Mira el aceite usado: negro es normal; lechoso indica refrigerante mezclado; brillos metálicos indican desgaste. Si ves algo raro, avísale al jefe de taller." },
  { t: "Revisa el tapón y cambia la arandela", ver: "trapo",
    x: "Limpia el tapón con el trapo. Si es magnético, mira lo que tiene pegado: un polvillo fino es normal; astillas o trozos de metal indican desgaste dentro del motor. Cambia la arandela de sellado por una nueva.",
    pq: "La arandela es de aluminio o cobre y se aplasta al apretar el tapón: si la reutilizas, ya no sella y el tapón gotea." },
  { t: "Cambia el filtro de aceite", ver: "filtro",
    x: "Quita los tornillos de la tapa del filtro, saca el filtro viejo, revisa el empaque (o-ring) de la tapa y pon el filtro nuevo en la posición correcta. Aprieta los tornillos en cruz.",
    pq: "El filtro retiene limaduras y carbón. Si solo cambias el aceite, el filtro sucio ensucia el aceite nuevo." },
  { t: "Pon el tapón de drenaje", ver: "drenaje",
    x: "Enróscalo con la mano las primeras vueltas (así no se cruza la rosca). Luego apriétalo con la llave y termina con el torquímetro al valor del manual.",
    pq: "La rosca del carter es de aluminio: si te pasas de fuerza se daña; si queda flojo, gotea." },
  { t: "Echa el aceite nuevo", ver: "llenar",
    x: "Pon el embudo en la boca de llenado y echa el aceite poco a poco. Usa la cantidad del manual: echa un poco menos, mira la mirilla y completa hasta quedar entre las marcas.",
    pq: "Si llenas de más, el aceite hace espuma, sube la presión dentro del motor y puede salir por los retenes." },
  { t: "Tapa, enciende y revisa el nivel", ver: "tapa",
    x: "Pon la tapa de llenado. Enciende el motor un minuto, apágalo, espera unos minutos con la moto derecha y mira la mirilla: el nivel debe quedar entre las marcas. Revisa que no gotee el tapón ni la tapa del filtro.",
    pq: "Al encender, el filtro y los conductos se llenan: por eso el nivel baja un poco y se revisa al final." },
  { t: "Anota y recicla", ver: "general",
    x: "Anota la fecha y el kilometraje del cambio (o pega una etiqueta). Lleva el aceite usado y el filtro viejo a un punto de recolección.",
    pq: "El aceite usado contamina muchísima agua: nunca se bota al desagüe ni a la tierra. El registro te dice cuándo toca el próximo cambio." }
];

export function crearCambioAceite(ctx) {
  /* ctx: { scene, herr, flyTo(t,p,dur), enfocar(names|null), usarHerramientas(), sfx(n),
           motor: { puede(), encendido(), alternar() }, contenedor, alSalir() } */
  let grupo = null, activo = false, paso = 0, ocupado = false, run = 0, platoAntes = null;
  const hechos = new Set();
  const tweens = [];
  const st = {};      // objetos de la escena y su estado

  /* ---------- Tiempo: todo avanza con el cuadro del simulador ---------- */
  const tween = (dur, fn) => new Promise((res) => tweens.push({ t: 0, dur: Math.max(0.01, dur), fn, res }));
  const espera = (s) => tween(s, () => {});
  async function hasta(cond, max) { let t = 0; while (!cond() && t < max) { await espera(0.1); t += 0.1; } }
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* ---------- Materiales y piezas ---------- */
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.5, metalness: 0.1 }, o));
  function rayas(c1, c2) {
    const c = document.createElement("canvas"); c.width = 16; c.height = 64; const g = c.getContext("2d");
    g.fillStyle = c1; g.fillRect(0, 0, 16, 64); g.fillStyle = c2;
    for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 16, 6);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function etiquetaBotella() {
    const c = document.createElement("canvas"); c.width = 256; c.height = 384; const g = c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, "#9c7f3f"); gr.addColorStop(0.5, "#d6b56a"); gr.addColorStop(1, "#9c7f3f");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 384);
    g.fillStyle = "#b2964f"; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2a1a10"; g.beginPath(); g.arc(128, 128, 92, 0, Math.PI * 2); g.fill();
    g.textAlign = "center"; g.fillStyle = "#ffffff"; g.font = "700 30px system-ui, sans-serif"; g.fillText("BAJAJ", 128, 92);
    g.fillStyle = "#f1d9a0"; g.font = "800 52px system-ui, sans-serif"; g.fillText("20W50", 128, 152);
    g.fillStyle = "#e9c77a"; g.font = "700 22px system-ui, sans-serif"; g.fillText("4T  ·  4A", 128, 188);
    g.fillStyle = "#1c120b"; g.fillRect(24, 258, 208, 110);
    g.fillStyle = "#e9c77a"; g.font = "600 16px system-ui, sans-serif"; g.fillText("INTERVALO DE CAMBIO", 128, 290);
    g.fillStyle = "#ffffff"; g.font = "800 44px system-ui, sans-serif"; g.fillText("7500 km", 128, 340);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function rectRedondo(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = 0;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  function crearBotella() {
    /* Botella de 1 L parecida a la Bajaj 20W50: dorada, tapa negra y etiqueta redonda. El origen es la boca. */
    const pivote = new THREE.Group(), b = new THREE.Group(); pivote.add(b); b.position.y = -0.245;
    const oro = std({ color: 0xbf9d55, metalness: 0.55, roughness: 0.35 });
    const cuerpo = new THREE.Mesh(new THREE.ExtrudeGeometry(rectRedondo(0.12, 0.2, 0.025), { depth: 0.062, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 8 }), oro);
    cuerpo.position.z = -0.031; b.add(cuerpo);
    const hombro = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.03, 24), oro); hombro.scale.z = 0.7; hombro.position.y = 0.215; b.add(hombro);
    const cuello = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.016, 20), oro); cuello.position.y = 0.237; b.add(cuello);
    const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.03, 24), std({ color: 0x111111, roughness: 0.6 })); tapa.position.y = 0.26; b.add(tapa);
    const eti = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.15), new THREE.MeshStandardMaterial({ map: etiquetaBotella(), roughness: 0.45, metalness: 0.2 }));
    eti.position.set(0, 0.1, 0.0375); b.add(eti);
    pivote.userData.tapa = tapa;
    return pivote;
  }
  function chorro(color) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); geo.translate(0, -0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.93, map: rayas("#ffffff", "#cfcfcf") });
    const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = 3; return m;
  }

  /* ---------- Piezas con forma real (no discos lisos) ---------- */
  const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  /* Rosca: perfil en zigzag (paso de 1,25 mm) de y0 a y1 */
  function rosca(r, y0, y1, mat) {
    const pts = [[0, y0], [r * 0.86, y0]]; let y = y0, k = 0;
    while (y < y1) { pts.push([k % 2 ? r * 0.86 : r, y]); y += 0.000625; k++; }
    pts.push([r * 0.86, y1], [0, y1]);
    return new THREE.Mesh(lathe(pts, 24), mat);
  }
  /* Arandela de sellado: anillo con hueco (cobre nueva; vieja, aplastada y oscura) */
  function arandela(nueva) {
    const g = lathe([[0.0062, 0], [0.0103, 0], [0.0105, 0.0004], [0.0105, nueva ? 0.0012 : 0.0008], [0.0103, nueva ? 0.0016 : 0.001], [0.0062, nueva ? 0.0016 : 0.001], [0.0062, 0]], 36);
    return new THREE.Mesh(g, std(nueva ? { color: 0xd8874a, metalness: 0.9, roughness: 0.22 } : { color: 0x6a4a30, metalness: 0.55, roughness: 0.65 }));
  }
  /* Tapón de drenaje: cabeza hexagonal de 17 mm con chaflán, collar, rosca y punta magnética */
  function taponReal(conRosca) {
    const g = new THREE.Group(), acero = std({ color: 0xb9bec5, metalness: 0.92, roughness: 0.28 });
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0062, 6), acero); hex.position.y = -0.0047; g.add(hex);
    const chaf = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0084, 0.0012, 24), acero); chaf.position.y = -0.0084; g.add(chaf);
    const marca = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.0003, 20), std({ color: 0x7c828a, metalness: 0.8, roughness: 0.5 })); marca.position.y = -0.0091; g.add(marca);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0096, 0.0096, 0.0014, 32), acero); collar.position.y = -0.0010; g.add(collar);
    if (conRosca) {
      g.add(rosca(0.006, 0.0, 0.016, std({ color: 0x9aa0a8, metalness: 0.85, roughness: 0.4 })));
      const iman = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.004, 20), std({ color: 0x2d3036, metalness: 0.4, roughness: 0.5 })); iman.position.y = 0.018; g.add(iman);
    }
    return g;
  }
  /* Filtro de papel plisado con tapas metálicas (eje a lo largo de Y del grupo) */
  function filtroReal(sucio) {
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(0.022, 0.022, 0.04, 120, 1, true), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), r = 0.0205 + 0.0016 * (Math.sin(a * 30) > 0 ? 1 : -1);
      pos.setXYZ(i, Math.cos(a) * r, pos.getY(i), Math.sin(a) * r);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, std({ color: sucio ? 0x4a3a22 : 0xece2c2, roughness: 0.9, side: THREE.DoubleSide })));
    const tapaM = std(sucio ? { color: 0x3b3328, metalness: 0.5, roughness: 0.6 } : { color: 0x1f5fb0, metalness: 0.6, roughness: 0.35 });
    [-0.0205, 0.0205].forEach((y) => { const t = new THREE.Mesh(lathe([[0.0075, 0], [0.0232, 0], [0.0236, 0.0015], [0.0075, 0.0015]], 40), tapaM); t.position.y = y - 0.00075; g.add(t); });
    const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.0074, 0.0074, 0.04, 20, 1, true), std({ color: 0x1b1c1f, roughness: 0.8, side: THREE.DoubleSide })); g.add(tubo);
    const goma = new THREE.Mesh(new THREE.TorusGeometry(0.0082, 0.0013, 8, 24), std({ color: 0x111111, roughness: 0.7 })); goma.rotation.x = Math.PI / 2; goma.position.y = 0.0215; g.add(goma);
    return g;
  }
  /* Tapa del filtro: aluminio con dos orejas para los pernos Allen y su empaque (o-ring) */
  function tapaFiltroReal() {
    const g = new THREE.Group(), alu = std({ color: 0x8e949c, metalness: 0.75, roughness: 0.32 });
    g.add(new THREE.Mesh(lathe([[0, 0.004], [0.026, 0.004], [0.0295, 0.0025], [0.031, -0.004], [0, -0.004]], 40), alu));
    [-1, 1].forEach((sx) => {
      const oreja = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.006, 24), alu); oreja.position.set(sx * 0.022, -0.001, 0); g.add(oreja);
      const hueco = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.0062, 16), std({ color: 0x15161a, roughness: 0.9 })); hueco.position.set(sx * 0.022, -0.0009, 0); g.add(hueco);
    });
    const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0014, 8, 40), std({ color: 0x101010, roughness: 0.6 })); anillo.rotation.x = Math.PI / 2; anillo.position.y = -0.0045; g.add(anillo);
    return g;
  }

  function construir() {
    grupo = new THREE.Group(); grupo.name = "Cambio_Aceite"; ctx.scene.add(grupo);
    const negro = std({ color: 0x1a1b1e, roughness: 0.55 }), metal = std({ color: 0xa9afb7, metalness: 0.8, roughness: 0.35 });
    /* Bandeja de drenaje */
    const perfil = [[0, 0], [0.15, 0], [0.172, 0.052], [0.166, 0.054], [0.145, 0.007], [0, 0.007]].map(([x, y]) => new THREE.Vector2(x, y));
    st.bandeja = new THREE.Group();
    st.bandeja.add(new THREE.Mesh(new THREE.LatheGeometry(perfil, 40), std({ color: 0x23262b, roughness: 0.6, side: THREE.DoubleSide })));
    st.aceiteBandeja = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.002, 36), std({ color: 0x2b1806, roughness: 0.12, metalness: 0.2 }));
    st.aceiteBandeja.visible = false; st.bandeja.add(st.aceiteBandeja);
    st.bandeja.position.set(0.7, 0.001, 0.6); grupo.add(st.bandeja);
    /* Tapón de drenaje (el que se ve puesto; las llaves usan su propio tornillo) */
    st.tapon = taponReal(false);
    const arPuesta = arandela(true); arPuesta.position.y = -0.0002; arPuesta.rotation.x = Math.PI; st.tapon.add(arPuesta);
    st.tapon.position.copy(TAPON); grupo.add(st.tapon);
    /* Tapa de llenado */
    st.tapaLlenado = new THREE.Group();
    st.tapaLlenado.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 24), negro));
    const asa = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.005), negro); asa.position.y = 0.009; st.tapaLlenado.add(asa);
    st.tapaQ = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), N_LLENADO);
    st.tapaLlenado.position.copy(LLENADO); st.tapaLlenado.quaternion.copy(st.tapaQ); grupo.add(st.tapaLlenado);
    /* Tapa y filtro de aceite */
    st.tapaFiltro = tapaFiltroReal();
    st.tapaFiltro.rotation.x = Math.PI / 2; st.tapaFiltro.position.copy(FILTRO); grupo.add(st.tapaFiltro);
    const filtro = (sucio) => { const m = filtroReal(sucio); m.rotation.x = Math.PI / 2; m.position.copy(FILTRO).add(V(0, 0, -0.03)); m.visible = false; grupo.add(m); return m; };
    st.filtroViejo = filtro(true); st.filtroNuevo = filtro(false);
    /* Aceite dentro del carter (se ve porque el motor queda semitransparente) y en la mirilla */
    st.aceiteMotor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1, 0.22), new THREE.MeshStandardMaterial({ color: 0x8a5a12, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.2 }));
    st.aceiteMotor.position.set(0.09, 0.25, -0.005); grupo.add(st.aceiteMotor);
    const mirGeo = new THREE.PlaneGeometry(0.016, 1); mirGeo.translate(0, 0.5, 0);
    st.nivelMirilla = new THREE.Mesh(mirGeo, new THREE.MeshBasicMaterial({ color: 0xd59a2a, transparent: true, opacity: 0.9 }));
    st.nivelMirilla.position.copy(MIRILLA); grupo.add(st.nivelMirilla);
    st.anillo = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.017, 36), new THREE.MeshBasicMaterial({ color: 0x57e6a8, transparent: true, opacity: 0, depthTest: false }));
    st.anillo.position.copy(MIRILLA).add(V(0, 0.009, 0.002)); st.anillo.renderOrder = 12; grupo.add(st.anillo);
    /* Botella y chorros */
    st.botella = crearBotella(); st.botella.position.copy(PISO_BOTELLA).add(V(0, 0.245, 0)); st.botella.scale.setScalar(0.001); grupo.add(st.botella);
    st.chorroViejo = chorro(0x2a1706); grupo.add(st.chorroViejo);
    st.chorroNuevo = chorro(0xd9a13a); grupo.add(st.chorroNuevo);
    st.gota = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), std({ color: 0x2a1706, roughness: 0.1 })); st.gota.visible = false; grupo.add(st.gota);
    /* Trapo en el piso, tapón para revisar (con limaduras y arandela vieja) y arandela nueva */
    st.trapo = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.17), std({ color: 0xb2302a, roughness: 0.95, side: THREE.DoubleSide }));
    st.trapo.rotation.set(-Math.PI / 2, 0, 0.3); st.trapo.position.copy(TRAPO); grupo.add(st.trapo);
    st.taponMano = taponReal(true); st.taponMano.children.forEach((c) => { c.position.y += 0.0035; });
    const piezasTapon = st.taponMano.children.splice(0); const limGrupo = new THREE.Group(); limGrupo.add(...piezasTapon);
    st.taponMano.add(limGrupo, new THREE.Group());
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.002 + (i % 3) * 0.0012; const ch = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.0008, 0.0012), std({ color: 0x6d7178, metalness: 0.9, roughness: 0.3 })); ch.position.set(Math.cos(a) * r, 0.0237, Math.sin(a) * r); st.taponMano.add(ch); }   // limaduras pegadas al imán (índices 2 a 15)
    st.arandelaVieja = arandela(false);
    st.arandelaVieja.position.y = 0.004; st.taponMano.add(st.arandelaVieja);
    st.taponMano.visible = false; grupo.add(st.taponMano);
    st.arandelaNueva = arandela(true);
    st.arandelaNueva.position.copy(TRAPO).add(V(0.06, 0.002, 0.03)); st.arandelaNueva.visible = false; grupo.add(st.arandelaNueva);
    /* Embudo naranja (se pone en la boca de llenado al echar el aceite) */
    const pe = [[0.006, 0], [0.0075, 0], [0.009, 0.03], [0.045, 0.08], [0.047, 0.086], [0.043, 0.086], [0.0065, 0.032]].map(([x, y]) => new THREE.Vector2(x, y));
    st.embudo = new THREE.Mesh(new THREE.LatheGeometry(pe, 32), std({ color: 0xff7a1a, roughness: 0.5, side: THREE.DoubleSide }));
    st.embudo.quaternion.copy(st.tapaQ); st.embudo.position.copy(TRAPO).add(V(-0.08, 0, -0.06)); st.embudo.visible = false; grupo.add(st.embudo);
    /* Marcas de la mirilla (MÁX arriba, MÍN abajo) */
    const marca = (txt, y) => {
      const c = document.createElement("canvas"); c.width = 96; c.height = 40; const g = c.getContext("2d");
      g.fillStyle = "rgba(10,12,16,.75)"; g.fillRect(0, 0, 96, 40); g.fillStyle = "#fff"; g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(txt, 48, 29);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.006), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false }));
      sp.position.set(MIRILLA.x - 0.019, y, MIRILLA.z + 0.002); sp.renderOrder = 13; grupo.add(sp);
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.0006), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
      ln.position.set(MIRILLA.x, y, MIRILLA.z + 0.0015); ln.renderOrder = 13; grupo.add(ln);
    };
    marca("MÁX", MIRILLA.y + 0.0155); marca("MÍN", MIRILLA.y + 0.004);
    st.nivel = 0.75; st.charco = 0;
    ponerNivel(st.nivel);
  }
  function ponerNivel(n) {
    st.nivel = n;
    st.aceiteMotor.scale.y = Math.max(0.0005, 0.07 * n); st.aceiteMotor.position.y = 0.25 + 0.035 * n;
    st.nivelMirilla.scale.y = Math.max(0.0005, 0.019 * Math.min(1, n)); st.nivelMirilla.visible = n > 0.01;
  }
  function ponerCharco(n) {
    st.charco = n; st.aceiteBandeja.visible = n > 0.01; st.aceiteBandeja.position.y = 0.008 + 0.03 * n;
    st.aceiteBandeja.scale.setScalar(0.78 + 0.18 * n); st.aceiteBandeja.scale.y = 1;
  }
  function verChorro(m, arriba, abajo, grosor) {
    const largo = arriba.y - abajo.y;
    m.visible = grosor > 0.0004 && largo > 0.002;
    m.position.copy(arriba); m.scale.set(grosor, Math.max(0.001, largo), grosor);
  }
  /* La botella solo se ve cuando se usa: al preparar los materiales y al echar el aceite nuevo */
  const verBotella = (on, dur = 0.5) => {
    if (!st.botella) return Promise.resolve();
    const s0 = st.botella.scale.x, s1 = on ? 1 : 0.001;
    if (on) st.botella.visible = true;
    if (Math.abs(s0 - s1) < 0.01) { if (!on) st.botella.visible = false; return Promise.resolve(); }
    return tween(dur, (k) => { st.botella.scale.setScalar(Math.max(0.001, s0 + (s1 - s0) * ease(k))); if (!on && k >= 1) st.botella.visible = false; });
  };
  const ir = (vista, dur = 1.1) => { const v = VISTAS[vista]; ctx.flyTo(v[0].clone(), v[1].clone(), dur); return espera(dur); };
  const usarH = () => { try { return ctx.usarHerramientas(); } catch (e) { return false; } };

  /* ---------- Lo que pasa en cada paso ---------- */
  const ACCION = [
    async () => {                                                     // 1. preparar
      const b = st.bandeja.position.clone(), destino = V(TAPON.x, 0.001, TAPON.z);
      await Promise.all([
        tween(1.4, (k) => { st.bandeja.position.lerpVectors(b, destino, ease(k)); }),
        tween(0.9, (k) => { st.botella.scale.setScalar(Math.max(0.001, ease(k))); })
      ]);
    },
    async () => {                                                     // 2. calentar el motor
      if (!ctx.motor.puede()) { ctx.aviso("Aquí el motor no puede arrancar (falta una pieza). En la vida real se calienta 2 a 3 minutos."); await espera(1.2); return; }
      if (!ctx.motor.encendido()) ctx.motor.alternar();
      await hasta(() => ctx.motor.encendido(), 5);
      await espera(3.2);
      if (ctx.motor.encendido()) ctx.motor.alternar();
      await espera(0.6);
    },
    async () => { tween(2.2, (k) => { st.anillo.material.opacity = Math.sin(k * Math.PI) * 0.9; }); await espera(2.2); },   // 3. nivelada
    async () => {                                                     // 4. tapa de llenado
      const p0 = LLENADO.clone(), ladoP = V(0.32, 0.006, 0.42);
      ctx.sfx("giro");
      await tween(1.1, (k) => { const qz = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -k * Math.PI * 3); st.tapaLlenado.quaternion.copy(st.tapaQ).multiply(qz); st.tapaLlenado.position.copy(p0).addScaledVector(N_LLENADO, k * 0.018); });
      const p1 = st.tapaLlenado.position.clone(), q1 = st.tapaLlenado.quaternion.clone();
      await tween(0.9, (k) => { const e = ease(k); st.tapaLlenado.position.lerpVectors(p1, ladoP, e); st.tapaLlenado.position.y += Math.sin(e * Math.PI) * 0.12; st.tapaLlenado.quaternion.slerpQuaternions(q1, new THREE.Quaternion(), e); });
    },
    async () => {                                                     // 5. aflojar el tapón
      let libre = 0.8;
      if (usarH()) {
        st.tapon.visible = false;
        const r = ctx.herr.plan(["llave"], "quitar", { P: TAPON.clone(), n: V(0, -1, 0), h: V(1, 0, 0) }, { pieza: "Tapon_Drenaje", piezaTxt: "el tapón de drenaje", pernos: 1 });
        if (r.pasos) libre = r.freeAt; else st.tapon.visible = true;
        if (st.tapon.visible) await tween(0.8, (k) => { st.tapon.position.copy(TAPON).add(V(0, -0.03 * k, 0)); st.tapon.rotation.y = k * 8; });
        else await espera(Math.max(0.3, libre - 0.25));
      } else await tween(0.8, (k) => { st.tapon.position.copy(TAPON).add(V(0, -0.03 * k, 0)); st.tapon.rotation.y = k * 8; });
      if (st.tapon.visible) st.tapon.visible = false;
      /* Primer chorro: sale con fuerza */
      await tween(0.7, (k) => { verChorro(st.chorroViejo, TAPON, V(TAPON.x, 0.008, TAPON.z), 0.0055 * ease(k)); ponerNivel(0.75 - 0.05 * k); ponerCharco(0.06 * k); });
      await espera(0.6);
    },
    async () => {                                                     // 6. escurrir
      ctx.aviso("Escurriendo… (en la vida real, 5 a 10 minutos)");
      const n0 = st.nivel, c0 = st.charco;
      let minuto = -1;
      await tween(5.5, (k) => {
        const mm = Math.floor(k * 10);
        if (mm !== minuto) { minuto = mm; ctx.aviso(`Escurriendo: minuto ${mm + 1} de 10 (acelerado). ${mm < 4 ? "Sale un chorro fuerte y oscuro." : mm < 8 ? "El chorro se adelgaza." : "Ya casi solo caen gotas."}`); }
        const grosor = 0.0055 * Math.pow(1 - k, 0.6);
        verChorro(st.chorroViejo, TAPON, V(TAPON.x, 0.008 + 0.03 * st.charco, TAPON.z), grosor);
        ponerNivel(n0 * (1 - k)); ponerCharco(c0 + (0.85 - c0) * ease(k));
      });
      st.chorroViejo.visible = false;
      /* Últimas gotas */
      st.gota.visible = true;
      await tween(2.2, (k) => { const f = (k * 3) % 1; st.gota.position.copy(TAPON).add(V(0, -0.004 - f * (TAPON.y - 0.035), 0)); st.gota.scale.setScalar(f < 0.1 ? f * 10 : 1); });
      st.gota.visible = false; ponerNivel(0);
      ctx.aviso("Aceite usado: negro y sin brillos metálicos. Es normal para un aceite que cumplió su kilometraje.");
    },
    async () => {                                                     // revisar el tapón y cambiar la arandela
      try { ctx.herr.ocultarPernos("Tapon_Drenaje", true); } catch (e) { /* sin herramientas */ }
      const desde = ctx.herr && ctx.herr.plato ? ctx.herr.plato.position.clone().add(V(0, 0.02, 0)) : TAPON.clone(), sobre = TRAPO.clone().add(V(0, 0.0045, 0));
      st.taponMano.visible = true; st.taponMano.rotation.set(0, 0, 0); st.arandelaVieja.visible = true; st.arandelaVieja.position.set(0, 0.004, 0);
      await tween(1.1, (k) => { const e = ease(k); st.taponMano.position.lerpVectors(desde, sobre, e); st.taponMano.position.y += Math.sin(e * Math.PI) * 0.15; });
      ctx.aviso("Limaduras finas pegadas al imán del tapón: es normal. Si vieras trozos o astillas, habría que revisar el motor.");
      await tween(1.6, (k) => { st.taponMano.rotation.y = k * Math.PI * 2; });
      ctx.aviso("Se limpia el tapón y se saca la arandela vieja: está aplastada y ya no sella.");
      await tween(0.6, (k) => { st.taponMano.children.forEach((c, i) => { if (i >= 2 && i < 16) c.visible = k < 0.5; }); });
      const av0 = st.arandelaVieja.position.clone();
      await tween(0.9, (k) => { const e = ease(k); st.arandelaVieja.position.lerpVectors(av0, V(-0.07, -0.003, 0.03), e); st.arandelaVieja.position.y += Math.sin(e * Math.PI) * 0.05; });
      st.arandelaNueva.visible = true;
      const an0 = st.arandelaNueva.position.clone();
      await tween(0.9, (k) => { const e = ease(k); st.arandelaNueva.position.lerpVectors(an0, sobre.clone().add(V(0, 0.004, 0)), e); st.arandelaNueva.position.y += Math.sin(e * Math.PI) * 0.05; });
      ctx.sfx("encaje");
      ctx.aviso("Arandela nueva puesta. El tapón queda listo para volver al motor.");
      await espera(1);
      /* El tapón (con su arandela nueva) vuelve al plato, listo para ponerlo */
      st.arandelaNueva.visible = false; st.arandelaVieja.visible = false;
      const p0 = st.taponMano.position.clone();
      await tween(0.9, (k) => { const e = ease(k); st.taponMano.position.lerpVectors(p0, desde, e); st.taponMano.position.y += Math.sin(e * Math.PI) * 0.12; });
      st.taponMano.visible = false;
      try { ctx.herr.ocultarPernos("Tapon_Drenaje", false); } catch (e) { /* sin herramientas */ }
    },
    async () => {                                                     // 7. filtro
      const at = { P: FILTRO.clone().add(V(0, 0, 0.004)), n: V(0, 0, 1), h: V(0, 1, 0) };
      if (usarH()) { const r = ctx.herr.plan(["allen"], "quitar", at, { pieza: "Tapa_Filtro_Aceite", piezaTxt: "la tapa del filtro", pernos: 2, radio: 0.022 }); await espera(r.pasos ? r.freeAt : 0.6); }
      const tapaLado = V(0.36, 0.006, 0.36), filLado = V(0.42, 0.024, 0.3);
      await tween(0.7, (k) => { st.tapaFiltro.position.copy(FILTRO).add(V(0, 0, 0.05 * ease(k))); });
      const pT = st.tapaFiltro.position.clone();
      await tween(0.9, (k) => { const e = ease(k); st.tapaFiltro.position.lerpVectors(pT, tapaLado, e); st.tapaFiltro.position.y += Math.sin(e * Math.PI) * 0.1; st.tapaFiltro.rotation.x = Math.PI / 2 * (1 - e); });
      st.filtroViejo.visible = true;
      const f0 = FILTRO.clone().add(V(0, 0, -0.03));
      await tween(0.8, (k) => { st.filtroViejo.position.copy(f0).add(V(0, 0, 0.07 * ease(k))); });
      const f1 = st.filtroViejo.position.clone();
      await tween(0.9, (k) => { const e = ease(k); st.filtroViejo.position.lerpVectors(f1, filLado, e); st.filtroViejo.position.y += Math.sin(e * Math.PI) * 0.1; st.filtroViejo.rotation.x = Math.PI / 2 * (1 - e); });
      ctx.aviso("Filtro viejo afuera: compáralo con el nuevo. Pon un poco de aceite nuevo en el empaque.");
      st.filtroNuevo.visible = true;
      const n0 = FILTRO.clone().add(V(0.12, 0.08, 0.12));
      await tween(1.1, (k) => { const e = ease(k); st.filtroNuevo.position.lerpVectors(n0, f0, e); });
      await tween(0.9, (k) => { const e = ease(k); st.tapaFiltro.position.lerpVectors(tapaLado, FILTRO, e); st.tapaFiltro.position.y += Math.sin(e * Math.PI) * 0.1; st.tapaFiltro.rotation.x = Math.PI / 2 * e; });
      ctx.sfx("encaje");
      if (usarH()) { const r = ctx.herr.plan(["allen"], "poner", at, { pieza: "Tapa_Filtro_Aceite", piezaTxt: "la tapa del filtro", pernos: 2, radio: 0.022 }); await espera(r.pasos ? r.total : 0.6); }
    },
    async () => {                                                     // 8. tapón con arandela nueva
      if (usarH()) {
        const r = ctx.herr.plan(["llave", "torq"], "poner", { P: TAPON.clone(), n: V(0, -1, 0), h: V(1, 0, 0) }, { pieza: "Tapon_Drenaje", piezaTxt: "el tapón de drenaje", pernos: 1 });
        if (r.pasos) { await espera(r.total); st.tapon.position.copy(TAPON); st.tapon.visible = true; return; }
      }
      st.tapon.visible = true;
      await tween(0.9, (k) => { st.tapon.position.copy(TAPON).add(V(0, -0.03 * (1 - k), 0)); st.tapon.rotation.y = (1 - k) * 8; });
      ctx.sfx("clic");
    },
    async () => {                                                     // 9. aceite nuevo (con embudo, en dos tandas)
      /* La botella vuelve a aparecer junto a la rueda, lista para usarla */
      st.botella.position.copy(PISO_BOTELLA).add(V(0, 0.245, 0)); st.botella.quaternion.identity();
      await verBotella(true, 0.6);
      /* Embudo en la boca de llenado */
      const e0 = st.embudo.position.clone(); st.embudo.visible = true;
      await tween(1, (k) => { const e = ease(k); st.embudo.position.lerpVectors(e0, LLENADO, e); st.embudo.position.y += Math.sin(e * Math.PI) * 0.15; });
      const bocaEmbudo = LLENADO.clone().addScaledVector(N_LLENADO, 0.086);
      const p0 = st.botella.position.clone(), boca = bocaEmbudo.clone().add(V(0.012, 0.05, 0));
      const qInclinada = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 2.15);
      await tween(1.4, (k) => { const e = ease(k); st.botella.position.lerpVectors(p0, boca, e); st.botella.position.y += Math.sin(e * Math.PI) * 0.18; });
      st.botella.userData.tapa.visible = false;
      await tween(0.8, (k) => { st.botella.quaternion.slerpQuaternions(new THREE.Quaternion(), qInclinada, ease(k)); });
      const verter = (dur, n0, n1) => tween(dur, (k) => {
        verChorro(st.chorroNuevo, boca.clone().add(V(0, -0.002, 0)), bocaEmbudo, 0.0042 * Math.min(1, k * 6) * Math.min(1, (1 - k) * 6));
        ponerNivel(n0 + (n1 - n0) * ease(k));
        if (k < 0.05) ctx.aviso(n1 < 0.5 ? "Echando aceite nuevo poco a poco, sin pasar el embudo…" : "Completando hasta quedar entre las marcas…");
      });
      await verter(3.4, st.nivel, 0.32);
      st.chorroNuevo.visible = false;
      await tween(0.5, (k) => { st.botella.quaternion.slerpQuaternions(qInclinada, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.2), ease(k)); });
      /* Pausa: se mira la mirilla antes de completar */
      ctx.aviso("Pausa con más o menos el 90 % del aceite: mira la mirilla. El nivel todavía está cerca del MÍN; falta un poco.");
      await ir("mirilla", 0.9); await espera(1.4); await ir("llenar", 0.9);
      await tween(0.5, (k) => { st.botella.quaternion.slerpQuaternions(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.2), qInclinada, ease(k)); });
      await verter(1.6, st.nivel, 0.82);
      st.chorroNuevo.visible = false;
      ctx.aviso("Listo: se echó la cantidad del manual. Sin llenar de más.");
      await tween(0.7, (k) => { st.botella.quaternion.slerpQuaternions(qInclinada, new THREE.Quaternion(), ease(k)); });
      st.botella.userData.tapa.visible = true;
      const pB = st.botella.position.clone();
      await tween(1.2, (k) => { const e = ease(k); st.botella.position.lerpVectors(pB, p0, e); st.botella.position.y += Math.sin(e * Math.PI) * 0.15; });
      const eB = st.embudo.position.clone();
      await Promise.all([
        tween(0.9, (k) => { const e = ease(k); st.embudo.position.lerpVectors(eB, e0, e); st.embudo.position.y += Math.sin(e * Math.PI) * 0.12; }),
        verBotella(false, 0.6)                                          // se guarda: ya no hace falta
      ]);
    },
    async () => {                                                     // 10. tapa, encender y revisar
      const pT = st.tapaLlenado.position.clone(), qT = st.tapaLlenado.quaternion.clone(), arriba = LLENADO.clone().addScaledVector(N_LLENADO, 0.018);
      await tween(0.9, (k) => { const e = ease(k); st.tapaLlenado.position.lerpVectors(pT, arriba, e); st.tapaLlenado.position.y += Math.sin(e * Math.PI) * 0.12; st.tapaLlenado.quaternion.slerpQuaternions(qT, st.tapaQ, e); });
      ctx.sfx("giro");
      await tween(1, (k) => { const qz = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (1 - k) * -Math.PI * 3); st.tapaLlenado.quaternion.copy(st.tapaQ).multiply(qz); st.tapaLlenado.position.copy(arriba).addScaledVector(N_LLENADO, -0.018 * k); });
      await ir("mirilla", 1);
      if (ctx.motor.puede()) {
        if (!ctx.motor.encendido()) ctx.motor.alternar();
        await hasta(() => ctx.motor.encendido(), 5);
        await tween(2.4, (k) => ponerNivel(0.82 - 0.22 * Math.min(1, k * 2)));   // el filtro y los conductos se llenan
        if (ctx.motor.encendido()) ctx.motor.alternar();
        await tween(1.6, (k) => ponerNivel(0.6 - 0.05 * k));
      } else ponerNivel(0.56);
      ctx.aviso("Nivel entre las marcas de la mirilla: ¡correcto!");
      await tween(2.4, (k) => { st.anillo.material.opacity = Math.abs(Math.sin(k * Math.PI * 3)) * 0.95; });
      st.anillo.material.opacity = 0;
    },
    async () => {                                                     // 11. anotar y reciclar
      const lejos = V(1.0, 0.001, 1.1), b0 = st.bandeja.position.clone(), f0 = st.filtroViejo.position.clone();
      await tween(1.6, (k) => { const e = ease(k); st.bandeja.position.lerpVectors(b0, lejos, e); st.filtroViejo.position.lerpVectors(f0, lejos.clone().add(V(0, 0.07, 0)), e); });
      await tween(0.8, (k) => { const s = Math.max(0.001, 1 - k); st.bandeja.scale.setScalar(s); st.filtroViejo.scale.setScalar(s); });
    }
  ];

  /* ---------- Etiquetas: dicen qué es cada pieza mientras se usa ---------- */
  if (!document.getElementById("ac-et-css")) {
    const css = document.createElement("style"); css.id = "ac-et-css";
    css.textContent = `.ac-etiquetas{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden}
      .ac-et{position:absolute;left:0;top:0;white-space:nowrap;font:600 12px/1.2 system-ui,sans-serif;color:#fff;background:rgba(12,14,18,.82);
        border:1px solid rgba(255,176,32,.7);border-radius:8px;padding:3px 8px;box-shadow:0 4px 14px rgba(0,0,0,.35);transition:opacity .2s}
      .ac-et::after{content:"";position:absolute;left:50%;top:100%;width:1px;height:14px;background:rgba(255,176,32,.8)}
      .ac-et[hidden]{display:none}`;
    document.head.appendChild(css);
  }
  const capaEt = document.createElement("div"); capaEt.className = "ac-etiquetas"; capaEt.hidden = true; ctx.contenedor.appendChild(capaEt);
  let etiquetas = [];
  function etiqueta(obj, txt, pasos, off = [0, 0.035, 0]) {
    if (!obj) return;
    const d = document.createElement("span"); d.className = "ac-et"; d.textContent = txt; d.hidden = true; capaEt.appendChild(d);
    etiquetas.push({ obj, d, pasos: new Set(pasos), off: V(off[0], off[1], off[2]) });
  }
  function crearEtiquetas() {
    capaEt.innerHTML = ""; etiquetas = [];
    etiqueta(st.bandeja, "Bandeja de drenaje", [0, 4, 5], [0, 0.07, 0]);
    if (ctx.herr && ctx.herr.plato) etiqueta(ctx.herr.plato, "Bandeja magnética: aquí quedan los tornillos", [4, 5, 6, 7, 8], [0, 0.04, 0]);
    etiqueta(st.tapon, "Tapón de drenaje (17 mm)", [4, 8, 10], [0, -0.02, 0.01]);
    etiqueta(st.taponMano, "Tapón con imán: limaduras finas = normal", [6], [0, 0.045, 0]);
    etiqueta(st.arandelaVieja, "Arandela vieja (aplastada)", [6], [0, 0.02, 0]);
    etiqueta(st.arandelaNueva, "Arandela de cobre nueva", [6], [0, 0.02, 0]);
    etiqueta(st.tapaFiltro, "Tapa del filtro (2 pernos Allen)", [7], [0, 0.045, 0]);
    etiqueta(st.filtroViejo, "Filtro viejo (sucio)", [7, 11], [0, 0.04, 0]);
    etiqueta(st.filtroNuevo, "Filtro nuevo", [7], [0, 0.04, 0]);
    etiqueta(st.tapaLlenado, "Tapa de llenado", [3, 10], [0, 0.03, 0]);
    etiqueta(st.embudo, "Embudo", [9], [0, 0.1, 0]);
    etiqueta(st.botella, "Aceite 20W50 4T (JASO MA)", [0, 9], [0, 0.07, 0]);
    etiqueta(st.nivelMirilla, "Mirilla: el nivel va entre MÍN y MÁX", [2, 9, 10], [0, 0.03, 0.01]);
    etiqueta(st.trapo, "Trapo limpio", [6], [0, 0.01, 0]);
  }
  const _w = new THREE.Vector3();
  const seVe = (o) => { for (let x = o; x; x = x.parent) { if (!x.visible) return false; if (x.scale && x.scale.x < 0.05) return false; } return true; };
  function moverEtiquetas() {
    if (!ctx.camera || capaEt.hidden) return;
    const W = capaEt.clientWidth, H = capaEt.clientHeight;
    etiquetas.forEach((e) => {
      let ver = e.pasos.has(paso) && seVe(e.obj);
      if (ver) {
        e.obj.getWorldPosition(_w).add(e.off).project(ctx.camera);
        ver = _w.z < 1 && Math.abs(_w.x) < 1.1 && Math.abs(_w.y) < 1.1;
        if (ver) e.d.style.transform = `translate(${((_w.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-_w.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, calc(-100% - 14px))`;
      }
      if (e.d.hidden === ver) e.d.hidden = !ver;
    });
  }

  /* ---------- Tarjeta en pantalla ---------- */
  const card = document.createElement("section");
  card.id = "aceite-card"; card.className = "panel"; card.hidden = true; card.setAttribute("aria-label", "Cambio de aceite paso a paso");
  ctx.contenedor.appendChild(card);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let avisoTxt = "", kmHoy = "";
  const resp = {};
  const PREGUNTAS = [
    { p: "¿Por qué se calienta el motor antes de vaciar el aceite?", o: ["Para que el aceite salga más fácil y arrastre la suciedad", "Para que el aceite nuevo entre más rápido", "No hace falta calentarlo"], ok: 0,
      x: "El aceite tibio es más líquido: sale mejor y se lleva la suciedad que está en suspensión." },
    { p: "¿Qué haces con la arandela del tapón de drenaje?", o: ["La reutilizo si se ve bien", "La cambio por una nueva", "Le pongo pegante para que no gotee"], ok: 1,
      x: "La arandela se aplasta al apretar el tapón: una usada ya no sella bien." },
    { p: "¿Cuándo y cómo se revisa el nivel final?", o: ["Apenas termino de echar el aceite, con la moto en la pata lateral", "Con la moto derecha, después de encenderla un minuto y esperar", "Con el motor encendido"], ok: 1,
      x: "Al encender, el filtro y los conductos se llenan y el nivel baja: se revisa después, con la moto derecha." }
  ];
  function proximo() {
    const n = parseInt(kmHoy, 10);
    if (!(n >= 0)) return "Escribe el kilometraje para calcular el próximo cambio.";
    return `Próximo cambio: a los <b>${(n + 7500).toLocaleString("es-CO")} km</b> (intervalo de 7.500 km del aceite Bajaj 20W50 4T), o antes si el uso es severo. Anótalo en una etiqueta o en la bitácora.`;
  }
  ctx.aviso = ctx.aviso || ((t) => { avisoTxt = t; pintar(); });

  function pintar() {
    if (!activo) { card.hidden = true; return; }
    card.hidden = false;
    const fin = paso >= PASOS.length, p = PASOS[Math.min(paso, PASOS.length - 1)];
    card.innerHTML = `<div class="ac-head"><div><small>Cambio de aceite · ${fin ? "terminado" : `paso ${paso + 1} de ${PASOS.length}`}</small><h2>${fin ? "¡Cambio de aceite listo!" : esc(p.t)}</h2></div>
        <button class="p-close" id="ac-x" aria-label="Salir del cambio de aceite">✕</button></div>
      <div class="ac-prog"><i style="--p:${(Math.min(paso + (ocupado ? 0.5 : 0), PASOS.length) / PASOS.length) * 100}%"></i></div>
      ${fin ? `<p>Hiciste el cambio completo: aceite y filtro nuevos, tapón con arandela nueva y nivel revisado.</p>
        <div class="ac-km"><label for="ac-km">Kilometraje de hoy (lo que marca el tablero)</label><input id="ac-km" type="number" inputmode="numeric" min="0" placeholder="Ej.: 12500" value="${esc(kmHoy)}"><div id="ac-prox">${proximo()}</div></div>
        <h3 class="ac-h">Comprueba lo que aprendiste</h3>
        ${PREGUNTAS.map((q, i) => `<div class="ac-q"><b>${i + 1}. ${esc(q.p)}</b>${q.o.map((o, j) => `<button class="ac-op${resp[i] === j ? (j === q.ok ? " bien" : " mal") : ""}" data-q="${i}" data-o="${j}">${esc(o)}</button>`).join("")}${resp[i] !== undefined ? `<small>${resp[i] === q.ok ? "✔ Correcto. " : "✘ No. "}${esc(q.x)}</small>` : ""}</div>`).join("")}`
        : `<p>${esc(p.x)}</p><div class="ac-pq"><b>¿Por qué?</b> ${esc(p.pq)}</div>`}
      ${avisoTxt && !fin ? `<div class="ac-aviso">${esc(avisoTxt)}</div>` : ""}
      <div class="row-btns">${fin ? `${ctx.pruebaManejo ? `<button class="btn primary" id="ac-manejo" title="Rueda la moto y revisa que todo quedó bien">🏍️ Prueba de manejo</button>` : ""}<button class="btn${ctx.pruebaManejo ? "" : " primary"}" id="ac-salir">Terminar</button><button class="chip" id="ac-otra">Repetir el cambio</button>`
        : `<button class="btn primary" id="ac-sig" ${ocupado ? "disabled" : ""}>${ocupado ? "Trabajando…" : hechos.has(paso) ? (paso === PASOS.length - 1 ? "Terminar ▶" : "Siguiente paso ▶") : paso === 0 ? "Empezar ▶" : "Hacer este paso ▶"}</button>`}</div>
      <details class="ac-lista"><summary>Todos los pasos</summary><ol>${PASOS.map((q, i) => `<li class="${hechos.has(i) ? "ok" : i === paso ? "now" : ""}">${esc(q.t)}</li>`).join("")}</ol></details>`;
    card.querySelector("#ac-x").addEventListener("click", () => salir());
    const sig = card.querySelector("#ac-sig"); if (sig) sig.addEventListener("click", avanzar);
    const sl = card.querySelector("#ac-salir"); if (sl) sl.addEventListener("click", () => salir());
    const pm = card.querySelector("#ac-manejo"); if (pm) pm.addEventListener("click", () => { salir(true); ctx.pruebaManejo(); });
    const ot = card.querySelector("#ac-otra"); if (ot) ot.addEventListener("click", () => { salir(true); iniciar(); });
    const km = card.querySelector("#ac-km");
    if (km) km.addEventListener("input", () => { kmHoy = km.value; const d = card.querySelector("#ac-prox"); if (d) d.innerHTML = proximo(); });
    card.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { resp[+b.dataset.q] = +b.dataset.o; pintar(); }));
  }
  async function avanzar() {
    if (ocupado) return;
    if (hechos.has(paso)) paso++;                       // el paso actual ya se hizo: pasa al siguiente y lo hace
    if (paso >= PASOS.length) { pintar(); return; }
    const id = run, i = paso;
    ocupado = true; avisoTxt = ""; pintar();
    if (i !== 0 && i !== 9) verBotella(false, 0.4);                    // fuera de la vista mientras no se usa
    await ir(PASOS[i].ver, 0.9);
    if (id !== run) return;
    await ACCION[i]();
    if (id !== run) return;
    ocupado = false; hechos.add(i); pintar();
  }

  function iniciar() {
    if (activo) return;
    activo = true; paso = 0; ocupado = false; hechos.clear(); avisoTxt = ""; run++;
    construir();
    crearEtiquetas(); capaEt.hidden = false;
    /* La bandeja magnética de tornillos se pone en el piso, a la vista, junto al trabajo */
    if (ctx.herr && ctx.herr.plato) { platoAntes = ctx.herr.plato.position.clone(); ctx.herr.plato.position.set(0.5, 0, 0.47); }
    ctx.enfocar(["Motor_Mirilla_Aceite", "Motor_Mirilla_Aceite_Marca"]);
    ctx.contenedor.classList.add("aceite-on");
    ir("general", 1.2);
    pintar();
  }
  function salir(silencio) {
    if (!activo) return;
    activo = false; run++; tweens.length = 0; ocupado = false;
    if (grupo) { grupo.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); ctx.scene.remove(grupo); grupo = null; }
    try { ctx.herr.limpiarPernos("Tapon_Drenaje"); ctx.herr.limpiarPernos("Tapa_Filtro_Aceite"); } catch (e) { /* nada */ }
    if (platoAntes && ctx.herr && ctx.herr.plato) { ctx.herr.plato.position.copy(platoAntes); platoAntes = null; }
    capaEt.hidden = true; capaEt.innerHTML = ""; etiquetas = [];
    ctx.enfocar(null);
    card.hidden = true; ctx.contenedor.classList.remove("aceite-on");
    if (!silencio && ctx.alSalir) ctx.alSalir();
  }
  function tick(dt) {
    if (!activo) return;
    for (let i = 0; i < tweens.length; i++) {
      const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur);
      w.fn(k);
      if (k >= 1) { tweens.splice(i, 1); i--; w.res(); }
    }
    if (st.chorroViejo && st.chorroViejo.visible) st.chorroViejo.material.map.offset.y -= dt * 3;
    if (st.chorroNuevo && st.chorroNuevo.visible) st.chorroNuevo.material.map.offset.y -= dt * 3;
    moverEtiquetas();
  }
  return { iniciar, salir, tick, activo: () => activo };
}
