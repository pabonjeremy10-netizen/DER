/* =====================================================================
   desafio-runtime.js — Motor de desafíos del simulador.
   Se activa solo con  simulador.html?modo=desafio&id=desafio-N.
   Lee la definición del desafío (desafios/*.js), prepara la moto,
   valida CONDICIONES (no clics) y avisa a la página padre del resultado.
   Usa el puente window.__sim que expone simulador.html.
   ===================================================================== */
(function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  if (params.get("modo") !== "desafio") return;
  const def = window.DESAFIOS && window.DESAFIOS.obtener(params.get("id"));
  if (!def) { console.warn("Desafío no encontrado:", params.get("id")); return; }

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasParent = window.parent && window.parent !== window;
  let S = null;                                   // puente (window.__sim)

  const st = {
    estado: "espera",          // espera → intro → juego → verificando → fin
    i: 0, hechos: [], ev: {}, errores: 0, pistas: 0, pistaIdx: {},
    acciones: [], sel: null, prevOut: new Set(), revirtiendo: false,
    malRetiradas: new Set(), flags: {}, estableMs: 0, last: 0,
    prevOn: false, prevDrainT: 0, prevTemp: 85, t0: 0, msg: null, msgKey: "", timer: null,
    /* Gamificación */
    zonaOk: {}, puntos: 0, racha: 0, mejorRacha: 0, errPaso: 0, pisPaso: 0, primera: 0, aprendido: [], verTodos: false
  };
  const ESTABLE_MS = 8000;   // segundos de motor estable para la verificación final
  const LSK = "simMotos.record." + def.id;
  const leerRecord = () => { try { return JSON.parse(localStorage.getItem(LSK)) || null; } catch (e) { return null; } };
  const sonido = (n) => { if (S && S.sfx) S.sfx(n); };
  /* Estrellas: 3 si no hay errores; se pierde una con el primer error y otra con 3 errores o más de 2 pistas */
  const estrellas = () => Math.max(1, 3 - (st.errores > 0 ? 1 : 0) - (st.errores > 2 || st.pistas > 2 ? 1 : 0));
  const starsTxt = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  /* Texto flotante «+130» que sube desde el panel */
  function flotar(txt, tipo) {
    const panel = $("#dz-panel"); if (!panel || panel.hidden) return;
    const f = document.createElement("div"); f.className = "dz-float " + (tipo || "ok"); f.textContent = txt;
    panel.appendChild(f); setTimeout(() => f.remove(), 1500);
  }
  function sacudir() { const p = $("#dz-panel"); if (!p) return; p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); }

  /* ---------- Condiciones sobre el estado de la moto ---------- */
  const CONDS = {
    "arranca": () => S.sim.on,
    "no-avanza": () => S.sim.on && S.sim.gear >= 1 && S.sim.rpm >= 2500 && !(S.sim.clutchBtn || S.sim.keys.shift),
    "avanza": () => S.sim.on && S.sim.gear >= 1 && S.sim.v > 1,
    "apagado-bateria": () => !!st.flags.apagadoBateria,
    "sobrecalentado": () => S.sim.on && (S.sim.temp || 85) >= 105,
    "estable": () => st.estableMs >= ESTABLE_MS
  };

  /* ---------- Utilidades de definición ---------- */
  const piezasDe = (p) => [].concat(p.piezas || p.pieza || []);
  const pasoDePieza = (n, tipo) => def.pasos.findIndex((p) => p.tipo === tipo && piezasDe(p).includes(n));
  const permitidas = new Set();
  function expandir(n) { return [n].concat((S.DEPS[n] || [])); }
  function calcularPermitidas() {
    permitidas.clear();
    def.pasos.forEach((p) => piezasDe(p).forEach((n) => expandir(n).forEach((x) => permitidas.add(x))));
    def.inicial.faltantes.forEach((n) => expandir(n).forEach((x) => permitidas.add(x)));
  }
  const nombres = (arr) => arr.map((n) => S.pretty(n)).join(", ");

  /* ---------- Mensajes y registro ---------- */
  function setMsg(tipo, texto) { st.msg = { tipo, texto }; render(); }
  function log(tipo, pieza) { st.acciones.push({ t: Math.round((Date.now() - st.t0) / 1000), tipo, pieza: pieza || null }); }
  function error(texto, tipo, pieza) {
    st.errores++; st.errPaso++; st.racha = 0; st.puntos = Math.max(0, st.puntos - 25);
    log("error:" + tipo, pieza); flotar("−25", "bad"); sonido("error"); sacudir();
    setMsg("bad", texto);
  }
  /* Ayudas visuales al empezar cada paso: en los pasos de instalar la moto «se va al fondo» y queda solo
     el conjunto donde va la pieza (escena de enfoque), con la pieza al lado y la silueta verde de destino */
  function alEntrarPaso() {
    const p = def.pasos[st.i]; if (!p || !S) return;
    if (p.tipo === "instalar") {
      const n = piezasDe(p).find((x) => S.ws.out.has(x));
      if (n) setTimeout(() => { if (S.prepararReparacion) S.prepararReparacion(n); else if (S.mostrarDestino) S.mostrarDestino(n); }, 900);
    } else if (S.escenaActiva && S.escenaActiva() && S.escenaSalir) {
      /* Pasos de prueba o de identificar: se necesita ver la moto completa */
      setTimeout(() => { if (S.escenaActiva()) S.escenaSalir(); }, 1400);
    }
  }
  /* Antes de identificar la pieza, el estudiante identifica la ZONA (el sistema) donde está la falla.
     Es parte del paso «seleccionar», así el registro que valida el servidor no cambia. */
  const zonaPendiente = (p) => !!(p && p.zona && !st.zonaOk[p.id] && st.estado === "juego");
  const nombreSis = (id) => (S && S.sysById && S.sysById[id] && S.sysById[id].name) || id;
  function elegirZona(id) {
    const p = def.pasos[st.i]; if (!zonaPendiente(p)) return;
    const z = p.zona;
    if ([].concat(z.sistema).includes(id)) {
      st.zonaOk[p.id] = true; log("zona:ok", id);
      st.puntos += 50; flotar("+50 zona", "ok"); sonido("paso");
      if (S.verZona) S.verZona(id);
      st.msg = { tipo: "ok", texto: "✓ " + (z.ok || "Zona correcta."), extra: "+50 puntos · ahora encuentra la pieza" };
      render();
    } else error((z.mal || "Ese sistema no explica el síntoma.") + " (Elegiste: " + nombreSis(id) + ".)", "zona", id);
  }

  /* ---------- Evaluación de pasos ---------- */
  function cumple(p) {
    switch (p.tipo) {
      case "instalar": return piezasDe(p).every((n) => !S.ws.out.has(n) && !(S.ws.items[n] && S.ws.items[n].anim));
      case "retirar": return piezasDe(p).every((n) => S.ws.out.has(n));
      case "estado": return !!CONDS[p.cond] && CONDS[p.cond]();
      default: return !!st.ev[p.id];            // intento-arranque, seleccionar: por evento
    }
  }
  function evaluar() {
    if (st.estado === "juego") {
      let avanzo = false;
      while (st.i < def.pasos.length && cumple(def.pasos[st.i])) {
        const p = def.pasos[st.i];
        st.hechos.push(p.id); st.i++; avanzo = true; log("paso:" + p.id);
        /* Puntos: 100 por paso, +50 si salió a la primera (sin errores ni pistas), y la racha multiplica */
        const limpio = st.errPaso === 0 && st.pisPaso === 0;
        if (limpio) { st.racha++; st.primera++; } else st.racha = 0;
        st.mejorRacha = Math.max(st.mejorRacha, st.racha);
        const mult = 1 + Math.min(Math.max(st.racha - 1, 0), 4) * 0.1;
        const pts = Math.round((100 + (limpio ? 50 : 0)) * mult);
        st.puntos += pts; st.errPaso = 0; st.pisPaso = 0;
        if (p.ok) st.aprendido.push(p.ok);
        st.msg = { tipo: "ok", texto: "✓ " + (p.ok || "Paso completado."), extra: (limpio ? "¡A la primera! " : "") + "+" + pts + " puntos" + (st.racha > 1 ? " · racha ×" + st.racha : "") };
        flotar("+" + pts + (st.racha > 1 ? "  🔥×" + st.racha : ""), "ok"); sonido("paso");
        alEntrarPaso();
        const pn = $("#dz-panel"); if (pn) { pn.classList.remove("nuevo"); void pn.offsetWidth; pn.classList.add("nuevo"); }
      }
      if (st.i >= def.pasos.length) st.estado = "verificando";
      if (avanzo) render();
    }
    if (st.estado === "verificando") verificar();
  }
  function verificar() {
    const fuera = [...S.ws.out.keys()];
    if (fuera.length) {
      const key = "fuera:" + fuera.join(",");
      if (st.msgKey !== key) { st.msgKey = key; setMsg("warn", "Todos los pasos están hechos, pero aún hay piezas fuera de la moto: " + nombres(fuera) + ". Reinstálalas para dar el desafío por terminado."); }
      return;
    }
    completar();
  }

  /* ---------- Eventos del simulador ---------- */
  function onSelect(name) {
    st.sel = name;
    const p = def.pasos[st.i];
    if (zonaPendiente(p)) { st.msg = { tipo: "warn", texto: "Primero responde en qué zona (sistema) está la falla: así encontrarás la pieza más rápido." }; render(); return; }
    if (st.estado === "juego" && p && p.tipo === "seleccionar") {
      if (piezasDe(p).includes(name)) { st.ev[p.id] = true; log("seleccion:ok", name); evaluar(); return; }
      log("seleccion:otra", name);
      if (S.ws.out.has(name)) { error((p.mal || "Esa no es la pieza que causa el problema.") + " (Seleccionaste: " + S.pretty(name) + ".)", "seleccion", name); return; }
      st.msg = { tipo: "warn", texto: (p.mal || "Esa no es la pieza que causa el problema. Revisa el síntoma y vuelve a intentar.") + " (Seleccionaste: " + S.pretty(name) + ", que está instalada.)" };
    }
    render();
  }
  function onEngineClick() {
    if (!S || st.estado !== "juego") return;
    if (!S.sim.on && !S.sim.starting && S.ws.fx.noStart) {
      const p = def.pasos[st.i];
      if (p && p.tipo === "intento-arranque") { st.ev[p.id] = true; log("intento-arranque"); setTimeout(evaluar, 0); }
    }
  }
  function revertirInstalacion(n) {
    st.revirtiendo = true;
    const h = S.ws.hist;
    if (h.length && h[h.length - 1].type === "add" && h[h.length - 1].names.includes(n)) h.pop();
    const antes = h.length;
    S.wsRemove(n, true);
    if (h.length > antes) h.pop();
    st.prevOut = new Set(S.ws.out.keys());
    st.revirtiendo = false;
    const info = $("#info"); if (info) info.classList.remove("show");
  }
  function onWsChange() {
    if (st.revirtiendo) return;
    if (st.estado !== "juego" && st.estado !== "verificando") return;
    const ahora = new Set(S.ws.out.keys());
    const retiradas = [...ahora].filter((n) => !st.prevOut.has(n));
    const instaladas = [...st.prevOut].filter((n) => !ahora.has(n));
    st.prevOut = ahora;

    retiradas.forEach((n) => {
      log("retirar", n);
      if (!permitidas.has(n)) {
        st.malRetiradas.add(n);
        const razon = S.PARTS[n] ? S.PARTS[n][1] : "";
        error("Retiraste «" + S.pretty(n) + "», pero esa pieza no está relacionada con esta falla. " + razon + " Pulsa «Deshacer» para volver a ponerla y revisa de nuevo el síntoma.", "retirar", n);
      } else if (pasoDePieza(n, "instalar") !== -1 && def.pasos[pasoDePieza(n, "instalar")] && st.hechos.includes(def.pasos[pasoDePieza(n, "instalar")].id)) {
        setMsg("warn", "Quitaste «" + S.pretty(n) + "», que ya habías instalado. Vuelve a instalarla para que el desafío pueda terminar.");
      }
    });
    instaladas.forEach((n) => {
      log("instalar", n);
      const idx = pasoDePieza(n, "instalar");
      if (idx > st.i) {                                    // intenta adelantarse a un paso posterior
        const msg = def.pasos[idx].ordenMsg || "Esa pieza corresponde a un paso posterior. Sigue el orden de los pasos.";
        revertirInstalacion(n);
        error(msg + " La pieza se volvió a retirar.", "orden", n);
      } else {
        st.malRetiradas.delete(n);
      }
    });
    evaluar(); render();
  }

  /* ---------- Reloj de la simulación (flags y tiempos) ---------- */
  function tick() {
    if (st.estado !== "juego" && st.estado !== "verificando") return;
    const s = S.sim, now = performance.now(), dt = st.last ? (now - st.last) : 0; st.last = now;
    if (st.prevOn && !s.on) {
      if (st.prevDrainT >= 9 && S.ws.fx.drain) st.flags.apagadoBateria = true;
    }
    st.prevOn = !!s.on; st.prevDrainT = s.drainT || 0; st.prevTemp = s.temp || 85;
    const estable = s.on && (s.temp || 85) < 100 && !S.ws.fx.overheat && !S.ws.fx.drain && !S.ws.fx.noStart;
    st.estableMs = estable ? st.estableMs + dt : 0;
    evaluar();
    const t = $("#dz-time"); if (t) t.textContent = fmt(Math.round((Date.now() - st.t0) / 1000));
    const bar = $("#dz-hold");
    if (bar) { const p = def.pasos[st.i]; bar.hidden = !(p && p.cond === "estable"); bar.firstElementChild.style.width = Math.min(100, st.estableMs / ESTABLE_MS * 100) + "%"; }
    medidores();
  }
  /* Medidores en vivo dentro de la misión durante los pasos de prueba (temperatura, batería, motor) */
  function medidores() {
    const box = $("#dz-live"), p = def.pasos[st.i];
    if (!box) return;
    const ver = !!(p && p.tipo === "estado" && st.estado === "juego");
    box.hidden = !ver; if (!ver) return;
    const s = S.sim, t = s.temp || 85, v = s.volt || 12.6;
    const pt = Math.max(0, Math.min(100, (t - 80) / 40 * 100)), pv = Math.max(0, Math.min(100, (v - 9) / 5.5 * 100));
    const ct = t >= 105 ? "mal" : t >= 96 ? "aviso" : "bien", cv = v >= 13.2 ? "bien" : v >= 12 ? "aviso" : "mal";
    const seg = p.cond === "estable" ? Math.max(0, Math.ceil((ESTABLE_MS - st.estableMs) / 1000)) : null;
    box.innerHTML =
      '<div class="dz-m"><span>🌡 Temperatura</span><div class="dz-mbar ' + ct + '"><i style="width:' + pt + '%"></i><em style="left:' + ((105 - 80) / 40 * 100) + '%"></em></div><b class="' + ct + '">' + Math.round(t) + " °C</b></div>" +
      '<div class="dz-m"><span>🔋 Batería</span><div class="dz-mbar ' + cv + '"><i style="width:' + pv + '%"></i></div><b class="' + cv + '">' + v.toFixed(1) + " V</b></div>" +
      '<div class="dz-mfoot">Motor: <b>' + (s.starting ? "arrancando…" : s.on ? "encendido" : "apagado") + "</b>" + (seg !== null && s.on ? " · faltan <b>" + seg + " s</b> estable" : "") + "</div>";
  }
  const fmt = (sec) => Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");

  /* ---------- Acciones del panel ---------- */
  function pista() {
    const p = def.pasos[st.i];
    if (!p) return;
    const zp = zonaPendiente(p), clavePista = zp ? p.id + ":zona" : p.id;
    const lista = (zp ? p.zona.pistas : p.pistas) || [], k = st.pistaIdx[clavePista] || 0;
    if (k >= lista.length) { setMsg("warn", "No quedan más pistas para este paso. Relee la instrucción y explora la información de las piezas."); return; }
    st.pistaIdx[clavePista] = k + 1; st.pistas++; st.pisPaso++; st.puntos = Math.max(0, st.puntos - 15); log("pista", p.id);
    flotar("−15", "hint"); sonido("pista");
    setMsg("hint", "Pista " + (k + 1) + " de " + lista.length + ": " + lista[k]);
  }
  function instalarSel() {
    if (!st.sel) return setMsg("warn", "Primero selecciona una pieza (en la bandeja o en la lista de piezas).");
    if (!S.ws.out.has(st.sel)) return setMsg("warn", "«" + S.pretty(st.sel) + "» ya está instalada en la moto.");
    S.wsInstall([st.sel]);
  }
  function retirarSel() {
    if (!st.sel) return setMsg("warn", "Primero selecciona una pieza.");
    if (S.ws.out.has(st.sel)) return setMsg("warn", "«" + S.pretty(st.sel) + "» ya está fuera de la moto.");
    if (S.levelOf(st.sel) !== 1) return setMsg("warn", "«" + S.pretty(st.sel) + "» no se puede desmontar en el simulador.");
    S.wsRemove(st.sel);
  }
  function verDonde() {
    const p = def.pasos[st.i];
    const n = (st.sel && S.ws.out.has(st.sel) && st.sel) || (p && piezasDe(p).find((x) => S.ws.out.has(x)));
    if (!n) return setMsg("warn", "Selecciona primero una pieza de la bandeja para ver dónde va.");
    if (p && p.tipo === "seleccionar") return setMsg("warn", "Primero identifica la pieza (este paso). Después podrás ver dónde va.");
    S.verDestino(n);
  }
  function salir() { if (hasParent) window.parent.postMessage({ tipo: "desafio-salir", desafio: def.id }, "*"); }

  /* ---------- Inicio y final ---------- */
  function iniciar() {
    S.wsEnter();
    const btn = $("#btn-taller");
    if (btn) { btn.textContent = "Taller activo"; btn.classList.add("on"); btn.disabled = true; }
    S.ws.out.forEach((_, n) => S.wsInstall([n], false));           // arranca con la moto completa
    calcularPermitidas();
    def.inicial.faltantes.forEach((n) => { if (S.ws.items[n]) S.wsRemove(n, true); else console.warn("Pieza no encontrada en el modelo:", n); });
    S.ws.hist.length = 0; S.ws.tip = "";
    S.wsRefresh();
    const info = $("#info"); if (info) info.classList.remove("show");
    const body = $("#info-body"); if (body) body.innerHTML = "";
    st.prevOut = new Set(S.ws.out.keys());
    st.t0 = Date.now(); st.last = 0; st.estado = "juego";
    $("#app").classList.add("dz-on");
    $("#dz-intro").hidden = true; $("#dz-panel").hidden = false;
    st.msg = { tipo: "hint", texto: "¡Comienza! Cada paso bien hecho suma puntos; a la primera vale más y la racha multiplica." };
    if (window.innerWidth <= 760) $("#dz-panel").classList.add("fold");
    render(); alEntrarPaso();
    st.timer = setInterval(tick, 200);
    const fijarAlto = () => { const pn = $("#dz-panel"); $("#app").style.setProperty("--dz-h", pn && !pn.hidden ? pn.offsetHeight + "px" : "0px"); };
    if (window.ResizeObserver) new ResizeObserver(fijarAlto).observe($("#dz-panel"));
    fijarAlto();
  }
  function completar() {
    if (st.estado === "fin") return;
    st.estado = "fin"; clearInterval(st.timer);
    const dur = Math.max(1, Math.round((Date.now() - st.t0) / 1000));
    /* Logros y bonificaciones finales */
    const logros = [];
    if (st.errores === 0) logros.push(["🎯", "Sin errores", 100]);
    if (st.pistas === 0) logros.push(["🧠", "Sin pistas", 100]);
    if (dur <= def.pasos.length * 35) logros.push(["⚡", "Rápido", 75]);
    if (st.mejorRacha >= def.pasos.length) logros.push(["🔥", "Racha perfecta", 100]);
    logros.forEach((l) => { st.puntos += l[2]; });
    const est = estrellas(), rec = leerRecord();
    const nuevo = !rec || est > rec.estrellas || (est === rec.estrellas && st.puntos > rec.puntos);
    if (nuevo) { try { localStorage.setItem(LSK, JSON.stringify({ estrellas: est, puntos: st.puntos })); } catch (e) { /* sin almacenamiento */ } }
    const res = { tipo: "desafio-resultado", desafio: def.id, modulo: def.modulo, ok: true, errores: st.errores, pistas: st.pistas, duracionSeg: dur, pasos: def.pasos.length, acciones: st.acciones,
      puntos: st.puntos, estrellas: est, logros: logros.map((l) => l[1]) };
    if (hasParent) window.parent.postMessage(res, "*");
    const nota = est === 3 ? "¡Impecable! Trabajo de mecánico profesional." : est === 2 ? "¡Muy bien! Con un poco más de práctica llegas a las 3 estrellas." : "Superado: lo importante es que corregiste y aprendiste. ¡Repite para ganar más estrellas!";
    $("#dz-panel").hidden = true;
    if (S.selectSystem) S.selectSystem(null);
    const fin = $("#dz-fin");
    fin.innerHTML = '<canvas class="dz-confeti"></canvas><div class="dz-card dz-card-ok"><div class="dz-big">🏆</div><h2>¡Desafío superado!</h2>' +
      "<p><b>" + esc(def.titulo) + "</b></p>" +
      '<div class="dz-bigstars" aria-label="' + est + ' de 3 estrellas">' + [0, 1, 2].map((k) => '<span class="' + (k < est ? "on" : "") + '" style="animation-delay:' + (0.3 + k * 0.35) + 's">★</span>').join("") + "</div>" +
      '<div class="dz-pts"><b id="dz-pts-fin">0</b> puntos' + (nuevo ? ' <span class="dz-rec">¡Nuevo récord!</span>' : rec ? ' <small>(récord: ' + rec.puntos + ")</small>" : "") + "</div>" +
      (logros.length ? '<div class="dz-logros">' + logros.map((l) => '<span><i>' + l[0] + "</i>" + esc(l[1]) + " <small>+" + l[2] + "</small></span>").join("") + "</div>" : "") +
      '<div class="dz-stats"><span><b>' + st.errores + "</b>errores</span><span><b>" + st.pistas + "</b>pistas</span><span><b>" + fmt(dur) + "</b>tiempo</span><span><b>" + st.primera + "/" + def.pasos.length + "</b>a la primera</span></div>" +
      "<p class=\"dz-note\">" + esc(nota) + "</p>" +
      '<details class="dz-learn" open><summary>Lo que aprendiste</summary><ul>' + st.aprendido.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul></details>" +
      "<p>" + esc(def.final && def.final.mensaje || "") + "</p>" +
      (S.manejo ? '<p class="dz-manejo">¿Quedó bien? Haz la <b>prueba de manejo</b>: rueda la moto en la pista y comprueba que el arreglo funcionó.</p>' : "") +
      '<div class="dz-row">' + (S.manejo ? '<button class="dz-btn primary" data-dz="manejo">🏍️ Prueba de manejo</button>' : "") + (hasParent ? '<button class="dz-btn' + (S.manejo ? "" : " primary") + '" data-dz="volver">Volver al curso</button>' : "") + '<button class="dz-btn" data-dz="repetir">Repetir desafío</button></div></div>';
    fin.hidden = false;
    sonido("logro");
    for (let k = 0; k < est; k++) setTimeout(() => sonido("estrella"), 650 + k * 350);
    contar($("#dz-pts-fin"), st.puntos);
    confeti(fin.querySelector(".dz-confeti"), est);
  }
  /* El número de puntos sube poco a poco */
  function contar(el, total) {
    const t0 = performance.now();
    (function paso(t) { const k = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(total * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); })(t0);
  }
  /* Confeti de celebración (más confeti con más estrellas) */
  function confeti(cv, est) {
    if (!cv || !cv.getContext || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // sin matchMedia = entorno de pruebas
    let g = null; try { g = cv.getContext("2d"); } catch (e) { g = null; }
    if (!g) return;                                              // sin canvas (p. ej. en las pruebas automáticas)
    const W = cv.width = cv.offsetWidth || innerWidth, H = cv.height = cv.offsetHeight || innerHeight;
    const cols = ["#ffb020", "#5fd3a6", "#2f6bff", "#ff5a3c", "#f0f0ee"];
    const ps = Array.from({ length: 70 * est }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, w: 5 + Math.random() * 6, c: cols[Math.random() * cols.length | 0] }));
    const t0 = performance.now();
    (function frame(t) {
      g.clearRect(0, 0, W, H);
      ps.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.r += 0.08; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); g.restore(); });
      if (t - t0 < 4200) requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
    })(t0);
  }

  /* ---------- Interfaz ---------- */
  function build() {
    const root = document.createElement("div");
    root.id = "dz-root";
    root.innerHTML = '<div id="dz-intro" class="dz-overlay" hidden></div><section id="dz-panel" hidden aria-label="Desafío"></section><div id="dz-fin" class="dz-overlay" hidden></div>';
    document.body.appendChild(root);
    $("#dz-intro").innerHTML = '<div class="dz-card"><span class="dz-chip">Desafío ' + def.modulo + " · " + esc(def.nivel) + "</span><h2>" + esc(def.titulo) + "</h2>" +
      "<h3>La situación</h3><p>" + esc(def.situacion) + "</p><h3>Tu objetivo</h3><p>" + esc(def.objetivo) + "</p>" +
      "<h3>Condiciones iniciales</h3><ul>" + def.condiciones.map((c) => "<li>" + esc(c) + "</li>").join("") + "</ul>" +
      '<div class="dz-reward"><b>🎮 Cómo se gana</b><span>+100 por paso · +50 si sale a la primera · la racha 🔥 multiplica · −15 por pista · −25 por error. Gana hasta ★★★.</span>' +
      (leerRecord() ? "<small>Tu récord: " + starsTxt(leerRecord().estrellas) + " · " + leerRecord().puntos + " puntos</small>" : "") + "</div>" +
      '<p class="dz-note">Puedes usar pistas, deshacer acciones y corregir errores. Cada acción incorrecta se explica.</p>' +
      '<div class="dz-row"><button id="dz-start" class="dz-btn primary" disabled>Cargando simulador…</button>' + (hasParent ? '<button class="dz-btn" data-dz="salir">Volver</button>' : "") + "</div></div>";
    $("#dz-intro").hidden = false;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dz]"); if (!b) return;
      ({ pista, instalar: instalarSel, retirar: retirarSel, deshacer: () => S.wsUndo(), salir, volver: salir, repetir: () => location.reload(),
         donde: verDonde, zona: () => elegirZona(b.dataset.v), todo: () => { S.selectSystem(null); S.vista(); },
         todos: () => { st.verTodos = !st.verTodos; render(); },
         plegar: () => { $("#dz-panel").classList.toggle("fold"); },
         /* Prueba de manejo: la tarjeta final se esconde mientras se rueda y vuelve al salir */
         manejo: () => { const fin = $("#dz-fin"); if (!S.manejo) return; fin.hidden = true; S.manejo.iniciar({ modo: "prueba", origen: "desafio", titulo: def.titulo, alSalir: () => { fin.hidden = false; } }); } })[b.dataset.dz]?.();
    });
    $("#dz-start").addEventListener("click", iniciar);
  }
  function render() {
    const panel = $("#dz-panel"); if (!panel || st.estado === "intro" || st.estado === "espera") return;
    const sel = st.sel ? S.pretty(st.sel) : "ninguna";
    const p = def.pasos[st.i], n = def.pasos.length, hechos = Math.min(st.i, n);
    const pasos = def.pasos.map((q, k) => {
      const hecho = k < st.i, actual = k === st.i && st.estado === "juego";
      return '<li class="' + (hecho ? "done" : actual ? "now" : "") + '"><span class="dz-dot">' + (hecho ? "✓" : k + 1) + "</span><span>" + esc(q.texto) + "</span></li>";
    }).join("");
    const zp = zonaPendiente(p);
    const actual = p && st.estado === "juego"
      ? '<div class="dz-now"><span class="dz-dot">' + (st.i + 1) + "</span><p>" + esc(zp ? "🔎 " + p.zona.pregunta : p.texto) + "</p></div>"
      : '<div class="dz-now done"><span class="dz-dot">✓</span><p>Todos los pasos están hechos.</p></div>';
    const zona = zp
      ? '<div class="dz-zona">' + (p.zona.opciones || []).map((id) => '<button class="dz-btn" data-dz="zona" data-v="' + esc(id) + '">' + esc(nombreSis(id)) + "</button>").join("") + "</div>" : "";
    const msg = st.msg ? '<div class="dz-msg ' + st.msg.tipo + '" role="status">' + esc(st.msg.texto) + (st.msg.extra ? "<b class=\"dz-extra\">" + esc(st.msg.extra) + "</b>" : "") + "</div>" : "";
    const clave = p ? p.tipo : "";
    const btn = (dz, txt, prim) => '<button class="dz-btn' + (prim ? " primary" : "") + '" data-dz="' + dz + '">' + txt + "</button>";
    panel.innerHTML =
      '<div class="dz-mision"><i>🎯</i>Misión del módulo ' + def.modulo + "</div>" +
      '<div class="dz-head"><div class="dz-tt"><span class="dz-chip">Desafío ' + def.modulo + " · " + esc(def.nivel) + "</span><strong>" + esc(def.titulo) + "</strong></div>" +
        '<div class="dz-score" title="Estrellas y puntos"><span class="dz-stars">' + starsTxt(estrellas()) + '</span><b>' + st.puntos + "</b><small>pts</small></div>" +
        '<button class="dz-fold" data-dz="plegar" aria-label="Plegar o desplegar">▾</button></div>' +
      '<div class="dz-prog" aria-label="Progreso"><i style="width:' + Math.round(hechos / n * 100) + '%"></i></div>' +
      '<div class="dz-progtxt"><span>Paso ' + Math.min(st.i + 1, n) + " de " + n + "</span>" + (st.racha > 1 ? '<span class="dz-racha">🔥 racha ×' + st.racha + "</span>" : "") + '<span>⏱ <b id="dz-time">' + fmt(Math.round((Date.now() - st.t0) / 1000)) + "</b></span></div>" +
      actual +
      '<div class="dz-body">' + zona + msg +
        '<div id="dz-live" class="dz-live" hidden></div>' +
        '<div id="dz-hold" class="dz-hold" hidden><i></i></div>' +
        '<div class="dz-sel">Pieza seleccionada: <b>' + esc(sel) + "</b></div>" +
        '<div class="dz-row">' + btn("pista", "💡 Pista") + btn("instalar", "Instalar pieza", clave === "instalar") + btn("donde", "Llevar a su lugar") + btn("retirar", "Retirar", clave === "retirar") + btn("deshacer", "Deshacer") + btn("todo", "Toda la moto") + "</div>" +
        '<button class="dz-link" data-dz="todos">' + (st.verTodos ? "Ocultar los pasos ▴" : "Ver todos los pasos ▾") + "</button>" +
        '<ol class="dz-steps"' + (st.verTodos ? "" : " hidden") + ">" + pasos + "</ol>" +
        '<div class="dz-foot"><span>Errores: <b>' + st.errores + "</b></span><span>Pistas: <b>" + st.pistas + '</b></span><button class="dz-link" data-dz="salir">Salir del desafío</button></div>' +
      "</div>";
  }

  /* ---------- Arranque ---------- */
  build();
  const engineBtn = $("#btn-engine");
  if (engineBtn) engineBtn.addEventListener("click", onEngineClick);   // se registra antes que el del simulador
  window.addEventListener("sim-select", (e) => onSelect(e.detail));
  window.addEventListener("ws-change", () => { if (S) onWsChange(); });
  const espera = setInterval(() => {
    if (window.__sim && window.__sim.isReady() && Object.keys(window.__sim.ws.items).length) {
      clearInterval(espera); S = window.__sim; st.estado = "intro";
      const b = $("#dz-start"); b.disabled = false; b.textContent = "Comenzar desafío";
    }
  }, 200);
})();
