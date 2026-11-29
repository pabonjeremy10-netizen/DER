/* =====================================================================
   motion.js — Animaciones de la interfaz con anime.js v4.
   Todo es opcional: si la librería no cargó o la persona pidió "reducir
   movimiento" en su sistema, las funciones no hacen nada y la plataforma
   funciona igual. Ninguna vista debe depender de una animación.
   ===================================================================== */
(function (App) {
  "use strict";

  const reducir = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let A = null;   // window.anime cuando esté disponible

  // La librería se carga aparte para que la página nunca espere por ella.
  // Mientras llega, los bloques que van a "entrar" esperan ocultos (clase motion-wait, ver login.css).
  const raizDoc = document.documentElement;
  const soltar = () => raizDoc.classList.remove("motion-wait");
  if (!reducir) { raizDoc.classList.add("motion-wait"); setTimeout(soltar, 1500); }
  const lista = new Promise((resolve) => {
    if (reducir || !document.head) return resolve(false);
    const s = document.createElement("script");
    s.src = "js/vendor/animejs/anime.umd.min.js";
    s.onload = () => { A = window.anime && window.anime.animate ? window.anime : null; resolve(!!A); };
    s.onerror = () => { soltar(); resolve(false); };
    document.head.appendChild(s);
  });

  const seguro = (fn) => (...args) => { if (!A) return null; try { return fn(...args); } catch (e) { return null; } };
  const todos = (raiz, sel) => [...raiz.querySelectorAll(sel)];

  const Motion = {
    ready: lista,
    on: () => !!A,

    /** Anima un valor numérico (sirve para la aguja del tacómetro o contadores). */
    value: seguro((desde, hasta, opciones, alCambiar) => {
      const o = { v: desde };
      return A.animate(o, Object.assign({ v: hasta, duration: 600, ease: "outCubic", onUpdate: () => alCambiar(o.v) }, opciones));
    }),

    /** Entrada escalonada de los bloques de una pantalla + barras de progreso que se llenan. */
    enter: seguro((raiz) => {
      const bloques = todos(raiz, ".welcome, .mcard, .panel, .stat, .banner, .score, .course-head, .back");
      if (bloques.length) A.animate(bloques.slice(0, 14), { opacity: [0, 1], y: [18, 0], duration: 520, ease: "outCubic", delay: A.stagger(55) });
      todos(raiz, ".pbar i").forEach((b) => {
        const fin = b.style.width;
        if (fin && fin !== "0%") A.animate(b, { width: ["0%", fin], duration: 900, ease: "outExpo", delay: 250 });
      });
      const filas = todos(raiz, ".olist li, .opts .opt, .rqs li");
      if (filas.length) A.animate(filas.slice(0, 24), { opacity: [0, 1], x: [-12, 0], duration: 380, ease: "outCubic", delay: A.stagger(28, { start: 180 }) });
      const logro = raiz.querySelector(".banner.ok, .score.ok, .todo.ok");
      if (logro && raiz.querySelector(".banner.ok, .score.ok")) Motion.burst(logro);
    }),

    /** Panel lateral del constructor: entra desde la derecha. */
    drawer: seguro((el) => A.animate(el, { x: [60, 0], opacity: [0, 1], duration: 360, ease: "outExpo" })),

    /** Aparición de la ventana emergente. */
    enterModal: seguro((el) => A.animate(el, { opacity: [0, 1], y: [24, 0], scale: [0.96, 1], duration: 380, ease: "outBack(1.6)" })),

    /** Cambio de vista: aparece con un fundido corto. */
    view: seguro((el) => A.animate(el, { opacity: [0, 1], duration: 320, ease: "outQuad" })),

    /** Desliza un bloque al cambiar de paso (dir 1 = hacia adelante, -1 = hacia atrás). */
    slide: seguro((el, dir) => { if (el) A.animate(el, { opacity: [0.35, 1], x: [24 * (dir || 1), 0], duration: 260, ease: "outCubic" }); }),

    /** Felicitación final del curso: el título cae letra por letra y salen chispas varias veces. */
    graduate: seguro((el) => {
      const titulo = el.querySelector(".grad-title");
      if (titulo) { Motion.letters(titulo); A.animate(titulo.querySelectorAll(".ch"), { opacity: [0, 1], y: [-80, 0], rotate: [-25, 0], duration: 900, ease: "outBounce", delay: A.stagger(60, { start: 250 }) }); }
      A.animate(el.querySelectorAll(".grad-icon"), { scale: [0, 1], rotate: [-30, 0], duration: 1100, ease: "outElastic(1, .5)" });
      A.animate(el.querySelectorAll(".grad-sub, .grad-text, .grad-notas li, .cta-row"), { opacity: [0, 1], y: [16, 0], duration: 600, ease: "outCubic", delay: A.stagger(90, { start: 800 }) });
      [600, 1300, 2100].forEach((t) => setTimeout(() => { if (el.isConnected) Motion.burst(titulo || el); }, t));
    }),

    /** Sacudida para un error (formulario rechazado). */
    shake: seguro((el) => A.animate(el, { x: [0, -12, 11, -8, 6, -3, 0], duration: 460, ease: "outQuad" })),

    /** Chispas de celebración que salen de un elemento (módulo o evaluación superados). */
    burst: seguro((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + Math.min(r.width / 2, 160), cy = r.top + r.height / 2;
      const colores = ["#ff4d4f", "#ffb020", "#3ecf95", "#ffffff"];
      for (let i = 0; i < 26; i++) {
        const s = document.createElement("i");
        s.className = "spark";
        s.style.cssText = `left:${cx}px;top:${cy}px;background:${colores[i % colores.length]}`;
        document.body.appendChild(s);
        const ang = Math.random() * Math.PI * 2, d = 70 + Math.random() * 150;
        A.animate(s, {
          x: Math.cos(ang) * d, y: Math.sin(ang) * d - 30, rotate: Math.random() * 540, scale: [1, 0], opacity: [1, 0],
          duration: 900 + Math.random() * 500, ease: "outExpo", delay: 200, onComplete: () => s.remove()
        });
      }
    }),

    /** Entrada de la pantalla de acceso: tacómetro y tarjeta. "espera" (ms) la retrasa, p. ej. mientras sube la portada. */
    loginIntro: seguro((raiz, espera) => {
      const e = espera || 0;
      A.animate(todos(raiz, ".gauge-box"), { opacity: [0, 1], scale: [0.8, 1], rotate: [-20, 0], duration: 900, ease: "outExpo", delay: e });
      A.animate(todos(raiz, "#login-card"), { opacity: [0, 1], x: [40, 0], duration: 700, ease: "outExpo", delay: e + 120 });
      const panel = "#login-card [data-panel]:not([hidden]) ";
      A.animate(todos(raiz, panel + "h1 .ch"), { opacity: [0, 1], y: [22, 0], duration: 500, ease: "outBack(2)", delay: A.stagger(28, { start: e + 260 }) });
      A.animate(todos(raiz, panel + ".roles label, " + panel + ".field, " + panel + ".btn.primary, " + panel + ".card-links"), { opacity: [0, 1], y: [14, 0], duration: 450, ease: "outCubic", delay: A.stagger(70, { start: e + 380 }) });
    }),

    /** Cambio de panel dentro de la tarjeta de acceso (entrar / crear cuenta / recuperar). */
    panel: seguro((el) => {
      A.animate(todos(el, "h1 .ch"), { opacity: [0, 1], y: [20, 0], duration: 450, ease: "outBack(2)", delay: A.stagger(22) });
      A.animate(todos(el, ".roles, .field, .hint, .btn.primary, .card-links"), { opacity: [0, 1], x: [18, 0], duration: 380, ease: "outCubic", delay: A.stagger(45, { start: 80 }) });
    }),

    /** Entrada de la portada: las letras del título caen una a una y el motor aparece. */
    introEnter: seguro((raiz) => {
      requestAnimationFrame(soltar);
      // DER: primero aparecen las iniciales (D, E, R) y luego cada palabra se despliega desde su letra.
      const iniciales = todos(raiz, "h1 .w .ch:first-child"), resto = todos(raiz, "h1 .w .ch:not(:first-child)");
      A.animate(iniciales, { opacity: [0, 1], scale: [2.4, 1], y: [30, 0], duration: 750, ease: "outExpo", delay: A.stagger(230, { start: 150 }) });
      A.animate(resto, { opacity: [0, 1], x: [-46, 0], duration: 620, ease: "outExpo", delay: A.stagger(24, { start: 1050 }) });
      A.animate(todos(raiz, ".intro-hero [data-in]"), { opacity: [0, 1], y: [18, 0], duration: 650, ease: "outExpo", delay: A.stagger(130, { start: 650 }) });
      A.animate(todos(raiz, ".cine-pausa, .cine-credito"), { opacity: [0, 1], duration: 900, ease: "outExpo", delay: A.stagger(160, { start: 1600 }) });
      // Las secciones de abajo aparecen cuando entran en pantalla.
      if (!("IntersectionObserver" in window) || raiz.dataset.revelado) return;
      raiz.dataset.revelado = "1";
      const piezas = todos(raiz, "[data-rev], .intro-section h2 .ch");
      piezas.forEach((p) => { p.style.opacity = "0"; });
      const visto = new IntersectionObserver((entradas) => {
        const nuevas = entradas.filter((e) => e.isIntersecting).map((e) => e.target);
        if (!nuevas.length) return;
        nuevas.forEach((n) => visto.unobserve(n));
        const letras = nuevas.filter((n) => n.classList.contains("ch")), bloques = nuevas.filter((n) => !n.classList.contains("ch"));
        if (letras.length) A.animate(letras, { opacity: [0, 1], y: [34, 0], duration: 600, ease: "outBack(1.8)", delay: A.stagger(22) });
        if (bloques.length) A.animate(bloques, { opacity: [0, 1], y: [34, 0], duration: 700, ease: "outExpo", delay: A.stagger(90) });
      }, { root: raiz, threshold: 0.2 });
      piezas.forEach((p) => visto.observe(p));
    }),

    /** Retira una capa hacia arriba, como una persiana. Devuelve una promesa. */
    curtain(el) {
      return new Promise((resolve) => {
        if (!A) return resolve();
        try { A.animate(el, { y: ["0%", "-100%"], duration: 650, ease: "inOutExpo", onComplete: resolve }); setTimeout(resolve, 900); }
        catch (e) { resolve(); }
      });
    },

    /** Parte un título en letras para que cada una salte al pasarle el cursor (el salto es CSS: .ch.hop). */
    letters(el) {
      if (el.dataset.partido) return;
      el.dataset.partido = "1";
      el.setAttribute("aria-label", el.textContent.trim().replace(/\s+/g, " "));
      const partir = (nodo) => {
        [...nodo.childNodes].forEach((n) => {
          if (n.nodeType === 1) return partir(n);
          if (n.nodeType !== 3) return;
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((trozo) => {
            if (!trozo) return;
            if (/^\s+$/.test(trozo)) return frag.appendChild(document.createTextNode(" "));
            const palabra = document.createElement("span"); palabra.className = "w"; palabra.setAttribute("aria-hidden", "true");
            [...trozo].forEach((c) => { const l = document.createElement("span"); l.className = "ch"; l.textContent = c; palabra.appendChild(l); });
            frag.appendChild(palabra);
          });
          n.replaceWith(frag);
        });
      };
      partir(el);
      if (reducir) return;
      el.addEventListener("pointerover", (e) => { const l = e.target.closest && e.target.closest(".ch"); if (l) l.classList.add("hop"); });
      el.addEventListener("animationend", (e) => { if (e.target.classList) e.target.classList.remove("hop"); });
    }
  };

  // Onda al pulsar un botón (solo con CSS; no necesita la librería).
  if (!reducir) document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest && e.target.closest(".btn");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), t = Math.max(r.width, r.height) * 2.2;
    const o = document.createElement("span");
    o.className = "ripple";
    o.style.cssText = `width:${t}px;height:${t}px;left:${e.clientX - r.left - t / 2}px;top:${e.clientY - r.top - t / 2}px`;
    b.appendChild(o);
    o.addEventListener("animationend", () => o.remove());
  });

  App.Motion = Motion;
})(window.App);
