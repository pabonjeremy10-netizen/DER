/* =====================================================================
   diagnostico-runtime.js — Caso de cliente: evaluación práctica SIN pasos.
   Se activa con  simulador.html?modo=diagnostico&caso=<id>[&f=<falla>&s=<semilla>]

   A diferencia de los desafíos (que guían paso a paso), aquí el estudiante
   recibe solo el síntoma que cuenta el cliente y trabaja como en un taller:
     1. prueba la moto y reproduce la falla,
     2. inspecciona y mide piezas (las lecturas quedan en su bitácora),
     3. retira, pide el repuesto que cree correcto y lo instala,
     4. verifica que la moto quedó bien,
     5. la entrega al cliente.
   Nadie le dice si acertó hasta que prueba la moto: igual que en la vida real.
   La nota la calcula CASOS.calificar() (la misma función que usa el servidor).
   ===================================================================== */
(function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  if (params.get("modo") !== "diagnostico") return;
  const C = window.CASOS, caso = C && C.obtener(params.get("caso"));
  if (!caso) { console.warn("Caso no encontrado:", params.get("caso")); return; }
  let fid = null; try { fid = params.get("f") ? atob(params.get("f")) : null; } catch (e) { fid = null; }
  const falla = C.falla(caso, fid) || C.elegirFalla(caso);
  const amb = C.ambientacion(params.get("s") || String(Date.now()));
  const hasParent = window.parent && window.parent !== window;
  const registra = hasParent && !!params.get("f");      // con falla del servidor = evaluación que se registra

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const fmt = (sec) => Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  let S = null;

  const st = {
    estado: "espera", acciones: [], t0: 0, last: 0, timer: null, sel: null, prevOut: new Set(),
    bitacora: [],            // { tipo: "insp"|"prueba"|"rep"|"ok", pieza, texto, dano, herr }
    inspeccion: {},          // pieza -> entrada de la bitácora
    nuevas: new Set(),       // piezas con repuesto nuevo
    pruebas: new Set(),      // pruebas registradas desde el último cambio de piezas
    seguridad: new Set(), ayudas: 0, costo: 0, ocupado: false,
    verifMs: 0, okRegistrado: false, marchaMs: 0, repInstalado: false, msg: null, modal: null, abierto: true
  };

  /* ---------- Registro de acciones ---------- */
  const seg = () => Math.round((Date.now() - st.t0) / 1000);
  function log(tipo, pieza, extra) { st.acciones.push({ t: seg(), tipo, pieza: pieza || null, extra: extra || null }); }
  const sonido = (n) => { if (S && S.sfx) S.sfx(n); };
  function setMsg(tipo, texto, extra) { st.msg = { tipo, texto, extra }; render(); }
  const nombre = (n) => (S ? S.pretty(n) : n);
  const sysNombre = (id) => (S && S.sysById && S.sysById[id] && S.sysById[id].name) || id;

  /* ---------- La falla oculta ---------- */
  function aplicarFalla() {
    S.setFalla({ pieza: falla.pieza, fx: falla.fx, sintoma: falla.sintoma, vapor: !!falla.vapor, reparada: st.nuevas.has(falla.pieza) });
    if (falla.charco) S.charco(falla.pieza, !st.nuevas.has(falla.pieza));
  }
  const danada = (n) => n === falla.pieza && !st.nuevas.has(n);

  /* ---------- Pruebas: se registran cuando el estudiante OBSERVA el síntoma ---------- */
  function prueba(tipo, texto) {
    if (st.pruebas.has(tipo)) return;
    st.pruebas.add(tipo);
    log("prueba:" + tipo);
    if (st.repInstalado && S.ws.out.size === 0) {
      log("prueba:sigue");
      st.bitacora.push({ tipo: "prueba", texto: "Después del repuesto: " + texto, dano: true });
      sonido("error");
      return setMsg("bad", "La falla sigue: " + texto, "El repuesto que instalaste no la solucionó. Vuelve a revisar.");
    }
    st.bitacora.push({ tipo: "prueba", texto, dano: true });
    setMsg("warn", "Síntoma observado: " + texto, "Quedó anotado en tu bitácora.");
  }
  function onEngineClick() {
    if (st.estado !== "juego" || !S) return;
    const s = S.sim;
    if (!s.on && !s.starting && S.ws.fx.noStart) {
      const faltan = S.ws.out.size > 0;
      setTimeout(() => prueba("arranque", faltan ? "No arranca (hay piezas fuera de la moto)." : S.ws.fx.why || "El motor no arranca."), 0);
    }
  }

  /* ---------- Verificación continua ---------- */
  function tick() {
    if (st.estado !== "juego") return;
    const s = S.sim, f = S.ws.fx, now = performance.now(), dt = st.last ? now - st.last : 0; st.last = now;
    const completa = S.ws.out.size === 0;
    if (s.on && f.overheat && (s.temp || 85) >= 103) prueba("temperatura", falla.fx.overheat && completa ? falla.sintoma : "La temperatura sube sin control.");
    if (s.on && s.gear >= 1 && s.rpm >= 2500 && s.v < 0.3 && f.noDrive) { st.marchaMs += dt; if (st.marchaMs > 1200) prueba("marcha", completa ? falla.sintoma : "El motor gira pero la moto no avanza."); } else st.marchaMs = 0;
    const v = caso.verificacion;
    let ok = false;
    if (completa && s.on) {
      if (v.cond === "arranca-estable") ok = !f.noStart;
      else if (v.cond === "temp-estable") ok = !f.overheat && (s.temp || 85) < 100;
      else if (v.cond === "avanza") ok = !f.noDrive && s.gear >= 1 && s.v > 1.5;
    }
    st.verifMs = ok ? st.verifMs + dt : 0;
    if (!st.okRegistrado && ok && st.verifMs >= v.seg * 1000) {
      st.okRegistrado = true; log("prueba:ok");
      st.bitacora.push({ tipo: "ok", texto: "Prueba final: " + v.texto });
      sonido("paso"); setMsg("ok", "✓ La moto funciona: " + v.texto, "Ya puedes entregarla al cliente.");
    }
    const tm = $("#dg-time"); if (tm) tm.textContent = fmt(seg());
    medidores();
  }
  function medidores() {
    const box = $("#dg-live"); if (!box) return;
    const s = S.sim, t = s.temp || 85, v = s.volt || 12.6;
    const pt = Math.max(0, Math.min(100, (t - 80) / 40 * 100)), pv = Math.max(0, Math.min(100, (v - 9) / 5.5 * 100));
    const ct = t >= 105 ? "mal" : t >= 96 ? "aviso" : "bien", cv = v >= 13.2 ? "bien" : v >= 12 ? "aviso" : "mal";
    const vf = caso.verificacion, falta = vf.seg ? Math.max(0, Math.ceil((vf.seg * 1000 - st.verifMs) / 1000)) : 0;
    box.innerHTML =
      '<div class="dz-m"><span>🌡 Temperatura</span><div class="dz-mbar ' + ct + '"><i style="width:' + pt + '%"></i><em style="left:62.5%"></em></div><b class="' + ct + '">' + Math.round(t) + " °C</b></div>" +
      '<div class="dz-m"><span>🔋 Batería</span><div class="dz-mbar ' + cv + '"><i style="width:' + pv + '%"></i></div><b class="' + cv + '">' + v.toFixed(1) + " V</b></div>" +
      '<div class="dz-mfoot">Motor: <b>' + (s.starting ? "arrancando…" : s.on ? "encendido" : "apagado") + "</b> · marcha <b>" + (s.gear ? s.gear : "N") + "</b> · <b>" + Math.round((s.v || 0) * 3.6) + " km/h</b>" +
      (st.verifMs > 0 && !st.okRegistrado && falta > 0 ? ' · <span class="ok">probando… ' + falta + " s</span>" : "") + "</div>";
  }

  /* ---------- Selección y cambios de piezas ---------- */
  function onSelect(n) { st.sel = n; render(); }
  function onWsChange() {
    if (st.estado !== "juego") return;
    const ahora = new Set(S.ws.out.keys());
    const retiradas = [...ahora].filter((n) => !st.prevOut.has(n)), instaladas = [...st.prevOut].filter((n) => !ahora.has(n));
    st.prevOut = ahora;
    retiradas.forEach((n) => {
      log("retirar", n);
      if (n === "Refrig_Tapa_Radiador" && (S.sim.temp || 85) > 95 && !st.seguridad.has(n)) {
        st.seguridad.add(n); log("seguridad", n); sonido("error");
        setMsg("bad", "⚠ ¡Peligro! Abriste la tapa del radiador con el motor caliente (" + Math.round(S.sim.temp) + " °C).", "El refrigerante a presión puede quemarte. Espera a que baje de 95 °C. (−5 puntos)");
      }
    });
    instaladas.forEach((n) => {
      log("instalar", n);
      if (st.nuevas.has(n)) st.repInstalado = true;
    });
    if (instaladas.length) { st.pruebas.clear(); st.verifMs = 0; st.okRegistrado = false; }
    render();
  }

  /* ---------- Inspeccionar ---------- */
  function inspeccionar() {
    const n = st.sel;
    if (!n) return setMsg("warn", "Primero selecciona una pieza en la moto, en la bandeja o en la lista «Piezas».");
    if (st.ocupado) return;
    const rv = C.revision(n), herr = C.NOMBRE_HERR[rv.herr] || "Inspección";
    if (rv.requiere === "retirada" && !S.ws.out.has(n)) return setMsg("warn", "Para revisar «" + nombre(n) + "» hay que retirarla primero.", "Selecciónala y pulsa «Retirar».");
    if (rv.requiere === "motor" && !S.sim.on) return setMsg("warn", "Esta medición se hace con el motor encendido: enciéndelo y vuelve a medir.");
    if (rv.requiere === "frio" && (S.sim.temp || 85) > 95) {
      if (!st.seguridad.has(n)) { st.seguridad.add(n); log("seguridad", n); }
      sonido("error");
      return setMsg("bad", "⚠ No abras la tapa del radiador con el motor caliente (" + Math.round(S.sim.temp) + " °C).", "Apaga el motor y espera a que baje de 95 °C. (−5 puntos la primera vez)");
    }
    const mal = danada(n);
    const texto = mal ? falla.lectura : rv.normal;
    const pantalla = mal ? (falla.pantalla || rv.pantalla) : rv.pantalla;
    st.ocupado = true; render();
    setMsg("hint", "🔎 " + herr + ": revisando «" + nombre(n) + "»…");
    const dur = S.ws.items[n] ? (rv.herr === "multi" ? S.medir(n, pantalla) : S.mirar(n)) : 1;
    setTimeout(() => {
      st.ocupado = false;
      const nueva = !st.inspeccion[n];
      const e = { tipo: "insp", pieza: n, texto, dano: mal, herr, nuevo: st.nuevas.has(n) };
      st.inspeccion[n] = e;
      if (nueva) st.bitacora.push(e); else st.bitacora[st.bitacora.findIndex((x) => x.tipo === "insp" && x.pieza === n)] = e;
      log("inspeccion", n);
      if (mal) { S.marcarDanada(n, true); sonido("error"); setMsg("bad", "✖ " + nombre(n) + ": " + texto, "Anotado en la bitácora como anomalía."); }
      else { sonido("paso"); setMsg("ok", "✔ " + nombre(n) + ": " + texto, "Anotado en la bitácora."); }
    }, Math.max(600, (dur || 1) * 1000 * 0.75));
  }

  /* ---------- Acciones de taller ---------- */
  function retirar() {
    const n = st.sel;
    if (!n) return setMsg("warn", "Primero selecciona una pieza.");
    if (S.ws.out.has(n)) return setMsg("warn", "«" + nombre(n) + "» ya está en la bandeja.");
    if (S.levelOf(n) !== 1) return setMsg("warn", "«" + nombre(n) + "» no se desmonta en el simulador.");
    S.wsRemove(n);
  }
  function instalar() {
    const n = st.sel;
    if (!n || !S.ws.out.has(n)) {
      const fuera = [...S.ws.out.keys()];
      if (fuera.length === 1) { st.sel = fuera[0]; return instalar(); }
      return setMsg("warn", "Selecciona en la bandeja la pieza que quieres instalar.");
    }
    if (danada(n) && st.inspeccion[n] && st.inspeccion[n].dano) setMsg("warn", "Vas a reinstalar «" + nombre(n) + "», que revisaste y está dañada.", "Si no la cambias, la falla seguirá.");
    S.wsInstall([n]);
  }
  function pedirRepuesto() {
    const n = st.sel;
    if (!n) return setMsg("warn", "Selecciona en la bandeja la pieza que quieres cambiar.");
    if (!S.ws.out.has(n)) return setMsg("warn", "Para cambiar «" + nombre(n) + "» primero hay que retirarla.");
    if (st.nuevas.has(n)) return setMsg("warn", "«" + nombre(n) + "» ya es un repuesto nuevo.");
    st.modal = { tipo: "repuesto", pieza: n, evidencia: st.inspeccion[n] ? n : "" };
    render();
  }
  function confirmarRepuesto() {
    const m = st.modal; if (!m) return;
    const sel = document.querySelector('input[name="dg-ev"]:checked');
    const ev = sel ? sel.value : "";
    const n = m.pieza, precio = C.PRECIOS[n] || 50000;
    st.modal = null;
    st.nuevas.add(n); st.costo += precio;
    log("repuesto", n, ev);
    if (st.inspeccion[n]) { st.inspeccion[n] = null; }
    st.bitacora.push({ tipo: "rep", pieza: n, texto: "Repuesto nuevo: " + nombre(n) + " (" + pesos(precio) + ")" + (ev ? " · evidencia: " + nombre(ev) : " · sin medición") });
    if (n === falla.pieza) aplicarFalla();     // la pieza dañada sale del sistema
    S.brilloNuevo(n); sonido("logro");
    setMsg("ok", "🛒 Llegó el repuesto nuevo de «" + nombre(n) + "» (" + pesos(precio) + ").", "Instálalo y prueba la moto para comprobar si era la falla.");
  }
  function ayuda() {
    if (st.ayudas >= caso.ayudas.length) return setMsg("warn", "El jefe de taller ya te dio todos sus consejos para este caso.");
    const txt = caso.ayudas[st.ayudas++]; log("ayuda");
    setMsg("hint", "👨‍🔧 Jefe de taller: " + txt, "−5 puntos");
  }
  function entregar() {
    const fuera = [...S.ws.out.keys()];
    if (fuera.length) return setMsg("warn", "No puedes entregar la moto con piezas en la bandeja: " + fuera.map(nombre).join(", ") + ".");
    st.modal = { tipo: "entrega" }; render();
  }
  function confirmarEntrega() {
    st.modal = null; log("entrega");
    st.estado = "fin"; clearInterval(st.timer);
    const r = C.calificar(caso.id, falla.id, st.acciones);
    r.duracionSeg = seg();
    if (hasParent) window.parent.postMessage({ tipo: "diagnostico-resultado", caso: caso.id, acciones: st.acciones, nota: r.nota }, "*");
    final(r);
  }
  function salir() { if (hasParent) window.parent.postMessage({ tipo: "desafio-salir", caso: caso.id }, "*"); }

  /* ---------- Inicio ---------- */
  function iniciar() {
    S.wsEnter();
    const btn = $("#btn-taller"); if (btn) { btn.textContent = "Taller activo"; btn.classList.add("on"); btn.disabled = true; }
    S.ws.out.forEach((_, n) => S.wsInstall([n], false));
    S.ws.hist.length = 0; S.ws.tip = "";
    aplicarFalla();
    S.wsRefresh();
    st.prevOut = new Set(S.ws.out.keys());
    st.t0 = Date.now(); st.estado = "juego";
    $("#app").classList.add("dz-on", "dg-on");
    $("#dz-intro").hidden = true; $("#dz-panel").hidden = false;
    st.msg = { tipo: "hint", texto: "Empieza como un mecánico: prueba la moto y reproduce lo que dice el cliente.", extra: "Nadie te dirá si aciertas: lo sabrás cuando pruebes la moto." };
    if (window.innerWidth <= 760) $("#dz-panel").classList.add("fold");
    render();
    st.timer = setInterval(tick, 200);
    const fijarAlto = () => { const pn = $("#dz-panel"); $("#app").style.setProperty("--dz-h", pn && !pn.hidden ? pn.offsetHeight + "px" : "0px"); };
    if (window.ResizeObserver) new ResizeObserver(fijarAlto).observe($("#dz-panel"));
    fijarAlto();
  }

  /* ---------- Fases (solo indican qué has hecho, no si acertaste) ---------- */
  function fases() {
    const a = st.acciones;
    return [
      ["Probar", a.some((x) => /^prueba:/.test(x.tipo) && x.tipo !== "prueba:ok")],
      ["Diagnosticar", a.some((x) => x.tipo === "inspeccion")],
      ["Reparar", st.repInstalado],
      ["Verificar", st.okRegistrado],
      ["Entregar", st.estado === "fin"]
    ];
  }

  /* ---------- Interfaz ---------- */
  function ticket(full) {
    return '<div class="dg-ticket">' +
      '<div class="dg-trow"><span>Orden de servicio</span><b>N.º ' + amb.orden + "</b></div>" +
      '<div class="dg-trow"><span>Cliente</span><b>' + esc(amb.cliente) + "</b></div>" +
      '<div class="dg-trow"><span>Moto</span><b>Bajaj Pulsar NS200 · ' + esc(amb.placa) + " · " + esc(amb.km) + " km</b></div>" +
      '<p class="dg-quote">' + esc(caso.cliente) + "</p>" +
      (full ? "" : "") + "</div>";
  }
  function build() {
    const root = document.createElement("div");
    root.id = "dz-root";
    root.innerHTML = '<div id="dz-intro" class="dz-overlay" hidden></div><section id="dz-panel" class="dg-panel" hidden aria-label="Caso de cliente"></section><div id="dg-modal" class="dz-overlay" hidden></div><div id="dz-fin" class="dz-overlay" hidden></div>';
    document.body.appendChild(root);
    $("#dz-intro").innerHTML = '<div class="dz-card dg-card"><span class="dz-chip dg-chip">🧰 Caso de cliente · evaluación práctica</span>' +
      "<h2>" + esc(caso.icono + " " + caso.titulo) + '</h2><p class="dz-note">Nivel ' + esc(caso.nivel) + (registra ? " · <b>esta nota queda registrada</b>" : hasParent ? " · modo de prueba (no se registra)" : "") + "</p>" +
      ticket(true) +
      "<h3>Tu trabajo</h3><ul><li>Prueba la moto y reproduce la falla.</li><li>Inspecciona y mide las piezas sospechosas: cada lectura queda en tu <b>bitácora</b>.</li><li>Retira la pieza, pide el <b>repuesto nuevo</b> y justifícalo con tu evidencia.</li><li>Instálalo, <b>verifica</b> que la moto funciona y entrégala.</li></ul>" +
      '<p class="dz-note">No hay pasos guiados ni nadie te dirá si aciertas: lo sabrás al probar la moto, como en un taller de verdad. Cada repuesto cuesta dinero al cliente.</p>' +
      "<h3>Cómo se califica (nota de 0,0 a 5,0 · apruebas con 3,0)</h3>" +
      '<table class="dg-rub">' + C.CRITERIOS.map((c) => "<tr><td>" + esc(c[1]) + '</td><td class="dz-note">' + esc(c[3]) + "</td><td><b>" + c[2] + "</b></td></tr>").join("") +
      '<tr><td>Penalizaciones</td><td class="dz-note">Consultar al jefe de taller o abrir el radiador caliente</td><td><b>−5</b></td></tr></table>' +
      '<div class="dz-row"><button id="dz-start" class="dz-btn primary" disabled>Cargando simulador…</button>' + (hasParent ? '<button class="dz-btn" data-dg="salir">Volver</button>' : "") + "</div></div>";
    $("#dz-intro").hidden = false;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dg]"); if (!b) return;
      const accion = {
        inspeccionar, retirar, instalar, repuesto: pedirRepuesto, ayuda, entregar, salir, volver: salir,
        deshacer: () => S.wsUndo(), repetir: () => { const u = new URL(location.href); u.searchParams.delete("f"); u.searchParams.set("s", String(Date.now())); location.href = u.toString(); },
        sistema: () => { S.selectSystem(b.dataset.v || null); if (!b.dataset.v) S.vista(); },
        elegir: () => { const n = b.dataset.v; if (S.selectMesh) S.selectMesh(n); st.sel = n; render(); },
        plegar: () => { $("#dz-panel").classList.toggle("fold"); },
        bitacora: () => { st.abierto = !st.abierto; render(); },
        "ok-repuesto": confirmarRepuesto, "ok-entrega": confirmarEntrega, cancelar: () => { st.modal = null; render(); }
      }[b.dataset.dg];
      if (accion) accion();
    });
    $("#dz-start").addEventListener("click", iniciar);
  }

  function render() {
    renderModal();
    const panel = $("#dz-panel"); if (!panel || st.estado !== "juego") return;
    const sel = st.sel, enBandeja = sel && S.ws.out.has(sel), nueva = sel && st.nuevas.has(sel), insp = sel && st.inspeccion[sel];
    const estadoSel = !sel ? "" : enBandeja ? (nueva ? "en la bandeja · repuesto nuevo" : "en la bandeja") : "instalada" + (nueva ? " · repuesto nuevo" : "");
    const btn = (dg, txt, cls, dis) => '<button class="dz-btn' + (cls ? " " + cls : "") + '" data-dg="' + dg + '"' + (dis ? " disabled" : "") + ">" + txt + "</button>";
    const fs = fases();
    const msg = st.msg ? '<div class="dz-msg ' + st.msg.tipo + '" role="status">' + esc(st.msg.texto) + (st.msg.extra ? '<b class="dz-extra">' + esc(st.msg.extra) + "</b>" : "") + "</div>" : "";
    const bita = st.bitacora.length
      ? '<ol class="dg-bita">' + st.bitacora.map((e) => '<li class="' + (e.tipo === "ok" ? "ok" : e.tipo === "rep" ? "rep" : e.dano ? "mal" : "bien") + '"><i>' + (e.tipo === "ok" ? "✓" : e.tipo === "rep" ? "🛒" : e.tipo === "prueba" ? "⚑" : e.dano ? "✖" : "✔") + "</i><span>" +
          (e.pieza && e.tipo === "insp" ? "<b>" + esc(nombre(e.pieza)) + "</b> <small>(" + esc(e.herr) + ")</small>: " : "") + esc(e.texto) + "</span></li>").join("") + "</ol>"
      : '<p class="dz-note">Aún no hay anotaciones. Prueba la moto e inspecciona piezas.</p>';
    const fuera = [...S.ws.out.keys()];
    panel.innerHTML =
      '<div class="dz-mision"><i>🧰</i>Caso de cliente · evaluación</div>' +
      '<div class="dz-head"><div class="dz-tt"><span class="dz-chip dg-chip">Orden N.º ' + amb.orden + '</span><strong>' + esc(caso.titulo) + '</strong></div>' +
        '<div class="dz-score" title="Tiempo y costo"><b id="dg-time">' + fmt(seg()) + "</b><small>" + (st.costo ? pesos(st.costo) + " en repuestos" : "sin repuestos") + "</small></div>" +
        '<button class="dz-fold" data-dg="plegar" aria-label="Plegar o desplegar">▾</button></div>' +
      '<div class="dg-fases">' + fs.map((f, i) => '<span class="' + (f[1] ? "hecha" : "") + '"><i>' + (f[1] ? "✓" : i + 1) + "</i>" + f[0] + "</span>").join("") + "</div>" +
      '<div class="dz-body">' +
        '<p class="dg-quote small" title="' + esc(caso.cliente) + '">' + esc(caso.cliente) + "</p>" +
        '<div class="dg-sel"><div><span>Pieza seleccionada</span><b>' + (sel ? esc(nombre(sel)) : "ninguna") + "</b>" + (sel ? "<small>" + esc(estadoSel) + (insp ? " · revisada" : "") + "</small>" : "<small>Tócala en la moto o búscala en «Piezas»</small>") + "</div></div>" +
        '<div class="dg-acts">' +
          btn("inspeccionar", "🔎 Inspeccionar", "primary", !sel || st.ocupado) +
          (enBandeja ? btn("repuesto", nueva ? "🛒 Repuesto ✓" : "🛒 Repuesto nuevo", nueva ? "" : "go", nueva) + btn("instalar", "Instalar") : btn("retirar", "Retirar", "", !sel)) +
          btn("deshacer", "Deshacer") +
        "</div>" + msg +
        '<div id="dg-live" class="dz-live"></div>' +
        (fuera.length ? '<div class="dg-bandeja"><span>Bandeja:</span>' + fuera.map((n) => '<button class="dz-btn mini' + (n === sel ? " on" : "") + '" data-dg="elegir" data-v="' + esc(n) + '">' + (st.nuevas.has(n) ? "🆕 " : "") + esc(nombre(n)) + "</button>").join("") + "</div>" : "") +
        '<div class="dg-sis"><span>Ver sistema:</span>' + caso.sistemas.concat(["electrico", "refrig", "transmision", "motor"]).filter((x, i, a) => a.indexOf(x) === i).map((id) => '<button class="dz-btn mini" data-dg="sistema" data-v="' + id + '">' + esc(sysNombre(id)) + "</button>").join("") + '<button class="dz-btn mini" data-dg="sistema" data-v="">Toda la moto</button></div>' +
        '<button class="dz-link" data-dg="bitacora">📒 Bitácora (' + st.bitacora.length + ") " + (st.abierto ? "▴" : "▾") + "</button>" + (st.abierto ? bita : "") +
        '<div class="dz-row dg-pie">' + btn("ayuda", "👨‍🔧 Jefe de taller (−5)") + btn("entregar", "✅ Entregar moto", "primary") + "</div>" +
        '<div class="dz-foot"><span>Consultas: <b>' + st.ayudas + '</b></span><button class="dz-link" data-dg="salir">Salir del caso</button></div>' +
      "</div>";
    medidores();
  }

  function renderModal() {
    const box = $("#dg-modal"); if (!box) return;
    const m = st.modal;
    if (!m) { box.hidden = true; box.innerHTML = ""; return; }
    if (m.tipo === "repuesto") {
      const ev = st.bitacora.filter((e) => e.tipo === "insp" && e.pieza && st.inspeccion[e.pieza] === e);
      box.innerHTML = '<div class="dz-card dg-card"><h2>🛒 Pedir repuesto nuevo</h2>' +
        "<p><b>" + esc(nombre(m.pieza)) + "</b> · " + pesos(C.PRECIOS[m.pieza] || 50000) + " (lo paga el cliente)</p>" +
        "<h3>¿En qué te basas para cambiarla?</h3>" +
        '<div class="dg-evs">' + ev.map((e) => '<label class="' + (e.dano ? "mal" : "bien") + '"><input type="radio" name="dg-ev" value="' + esc(e.pieza) + '"' + (e.pieza === m.evidencia ? " checked" : "") + "><span><b>" + esc(nombre(e.pieza)) + ":</b> " + esc(e.texto) + "</span></label>").join("") +
        '<label><input type="radio" name="dg-ev" value=""' + (m.evidencia ? "" : " checked") + "><span>No la medí: es una suposición.</span></label></div>" +
        '<p class="dz-note">Un buen mecánico cambia una pieza porque la midió o la vio dañada. La evidencia cuenta en tu nota.</p>' +
        '<div class="dz-row">' + '<button class="dz-btn primary" data-dg="ok-repuesto">Pedir repuesto</button><button class="dz-btn" data-dg="cancelar">Cancelar</button></div></div>';
    } else if (m.tipo === "entrega") {
      box.innerHTML = '<div class="dz-card dg-card"><h2>✅ ¿Entregar la moto al cliente?</h2>' +
        (st.okRegistrado ? '<p class="ok">La última prueba fue correcta: la moto funciona.</p>' : '<p class="warn">Todavía no has hecho una prueba final con la moto completa. Si la entregas sin probar, puede volver con la misma falla.</p>') +
        "<p>Repuestos usados: <b>" + (st.nuevas.size ? [...st.nuevas].map(nombre).map(esc).join(", ") : "ninguno") + "</b> · costo " + pesos(st.costo) + "</p>" +
        '<div class="dz-row"><button class="dz-btn primary" data-dg="ok-entrega">Entregar y calificar</button><button class="dz-btn" data-dg="cancelar">Seguir trabajando</button></div></div>';
    }
    box.hidden = false;
  }

  function final(r) {
    $("#dz-panel").hidden = true; renderModal();
    if (S.selectSystem) S.selectSystem(null);
    const notaTxt = r.nota.toFixed(1).replace(".", ",");
    const fin = $("#dz-fin");
    fin.innerHTML = '<div class="dz-card dg-card dg-final ' + (r.aprobado ? "ok" : "mal") + '">' +
      '<span class="dz-chip dg-chip">Orden N.º ' + amb.orden + " · " + esc(caso.titulo) + "</span>" +
      '<div class="dg-nota"><b id="dg-nota">0,0</b><span>/ 5,0</span><em class="' + (r.aprobado ? "ok" : "mal") + '">' + (r.aprobado ? "Aprobado" : "No aprobado") + "</em></div>" +
      '<p class="dz-note">' + (r.devuelta ? "⚠ El cliente volvió: la moto seguía fallando. Sin reparar, la nota máxima es 2,0." : r.aprobado ? "Diagnosticaste y reparaste como un mecánico profesional." : "La moto quedó, pero revisa la rúbrica para mejorar tu método.") + "</p>" +
      '<div class="dg-reveal"><h3>La falla era</h3><p><b>' + esc(falla.nombre) + "</b> — " + esc(nombre(falla.pieza)) + "</p><p>" + esc(falla.explicacion) + "</p></div>" +
      '<h3>Rúbrica</h3><table class="dg-rub res">' + r.criterios.map((c) => '<tr><td><b>' + esc(c.nombre) + '</b><small>' + esc(c.detalle) + '</small></td><td><div class="dg-bar"><i style="width:' + Math.round(c.puntos / c.max * 100) + '%"></i></div></td><td class="num">' + c.puntos + "/" + c.max + "</td></tr>").join("") +
      (r.penalizaciones.puntos ? '<tr><td><b>Penalizaciones</b><small>' + r.penalizaciones.ayudas + " consulta(s) al jefe · " + r.penalizaciones.seguridad + ' falta(s) de seguridad</small></td><td></td><td class="num mal">−' + r.penalizaciones.puntos + "</td></tr>" : "") +
      '<tr class="tot"><td><b>Total</b></td><td></td><td class="num"><b>' + r.puntos + "/100</b></td></tr></table>" +
      '<div class="dz-stats"><span><b>' + fmt(r.duracionSeg) + "</b>tiempo</span><span><b>" + r.inspecciones + "</b>inspecciones</span><span><b>" + r.repuestos.length + "</b>repuestos</span><span><b>" + pesos(r.costo) + "</b>costo</span></div>" +
      (r.repuestos.length ? '<p class="dz-note">Repuestos: ' + r.repuestos.map((x) => (x.correcto ? "✔ " : "✖ ") + esc(nombre(x.pieza)) + " (" + pesos(x.precio) + ")").join(" · ") + (r.repuestosMalos ? " — cambiar piezas buenas le cuesta dinero al cliente." : "") + "</p>" : "") +
      (r.innecesarias.length ? '<p class="dz-note">Desarmaste sin necesidad: ' + r.innecesarias.map(nombre).map(esc).join(", ") + ".</p>" : "") +
      '<details class="dz-learn"><summary>Tu bitácora</summary><ol class="dg-bita">' + st.bitacora.map((e) => "<li><span>" + (e.pieza && e.tipo === "insp" ? "<b>" + esc(nombre(e.pieza)) + ":</b> " : "") + esc(e.texto) + "</span></li>").join("") + "</ol></details>" +
      '<p id="dg-reg" class="dz-note">' + (registra ? "Registrando la nota en la plataforma…" : hasParent ? "Modo de prueba: la nota no se registra." : "") + "</p>" +
      '<div class="dz-row">' + (hasParent ? '<button class="dz-btn primary" data-dg="volver">Volver al curso</button>' : "") + (registra ? "" : '<button class="dz-btn" data-dg="repetir">Atender otro cliente</button>') + "</div></div>";
    fin.hidden = false;
    sonido(r.aprobado ? "logro" : "error");
    const el = $("#dg-nota"); let t0 = null;
    requestAnimationFrame(function paso(t) { if (t0 === null) t0 = t; const k = Math.max(0, Math.min(1, (t - t0) / 1300)); el.textContent = (r.nota * (1 - Math.pow(1 - k, 3))).toFixed(1).replace(".", ","); if (k < 1) requestAnimationFrame(paso); else el.textContent = notaTxt; });
  }

  /* La plataforma confirma que el servidor registró la nota */
  window.addEventListener("message", (e) => {
    const d = e.data || {};
    if (e.source !== window.parent || d.tipo !== "diagnostico-registrado") return;
    const p = $("#dg-reg"); if (!p) return;
    p.textContent = d.ok ? "✓ Nota registrada en la plataforma: " + String(d.nota).replace(".", ",") + " / 5,0." : "No se pudo registrar la nota: " + (d.error || "error del servidor") + ".";
    p.className = "dz-note " + (d.ok ? "ok" : "mal");
  });

  /* ---------- Arranque ---------- */
  build();
  const engineBtn = $("#btn-engine");
  if (engineBtn) engineBtn.addEventListener("click", onEngineClick);
  window.addEventListener("sim-select", (e) => onSelect(e.detail));
  window.addEventListener("ws-change", () => { if (S) onWsChange(); });
  const espera = setInterval(() => {
    if (window.__sim && window.__sim.isReady() && Object.keys(window.__sim.ws.items).length) {
      clearInterval(espera); S = window.__sim; st.estado = "intro";
      const b = $("#dz-start"); b.disabled = false; b.textContent = "Atender al cliente";
    }
  }, 200);
  window.__diag = { st, falla, caso };     // para las pruebas automáticas
})();
