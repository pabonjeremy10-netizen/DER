/* =====================================================================
   casos.js — Casos de cliente (evaluación práctica de diagnóstico).

   UNA sola fuente para todo:
     - el simulador (diagnostico-runtime.js) muestra el caso y aplica la falla,
     - la plataforma (index.html) lista los casos,
     - el SERVIDOR (backend/src/services/diagnostico.js) elige la falla al azar
       y CALIFICA el registro de acciones con la función calificar() de aquí.

   Cómo funciona un caso:
     · Llega un cliente con un síntoma («no arranca»). La moto está COMPLETA:
       una pieza instalada está dañada, elegida al azar entre las fallas del caso.
     · No hay pasos guiados: el estudiante prueba la moto, inspecciona y mide,
       retira lo necesario, pide el repuesto que cree correcto, lo instala,
       verifica y entrega la moto.
     · La nota (0,0 a 5,0) sale de una rúbrica: prueba inicial, diagnóstico,
       evidencia, desmontaje eficiente, verificación y entrega.

   Para crear un caso nuevo copia uno de la lista CASOS y cambia sus fallas.
   Cada falla necesita: id, pieza (nombre de la pieza en el modelo 3D),
   fx (efecto en la simulación: noStart, overheat, noDrive…), sintoma
   (lo que se ve al probar la moto) y lectura (lo que muestra la inspección).
   ===================================================================== */
