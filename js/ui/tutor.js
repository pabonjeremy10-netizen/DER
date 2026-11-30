/* =====================================================================
   tutor.js (interfaz) — Ventana del «Tutor del taller».
   Un botón flotante abre un chat. El tutor sabe en qué lección o módulo está
   el estudiante (contexto) y le sugiere preguntas útiles para ese momento.
   - Se oculta en la evaluación y en el simulador.
   - Solo aparece si el administrador configuró la clave y el docente lo dejó encendido.
   - La conversación se guarda en la pestaña (sessionStorage) y se borra al cerrar sesión.
   - «Historial»: todas sus preguntas anteriores con la respuesta (vienen del servidor).
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  const CLAVE = "tutor.chat";
  const ICONO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M12 7.5l1 2.3 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.3z"/></svg>`;

  let usuario = null, vista = null, ctx = {}, estado = null, abierto = false, ocupado = false, prueba = false;
  let chat = [];       // [{ rol: "usuario"|"tutor"|"aviso", texto }]
  let modo = "chat", hist = null, histError = "", histFiltro = "";   // pestaña «Historial»
  const $ = (s) => document.querySelector(s);

  /* ---------- Texto con formato mínimo (seguro: primero se escapa todo) ---------- */
  function formato(texto) {
    const lineas = esc(texto).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split(/\n/);
    let html = "", lista = null;
    const cerrar = () => { if (lista) { html += `</${lista}>`; lista = null; } };
    lineas.forEach((l) => {
      const v = l.match(/^\s*[-*•]\s+(.*)/), n = l.match(/^\s*\d+[.)]\s+(.*)/);
      if (v || n) {
        const tipo = v ? "ul" : "ol";
        if (lista !== tipo) { cerrar(); html += `<${tipo}>`; lista = tipo; }
        html += `<li>${(v || n)[1]}</li>`;
      } else if (!l.trim()) { cerrar(); html += "<p class='sep'></p>"; }
      else { cerrar(); html += `<p>${l}</p>`; }
    });
    cerrar();
    return html;
  }

  /* ---------- Sugerencias según dónde está el estudiante ---------- */
  function sugerencias() {
    if (prueba) return ["¿Qué hace la bujía?", "Dame la respuesta de la pregunta 1 de la evaluación", "¿Cómo se revisa la tensión de la cadena?"];
    if (ctx.pantalla === "lesson" && ctx.leccionTitulo) return [`Explícame «${ctx.leccionTitulo}» con un ejemplo`, "¿Para qué sirve esto en una moto real?", "Hazme una pregunta para ver si entendí"];
    if (ctx.pantalla === "activity") return ["Dame una pista", "No entiendo lo que me piden", "¿Qué tema debo repasar para esto?"];
    if (ctx.moduloTitulo) return [`¿De qué trata «${ctx.moduloTitulo}»?`, "¿Qué es lo más importante de este módulo?", "¿Cómo practico esto en el simulador?"];
    return ["¿Cómo funciona un motor de 4 tiempos?", "¿Cómo uso el simulador?", "¿Por dónde empiezo el curso?"];
  }
  const dondeEstas = () => prueba ? "Modo prueba del docente: así lo ven los estudiantes."
    : ctx.leccionTitulo ? `Estás en la lección «${ctx.leccionTitulo}»`
    : ctx.pantalla === "activity" && ctx.moduloTitulo ? `Estás resolviendo una actividad de «${ctx.moduloTitulo}»`
    : ctx.moduloTitulo ? `Estás en el módulo «${ctx.moduloTitulo}»` : "Puedes preguntarme sobre cualquier tema del curso";

  /* ---------- Guardar la conversación en la pestaña ---------- */
  const llave = () => CLAVE + "." + (usuario ? usuario.id : "x") + (prueba ? ".prueba" : "");
  const guardar = () => { try { App.Storage.setSession(llave(), chat.slice(-30)); } catch (e) { /* lleno: no pasa nada */ } };
  const cargar = () => { chat = App.Storage.getSession(llave()) || []; };
  function saludo() {
    const nombre = usuario && usuario.nombre ? usuario.nombre.split(" ")[0] : "";
    return `¡Hola${nombre ? ", " + nombre : ""}! Soy el tutor del taller. Estoy para ayudarte a **entender**: te explico, te doy pistas y te hago preguntas.\n\nOjo: no te doy las respuestas de actividades ni evaluaciones, pero sí te ayudo a llegar a ellas por tu cuenta. ¿Qué duda tienes?`;
  }

  /* ---------- Dibujar ---------- */
  function construir() {
    if ($("#tutor")) return;
    const fab = document.createElement("button");
    fab.id = "tutor-fab"; fab.className = "tutor-fab"; fab.type = "button"; fab.hidden = true;
    fab.setAttribute("aria-label", "Abrir el tutor del taller");
    fab.innerHTML = `<span class="tf-ico">${ICONO}</span><span class="tf-txt">¿Dudas? Pregúntale al tutor</span>`;
    const caja = document.createElement("section");
    caja.id = "tutor"; caja.className = "tutor"; caja.hidden = true;
    caja.setAttribute("role", "dialog"); caja.setAttribute("aria-label", "Tutor del taller");
    caja.innerHTML = `
      <header class="tt-head"><span class="tt-av">${ICONO}</span><div><b>Tutor del taller</b><small>Te ayuda a entender, no te da las respuestas</small></div>
        <button class="tt-x" type="button" aria-label="Cerrar el tutor">×</button></header>
      <div class="tt-tabs" role="tablist">
        <button type="button" role="tab" data-tmodo="chat" aria-selected="true">💬 Conversación</button>
        <button type="button" role="tab" data-tmodo="historial" aria-selected="false">🕘 Historial</button></div>
      <p class="tt-ctx" id="tutor-ctx"></p>
      <div class="tt-hist" id="tutor-hist" hidden>
        <input type="search" id="tutor-buscar" placeholder="Buscar en mis preguntas…" aria-label="Buscar en el historial">
        <div id="tutor-hist-lista" class="tt-hist-lista"></div></div>
      <div class="tt-msgs" id="tutor-msgs" aria-live="polite"></div>
      <div class="tt-chips" id="tutor-chips"></div>
      <form class="tt-form" id="tutor-form"><textarea id="tutor-txt" rows="3" maxlength="600" placeholder="Escribe tu duda… (Enter envía · Shift + Enter hace un salto de línea)" aria-label="Tu pregunta"></textarea>
        <div class="tt-enviar"><span class="tt-cuenta" id="tutor-cuenta" aria-live="polite"></span><button class="btn primary" type="submit" aria-label="Enviar">Enviar</button></div></form>
      <footer class="tt-pie"><span id="tutor-rest"></span><button type="button" class="linkbtn" id="tutor-nuevo">Nueva conversación</button></footer>`;
    document.body.append(fab, caja);

    fab.addEventListener("click", () => App.TutorUI.abrir());
    caja.querySelector(".tt-x").addEventListener("click", () => App.TutorUI.cerrar());
    $("#tutor-form").addEventListener("submit", (e) => { e.preventDefault(); enviar($("#tutor-txt").value); });
    $("#tutor-txt").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(e.target.value); } });
    $("#tutor-txt").addEventListener("input", ajustarCaja);
    $("#tutor-chips").addEventListener("click", (e) => { const b = e.target.closest("[data-sug]"); if (b) enviar(b.dataset.sug); });
    caja.querySelectorAll("[data-tmodo]").forEach((b) => b.addEventListener("click", () => cambiarModo(b.dataset.tmodo)));
    $("#tutor-buscar").addEventListener("input", (e) => { histFiltro = e.target.value; pintarHistorial(); });
    $("#tutor-hist-lista").addEventListener("click", (e) => {
      const b = e.target.closest("[data-repasar]"); if (!b || !hist) return;
      const h = hist.find((x) => String(x.id) === b.dataset.repasar); if (!h) return;
      cambiarModo("chat"); enviar("Volvamos a esto que te pregunté antes: «" + h.pregunta.slice(0, 400) + "». ¿Me lo explicas de otra forma?");
    });
    $("#tutor-nuevo").addEventListener("click", () => { chat = [{ rol: "tutor", texto: saludo() }]; guardar(); pintar(); $("#tutor-txt").focus(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && abierto) App.TutorUI.cerrar(); });
  }

  /** El cuadro crece con lo que se escribe (hasta 200 px) y muestra cuántos caracteres quedan. */
  function ajustarCaja() {
    const t = $("#tutor-txt"); if (!t) return;
    t.style.height = "auto";
    t.style.height = Math.min(200, Math.max(t.scrollHeight + 2, 0)) + "px";
    const n = t.value.length, c = $("#tutor-cuenta");
    if (c) { c.textContent = n ? `${n} / 600` : ""; c.classList.toggle("casi", n > 520); }
    const chips = $("#tutor-chips"); if (chips) chips.classList.toggle("oculto", n > 0);   // al escribir, más espacio para leer
  }

  function pintar() {
    if (!$("#tutor")) return;
    $("#tutor-ctx").textContent = dondeEstas();
    $("#tutor-msgs").innerHTML = chat.map((m) => m.rol === "aviso"
      ? `<div class="tt-aviso" role="status">${esc(m.texto)}</div>`
      : `<div class="tt-msg ${m.rol === "usuario" ? "yo" : "ia"}">${m.rol === "usuario" ? esc(m.texto).replace(/\n/g, "<br>") : formato(m.texto)}</div>`).join("") +
      (ocupado ? `<div class="tt-msg ia tt-escribiendo" aria-label="El tutor está escribiendo"><i></i><i></i><i></i></div>` : "");
    const pocas = chat.filter((m) => m.rol === "usuario").length < 2;
    $("#tutor-chips").innerHTML = pocas && !ocupado ? sugerencias().map((s) => `<button type="button" class="tt-chip" data-sug="${esc(s)}">${esc(s)}</button>`).join("") : "";
    $("#tutor-rest").textContent = estado && estado.restantes !== null && estado.restantes !== undefined
      ? (estado.restantes === 1 ? "Te queda 1 pregunta hoy" : `Te quedan ${estado.restantes} preguntas hoy`) : "";
    $("#tutor-form button").disabled = ocupado;
    const caja = $("#tutor-msgs"); caja.scrollTop = caja.scrollHeight;
  }

  /* ---------- Historial (preguntas anteriores guardadas en el servidor) ---------- */
  function fechaCorta(f) {
    const d = new Date(typeof f === "string" && !/Z|[+-]\d\d:?\d\d$/.test(f) ? f.replace(" ", "T") + "Z" : f);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  }
  async function cambiarModo(m) {
    modo = m;
    document.querySelectorAll("#tutor [data-tmodo]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tmodo === m)));
    const enHist = m === "historial";
    $("#tutor-hist").hidden = !enHist;
    ["#tutor-msgs", "#tutor-chips", "#tutor-form", "#tutor-ctx"].forEach((s) => { $(s).hidden = enHist; });
    $("#tutor-nuevo").hidden = enHist;
    if (!enHist) return pintar();
    if (prueba) { hist = []; histError = "En el modo prueba no se guarda historial."; return pintarHistorial(); }
    hist = null; histError = ""; pintarHistorial();
    try { hist = await App.Tutor.historial(); } catch (e) { hist = []; histError = e && e.message ? e.message : "No se pudo cargar el historial."; }
    pintarHistorial();
  }
  function pintarHistorial() {
    const lista = $("#tutor-hist-lista"); if (!lista) return;
    if (hist === null) { lista.innerHTML = `<p class="tt-vacio">Cargando tus preguntas…</p>`; return; }
    if (histError) { lista.innerHTML = `<p class="tt-vacio">${esc(histError)}</p>`; return; }
    const q = histFiltro.trim().toLowerCase();
    const filas = q ? hist.filter((h) => (h.pregunta + " " + h.respuesta + " " + (h.modulo || "") + " " + (h.leccion || "")).toLowerCase().includes(q)) : hist;
    if (!filas.length) { lista.innerHTML = `<p class="tt-vacio">${hist.length ? "Nada coincide con tu búsqueda." : "Aún no le has hecho preguntas al tutor. Cuando le preguntes algo, quedará guardado aquí para que lo repases."}</p>`; return; }
    lista.innerHTML = filas.map((h) => `
      <details class="tt-hitem">
        <summary><b>${esc(h.pregunta)}</b><small>${esc(fechaCorta(h.fecha))}${h.leccion ? " · " + esc(h.leccion) : h.modulo ? " · " + esc(h.modulo) : ""}</small></summary>
        <div class="tt-hresp">${h.respuesta ? formato(h.respuesta) : "<p class='muted'>(Esta pregunta es de antes de que se guardaran las respuestas.)</p>"}</div>
        <button type="button" class="linkbtn" data-repasar="${esc(String(h.id))}">↻ Preguntar de nuevo sobre esto</button>
      </details>`).join("");
  }

  async function enviar(texto) {
    texto = String(texto || "").trim();
    if (!texto || ocupado) return;
    if (texto.length > 600) texto = texto.slice(0, 600);
    const historial = chat.filter((m) => m.rol !== "aviso").slice(-8);
    chat.push({ rol: "usuario", texto });
    $("#tutor-txt").value = ""; ajustarCaja();
    ocupado = true; pintar();
    try {
      const r = await App.Tutor.preguntar(texto, historial, prueba ? {} : { pantalla: ctx.pantalla, modulo: ctx.modulo, leccion: ctx.leccion });
      chat.push({ rol: "tutor", texto: r.respuesta });
      hist = null;                                                   // el historial se vuelve a pedir la próxima vez
      if (estado && r.restantes !== null && r.restantes !== undefined) estado.restantes = r.restantes;
    } catch (e) {
      chat.pop();                                                    // la pregunta no contó: se devuelve al cuadro de texto
      $("#tutor-txt").value = texto;
      requestAnimationFrame(ajustarCaja);
      chat.push({ rol: "aviso", texto: e && e.message ? e.message : "No se pudo hablar con el tutor." });
    } finally {
      ocupado = false; guardar(); pintar();
      $("#tutor-txt").focus({ preventScroll: true });
    }
  }

  /* ---------- Cuándo se ve el botón ---------- */
  function actualizarBoton() {
    const fab = $("#tutor-fab"); if (!fab) return;
    const permitido = usuario && usuario.rol === "estudiante" && vista === "student" && ctx.pantalla !== "exam" && estado && estado.configurado && estado.activo;
    fab.hidden = !permitido || abierto;
    if (!permitido && abierto && !prueba) App.TutorUI.cerrar();
  }

  App.TutorUI = {
    /** Llamar al cambiar de vista (app.js). */
    async vista(nombre, u) {
      construir();
      vista = nombre;
      if (u && (!usuario || usuario.id !== u.id)) { usuario = u; estado = null; prueba = false; }
      if (nombre === "student" && usuario && usuario.rol === "estudiante" && !estado) {
        try { estado = await App.Tutor.estado(); } catch (e) { estado = null; }
      }
      if (prueba && nombre !== "admin") { prueba = false; this.cerrar(); }
      actualizarBoton();
    },
    /** Dónde está el estudiante: { pantalla, modulo (id real), moduloTitulo, leccion (id), leccionTitulo } */
    contexto(c) {
      const antes = ctx.leccion + "|" + ctx.modulo + "|" + ctx.pantalla;
      ctx = c || {};
      if (ctx.pantalla === "exam" && abierto) this.cerrar();
      actualizarBoton();
      if (abierto && antes !== ctx.leccion + "|" + ctx.modulo + "|" + ctx.pantalla) pintar();
    },
    /** opciones.prueba: el docente lo prueba desde «Ajustes» (sin contexto ni límite). */
    async abrir(opciones) {
      construir();
      if (opciones && opciones.prueba) { prueba = true; usuario = App.Auth.current(); estado = { configurado: true, activo: true, restantes: null }; }
      cargar();
      if (!chat.length) chat = [{ rol: "tutor", texto: saludo() }];
      abierto = true;
      if (modo !== "chat") cambiarModo("chat");
      $("#tutor").hidden = false; $("#tutor").classList.toggle("prueba", prueba);
      requestAnimationFrame(() => $("#tutor").classList.add("on"));
      actualizarBoton(); pintar();
      if (!prueba && usuario && usuario.rol === "estudiante") {
        try { estado = await App.Tutor.estado(); pintar(); } catch (e) { /* sin conexión: se verá al preguntar */ }
      }
      setTimeout(() => { ajustarCaja(); $("#tutor-txt").focus({ preventScroll: true }); }, 60);
    },
    cerrar() {
      abierto = false;
      const c = $("#tutor"); if (!c) return;
      c.classList.remove("on");
      setTimeout(() => { if (!abierto) c.hidden = true; }, 220);
      if (prueba && vista !== "admin") prueba = false;
      actualizarBoton();
    },
    /** Al cerrar sesión: se olvida la conversación. */
    reset() {
      try { App.Storage.removeSessionPrefix(CLAVE); } catch (e) { /* sin acceso */ }
      chat = []; usuario = null; estado = null; ctx = {}; prueba = false; hist = null; histFiltro = "";
      this.cerrar();
      const fab = $("#tutor-fab"); if (fab) fab.hidden = true;
    },
    formato   // para las pruebas
  };
})(window.App);