(function (raiz, crear) {
  const api = crear();
  if (typeof module === "object" && module.exports) module.exports = api;   // servidor (Node)
  else raiz.CASOS = api;                                                     // navegador
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- Precios de repuestos (pesos colombianos, referencia) ---------- */
  const PRECIOS = {
    Motor_Bujia: 28000, Componente_Electrico_Bobina: 95000, Bateria: 185000, Componente_Electrico_ECU: 950000,
    Componente_Electrico_Motor_Arranque: 290000, Componente_Electrico_Regulador: 120000,
    Refrig_Tapa_Radiador: 38000, Refrig_Radiador: 340000, Refrig_Vaso_Expansion: 65000,
    Cadena_Pinon_Delantero: 48000, Cadena_Pinon_Trasero: 95000, Cadena_Transmision: 130000,
    Embrague_Discos_Friccion: 160000, Embrague_Discos_Acero: 115000
  };

  /* ---------- Cómo se revisa cada pieza cuando está BUENA ----------
     herr: vista (ojo y lupa) | multi (multímetro) | presion (probador de tapas) | calibre (pie de rey o galga)
     requiere: "retirada" (hay que sacarla primero) | "frio" (motor a menos de 95 °C) | "motor" (motor encendido)
     pantalla: lo que marca el multímetro [valor, unidad] */
  const REVISIONES = {
    Motor_Bujia: { herr: "calibre", requiere: "retirada", normal: "Electrodo limpio, color café claro; separación de 0,8 mm (correcto: 0,8–0,9 mm)." },
    Componente_Electrico_Bobina: { herr: "multi", pantalla: ["3.4", "Ω"], normal: "Resistencia del primario 3,4 Ω (correcto: 3–5 Ω). La bobina está bien." },
    Bateria: { herr: "multi", pantalla: ["12.7", "V DC"], normal: "12,7 V en reposo (correcto: 12,4–12,8 V). La batería está cargada." },
    Componente_Electrico_ECU: { herr: "multi", pantalla: ["5.0", "V ref"], normal: "Alimentación y referencia de 5 V correctas; sin códigos de falla en el tablero." },
    Componente_Electrico_Motor_Arranque: { herr: "multi", pantalla: ["0.3", "Ω"], normal: "Bobinado con continuidad (0,3 Ω); escobillas en buen estado." },
    Componente_Electrico_Regulador: { herr: "multi", requiere: "motor", pantalla: ["14.1", "V DC"], normal: "Con el motor encendido la batería recibe 14,1 V (correcto: 13,5–14,5 V). Carga bien." },
    Refrig_Tapa_Radiador: { herr: "presion", requiere: "frio", normal: "La tapa sostiene 1,1 bar en el probador y el empaque está sano." },
    Refrig_Radiador: { herr: "vista", normal: "Panal limpio, el aire pasa; sin fugas en los tanques." },
    Refrig_Vaso_Expansion: { herr: "vista", normal: "Nivel entre MIN y MAX, sin fisuras." },
    Cadena_Pinon_Delantero: { herr: "vista", normal: "Dientes completos y parejos." },
    Cadena_Pinon_Trasero: { herr: "vista", normal: "Dientes parejos, sin desgaste en punta." },
    Cadena_Transmision: { herr: "calibre", normal: "Holgura de 20 mm (correcto: 15–25 mm); eslabones y retenes sanos." },
    Embrague_Discos_Friccion: { herr: "calibre", requiere: "retirada", normal: "Espesor de 2,9 mm (mínimo 2,6 mm); superficie sana." },
    Embrague_Discos_Acero: { herr: "vista", requiere: "retirada", normal: "Planos, sin marcas azules de recalentamiento." }
  };
  const NOMBRE_HERR = { vista: "Inspección visual", multi: "Multímetro", presion: "Probador de presión", calibre: "Calibrador" };

  /* ---------- Casos ---------- */
  const CASOS = [
    {
      id: "no-arranca", titulo: "La moto no arranca", nivel: "Básico", icono: "🔑",
      cliente: "«Ayer funcionaba bien. Hoy le doy al botón de arranque y no prende.»",
      resumen: "Una falla del sistema de encendido: puede ser la batería, la chispa o la bobina.",
      prueba: "arranque",                                  // qué prueba muestra el síntoma
      verificacion: { cond: "arranca-estable", seg: 5, texto: "El motor arranca y se mantiene encendido 5 segundos." },
      sistemas: ["electrico", "motor"],
      relacionadas: ["Motor_Bujia", "Componente_Electrico_Bobina", "Bateria", "Componente_Electrico_ECU", "Componente_Electrico_Motor_Arranque", "Arnes_Electrico"],
      ayudas: [
        "Antes de desarmar nada, reproduce la falla: pulsa «Encender motor» y fíjate en lo que pasa (¿gira el motor de arranque?, ¿suena clic?).",
        "Para que un motor arranque necesita corriente (batería), chispa (bobina y bujía) y combustible. Revisa cada uno: el multímetro sirve para la batería y la bobina; la bujía hay que sacarla para verla.",
        "Si el motor de arranque gira con fuerza, la batería está bien: busca en la chispa. Mide antes de cambiar."
      ],
      fallas: [
        { id: "bujia", pieza: "Motor_Bujia", nombre: "Bujía carbonizada y gastada", fx: { noStart: 1 },
          sintoma: "El motor de arranque gira con fuerza, pero el motor no enciende.",
          lectura: "Electrodo negro de carbón y redondeado: separación de 1,6 mm (correcto: 0,8–0,9 mm). La chispa no salta.",
          explicacion: "Una bujía gastada abre demasiado la separación entre electrodos y el carbón desvía la corriente: no hay chispa y la mezcla no se enciende. La batería y la bobina estaban bien." },
        { id: "bobina", pieza: "Componente_Electrico_Bobina", nombre: "Bobina de encendido abierta", fx: { noStart: 1 },
          sintoma: "El motor de arranque gira con fuerza, pero el motor no enciende.",
          lectura: "Resistencia del primario: OL (circuito abierto). Debe marcar 3–5 Ω. La bobina no genera alta tensión.", pantalla: ["OL", "Ω"],
          explicacion: "Con el bobinado interno cortado la bobina no eleva el voltaje y la bujía no recibe chispa, aunque la bujía esté nueva. El síntoma es igual al de una bujía mala: por eso hay que medir." },
        { id: "bateria", pieza: "Bateria", nombre: "Batería descargada y sulfatada", fx: { noStart: 1 },
          sintoma: "Se oye «clic-clic» y el motor de arranque casi no gira; las luces del tablero bajan.",
          lectura: "10,8 V en reposo (correcto: 12,4–12,8 V). La batería no sostiene la carga.", pantalla: ["10.8", "V DC"],
          explicacion: "Sin voltaje suficiente el motor de arranque no hace girar el cigüeñal. El «clic» es el relé intentando arrancar con una batería sin fuerza." }
      ]
    },
    {
      id: "se-calienta", titulo: "Se calienta y huele a caliente", nivel: "Intermedio", icono: "🌡",
      cliente: "«Después de un rato prendida la temperatura se dispara y huele a caliente. Me da miedo que se funda.»",
      resumen: "Una falla del sistema de refrigeración: tapa, radiador o vaso de expansión.",
      prueba: "temperatura",
      verificacion: { cond: "temp-estable", seg: 8, texto: "El motor funciona 8 segundos con la temperatura por debajo de 100 °C." },
      sistemas: ["refrig", "motor"],
      relacionadas: ["Refrig_Tapa_Radiador", "Refrig_Radiador", "Refrig_Vaso_Expansion"],
      ayudas: [
        "Reproduce la falla: enciende el motor y mira el indicador 🌡. Observa también si sale vapor o si hay manchas en el piso.",
        "¡Seguridad! Nunca abras la tapa del radiador con el motor caliente: espera a que baje de 95 °C. Revisa tapa, radiador y vaso de expansión.",
        "Cada pista visible (vapor, charco, nada) apunta a una pieza distinta. Inspecciona antes de pedir repuestos."
      ],
      fallas: [
        { id: "tapa", pieza: "Refrig_Tapa_Radiador", nombre: "Tapa del radiador con el empaque dañado", fx: { overheat: 1 }, vapor: true,
          sintoma: "La temperatura sube sin control y sale vapor por la tapa del radiador.",
          lectura: "Empaque de goma agrietado: la tapa solo sostiene 0,3 bar en el probador (correcto: 1,1 bar).",
          explicacion: "Sin presión el refrigerante hierve a menos temperatura y se escapa como vapor por la tapa. El radiador y el vaso estaban bien." },
        { id: "radiador", pieza: "Refrig_Radiador", nombre: "Radiador obstruido", fx: { overheat: 1 },
          sintoma: "La temperatura sube sin control; no se ve vapor ni manchas de refrigerante.",
          lectura: "El panal está tapado de barro y hojas: el aire casi no pasa entre las aletas.",
          explicacion: "Si el aire no atraviesa el panal, el radiador no puede sacar el calor del refrigerante, aunque el circuito esté lleno y sin fugas." },
        { id: "vaso", pieza: "Refrig_Vaso_Expansion", nombre: "Vaso de expansión fisurado", fx: { overheat: 1 }, charco: true,
          sintoma: "La temperatura sube y hay una mancha verde de refrigerante en el piso.",
          lectura: "Fisura en la base del vaso; el nivel está por debajo de MIN.",
          explicacion: "Por la fisura se pierde refrigerante: el circuito queda con poco líquido y el motor se calienta. La mancha verde en el piso era la pista." }
      ]
    },
    {
      id: "no-avanza", titulo: "Prende pero no avanza", nivel: "Avanzado", icono: "⚙️",
      cliente: "«Prende normal, meto primera, acelero… y la moto no se mueve. Suena algo raro.»",
      resumen: "Una falla de la transmisión: embrague, piñón o corona.",
      prueba: "marcha",
      verificacion: { cond: "avanza", seg: 0, texto: "En primera, al acelerar, la moto avanza." },
      sistemas: ["transmision", "motor"],
      relacionadas: ["Cadena_Pinon_Delantero", "Cadena_Pinon_Trasero", "Cadena_Transmision", "Embrague_Discos_Friccion", "Embrague_Discos_Acero"],
      ayudas: [
        "Reproduce la falla: enciende el motor, pon primera (tecla ↑ o el botón de marcha) y acelera. ¿Sube de vueltas sin avanzar?",
        "La fuerza va del motor al embrague, luego al piñón, la cadena y la corona. Revisa cada eslabón de esa cadena de transmisión.",
        "Los discos de embrague están dentro del motor: para verlos hay que sacarlos. Inspecciona antes de cambiar."
      ],
      fallas: [
        { id: "pinon", pieza: "Cadena_Pinon_Delantero", nombre: "Piñón con dientes partidos", fx: { noDrive: 1 },
          sintoma: "El motor sube de vueltas en primera, se oye un traqueteo metálico y la rueda trasera no gira.",
          lectura: "Varios dientes del piñón están partidos: la cadena patina sobre él.",
          explicacion: "Sin dientes el piñón no arrastra la cadena: el motor gira, pero la fuerza no sale de la caja. El traqueteo es la cadena saltando." },
        { id: "corona", pieza: "Cadena_Pinon_Trasero", nombre: "Corona gastada", fx: { noDrive: 1 },
          sintoma: "El motor sube de vueltas en primera, la cadena salta con golpes y la rueda trasera no avanza.",
          lectura: "Dientes en «punta de tiburón»: la corona está gastada y la cadena se sale.",
          explicacion: "Con los dientes gastados la cadena no engrana en la corona y salta. En la práctica piñón, cadena y corona se cambian como kit." },
        { id: "embrague", pieza: "Embrague_Discos_Friccion", nombre: "Embrague patinando (discos gastados)", fx: { noDrive: 1 },
          sintoma: "El motor sube de vueltas pero la moto no avanza y huele a quemado; la cadena no se mueve.",
          lectura: "Discos de fricción de 2,1 mm (mínimo 2,6 mm), cristalizados y con olor a quemado.",
          explicacion: "Los discos gastados ya no aprietan contra los de acero: el embrague patina y la fuerza del motor no llega a la caja. Por eso la cadena ni siquiera se mueve." }
      ]
    }
  ];

  /* ---------- Clientes (solo ambientación; se eligen con la semilla de la sesión) ---------- */
  const CLIENTES = ["Andrés Molina", "Paola Restrepo", "Julián Cárdenas", "Luisa Fernanda Ortiz", "Camilo Rincón", "Diana Patiño", "Sebastián Arango", "Valentina Quintero"];
  function ambientacion(semilla) {
    let h = 2166136261; for (const c of String(semilla || "x")) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = (n) => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return Math.abs(h) % n; };
    const L = "ABCDEFGHJKLMNPRSTUVWXYZ";
    return {
      cliente: CLIENTES[r(CLIENTES.length)],
      placa: L[r(23)] + L[r(23)] + L[r(23)] + String(10 + r(90)) + L[r(23)],
      km: (8000 + r(40000)).toLocaleString("es-CO"),
      orden: 1000 + r(9000)
    };
  }

  const obtener = (id) => CASOS.find((c) => c.id === id) || null;
  const falla = (caso, id) => { const c = typeof caso === "string" ? obtener(caso) : caso; return c ? c.fallas.find((f) => f.id === id) || null : null; };
  const revision = (pieza) => REVISIONES[pieza] || { herr: "vista", normal: "No se ve nada anormal en esta pieza." };

  /* ---------- Rúbrica ----------
     acciones: [{ t, tipo, pieza, extra }]   tipos:
       prueba:arranque | prueba:temperatura | prueba:marcha   (se reprodujo/observó el síntoma)
       prueba:ok        verificación superada (la moto funciona)
       prueba:sigue     después de un repuesto la falla continúa
       inspeccion       pieza revisada (pieza)
       retirar | instalar (pieza)
       repuesto         se pidió un repuesto nuevo (pieza; extra = pieza cuya lectura se usó como evidencia)
       ayuda | seguridad (pieza) | entrega                                                        */
  const CRITERIOS = [
    ["prueba", "Prueba inicial", 10, "Reprodujo la falla antes de desarmar."],
    ["diagnostico", "Diagnóstico", 35, "Cambió la pieza correcta (a la primera vale más)."],
    ["evidencia", "Evidencia", 15, "Inspeccionó la pieza y justificó el cambio con su medición."],
    ["desmontaje", "Desmontaje eficiente", 15, "No desarmó piezas sin relación con el síntoma."],
    ["verificacion", "Verificación", 15, "Probó la moto después de repararla."],
    ["entrega", "Entrega", 10, "Entregó la moto completa y funcionando."]
  ];

  function calificar(casoId, fallaId, acciones) {
    const caso = obtener(casoId), f = falla(caso, fallaId);
    if (!caso || !f) throw new Error("caso o falla desconocidos");
    const A = Array.isArray(acciones) ? acciones : [];
    const idx = (pred, desde = 0) => { for (let i = desde; i < A.length; i++) if (pred(A[i])) return i; return -1; };
    const rel = new Set(caso.relacionadas);
    const pts = {}, det = {};

    // 1. Prueba inicial: se observó el síntoma antes del primer desmontaje
    const primerRetiro = idx((a) => a.tipo === "retirar");
    const primeraPrueba = idx((a) => /^prueba:/.test(a.tipo) && a.tipo !== "prueba:ok");
    pts.prueba = primeraPrueba >= 0 && (primerRetiro < 0 || primeraPrueba < primerRetiro) ? 10 : 0;
    det.prueba = pts.prueba ? "Probaste la moto y viste el síntoma antes de desarmar." : primeraPrueba >= 0 ? "Probaste la moto, pero después de empezar a desarmar." : "No reprodujiste la falla: siempre se prueba primero.";

    // 2. Diagnóstico: posición del repuesto correcto entre los repuestos pedidos
    const repuestos = []; A.forEach((a, i) => { if (a.tipo === "repuesto") repuestos.push({ pieza: a.pieza, evidencia: a.extra || "", i }); });
    const k = repuestos.findIndex((r) => r.pieza === f.pieza);
    pts.diagnostico = k < 0 ? 0 : [35, 20, 10][k] || 0;
    const malos = repuestos.filter((r, j) => r.pieza !== f.pieza && (k < 0 || j < k));
    det.diagnostico = k < 0 ? "No cambiaste la pieza dañada." : k === 0 ? "Acertaste a la primera." : "Acertaste después de cambiar " + k + " pieza" + (k > 1 ? "s" : "") + " buena" + (k > 1 ? "s" : "") + ".";

    // 3. Evidencia: inspeccionó la pieza dañada antes de pedir el repuesto y la citó
    if (k >= 0) {
      const r = repuestos[k], vista = A.slice(0, r.i).some((a) => a.tipo === "inspeccion" && a.pieza === f.pieza);
      pts.evidencia = vista && r.evidencia === f.pieza ? 15 : vista ? 8 : 0;
      det.evidencia = pts.evidencia === 15 ? "Justificaste el cambio con la medición de la pieza." : vista ? "La revisaste, pero justificaste el cambio con otra lectura." : "Cambiaste la pieza sin revisarla: fue una suposición.";
    } else { pts.evidencia = 0; det.evidencia = "Sin diagnóstico correcto no hay evidencia que valorar."; }

    // 4. Desmontaje: −5 por cada pieza retirada que no tiene relación con el síntoma
    const innecesarias = [...new Set(A.filter((a) => a.tipo === "retirar" && a.pieza && !rel.has(a.pieza)).map((a) => a.pieza))];
    pts.desmontaje = Math.max(0, 15 - 5 * innecesarias.length);
    det.desmontaje = innecesarias.length ? "Retiraste " + innecesarias.length + " pieza" + (innecesarias.length > 1 ? "s" : "") + " sin relación con la falla." : "Solo tocaste piezas relacionadas con el síntoma.";

    // Estado final según el registro (piezas fuera, reparación)
    const fuera = new Set();
    let instaladaNueva = -1;
    A.forEach((a, i) => {
      if (a.tipo === "retirar" && a.pieza) fuera.add(a.pieza);
      if (a.tipo === "instalar" && a.pieza) { fuera.delete(a.pieza); if (k >= 0 && a.pieza === f.pieza && i > repuestos[k].i && instaladaNueva < 0) instaladaNueva = i; }
    });
    const reparada = instaladaNueva >= 0;
    const entregada = idx((a) => a.tipo === "entrega") >= 0;

    // 5. Verificación: prueba superada después de instalar el repuesto correcto
    pts.verificacion = reparada && idx((a) => a.tipo === "prueba:ok", instaladaNueva) >= 0 ? 15 : 0;
    det.verificacion = pts.verificacion ? "Comprobaste que la moto quedó funcionando." : reparada ? "No probaste la moto después de repararla." : "La moto no quedó reparada.";

    // 6. Entrega
    pts.entrega = reparada && entregada && fuera.size === 0 ? 10 : 0;
    det.entrega = pts.entrega ? "Entregaste la moto completa y reparada." : !reparada ? "El cliente se llevó la moto con la falla." : "Quedaron piezas sin montar.";

    const ayudas = A.filter((a) => a.tipo === "ayuda").length, seguridad = A.filter((a) => a.tipo === "seguridad").length;
    const penal = ayudas * 5 + seguridad * 5;
    let total = CRITERIOS.reduce((s, c) => s + pts[c[0]], 0) - penal;
    const devuelta = !reparada;
    total = Math.max(0, Math.min(100, total));
    if (devuelta) total = Math.min(total, 40);                       // sin reparar, la nota no pasa de 2,0
    const nota = Math.round(total / 2) / 10;                          // 0,0 a 5,0
    const costo = repuestos.reduce((s, r) => s + (PRECIOS[r.pieza] || 50000), 0);
    const ultimo = A.length ? Number(A[A.length - 1].t) || 0 : 0;
    return {
      caso: caso.id, falla: f.id, puntos: total, nota, aprobado: nota >= 3,
      criterios: CRITERIOS.map(([id, nombre, max, desc]) => ({ id, nombre, max, puntos: pts[id], desc, detalle: det[id] })),
      penalizaciones: { ayudas, seguridad, puntos: penal },
      repuestos: repuestos.map((r) => ({ pieza: r.pieza, correcto: r.pieza === f.pieza, precio: PRECIOS[r.pieza] || 50000 })),
      repuestosMalos: malos.length, innecesarias, costo, reparada, devuelta, inspecciones: A.filter((a) => a.tipo === "inspeccion").length,
      duracionSeg: ultimo
    };
  }

  return {
    CASOS, PRECIOS, REVISIONES, NOMBRE_HERR, CRITERIOS,
    lista: () => CASOS.slice(),
    obtener, falla, revision, ambientacion, calificar,
    elegirFalla: (caso, aleatorio) => { const c = typeof caso === "string" ? obtener(caso) : caso; return c.fallas[Math.floor((aleatorio || Math.random)() * c.fallas.length) % c.fallas.length]; }
  };
});
