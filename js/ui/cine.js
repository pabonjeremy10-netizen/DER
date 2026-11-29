/* =====================================================================
   cine.js — Videos de la portada y del acceso.
   · Portada: video de la Pulsar NS200 en bucle (con botón de pausa).
   · «Cómo funciona»: tres clips cortos del simulador (despiece, rayos X y
     frenos); solo se reproducen mientras están en pantalla.
   · Acceso: tomas reales de pilotos. El tablero (tacómetro, barra de rpm,
     velocidad, marcha e inclinación) sigue cada momento del video con
     valores aproximados (assets/cine/acceso.json).
   Si un video no está o el usuario prefiere menos movimiento, la pantalla
   queda con su imagen fija, sin errores.
   ===================================================================== */
(function (App) {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const CARPETA = "assets/cine/";
  const enJsdom = () => /jsdom/i.test(navigator.userAgent);
  const pocoMovimiento = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t = (k, es) => (App.I18n ? App.I18n.t(k, es) : es);

  /* ---------------- Portada ---------------- */
  let pVideo = null, pIniciada = false;

  function pausaBoton(pausado) {
    const b = $("#cine-pausa"); if (!b) return;
    b.textContent = pausado ? "▶" : "❚❚";
    b.setAttribute("aria-label", pausado ? t("cine.reproducir", "Reproducir video") : t("cine.pausar", "Pausar video"));
    b.title = pausado ? t("cine.reproducir", "Reproducir") : t("cine.pausar", "Pausar");
  }

  // clips de «Cómo funciona»: se cargan y reproducen solo cuando se ven
  let observador = null;
  function clipsMetodo() {
    const videos = document.querySelectorAll(".metodo video[data-src]");
    if (!videos.length || enJsdom() || observador || !("IntersectionObserver" in window)) return;
    observador = new IntersectionObserver((entradas) => {
      entradas.forEach(({ target: v, isIntersecting }) => {
        if (isIntersecting) {
          if (!v.getAttribute("src")) { v.src = v.dataset.src; v.load(); }
          if (!pocoMovimiento()) v.play().catch(() => {});
        } else v.pause();
      });
    }, { threshold: 0.35 });
    videos.forEach((v) => observador.observe(v));
  }

  const portada = {
    iniciar() {
      const cine = $("#cine"); pVideo = $("#intro-video");
      if (!cine || !pVideo) return;
      clipsMetodo();
      if (enJsdom()) return;
      if (!pIniciada) {
        pIniciada = true;
        pVideo.poster = CARPETA + "portada.jpg";
        pVideo.loop = true;
        pVideo.addEventListener("loadeddata", () => cine.classList.add("con-video"));
        pVideo.addEventListener("error", () => cine.classList.add("sin-video"));
        pVideo.src = CARPETA + "portada.mp4";
        pVideo.load();
        $("#cine-pausa").addEventListener("click", () => {
          if (pVideo.paused) { pVideo.play().catch(() => {}); pausaBoton(false); } else { pVideo.pause(); pausaBoton(true); }
        });
      }
      if (pocoMovimiento()) { pausaBoton(true); cine.classList.add("con-video"); }   // solo la imagen fija; el usuario decide si lo reproduce
      else { pVideo.play().catch(() => pausaBoton(true)); pausaBoton(false); }
    },
    detener() {
      try { pVideo && pVideo.pause(); } catch (e) { /* sin video */ }
      document.querySelectorAll(".metodo video").forEach((v) => v.pause());
    }
  };

  /* ---------------- Acceso: tablero del piloto ---------------- */
  const SEG = 20;                     // segmentos de la barra de rpm
  let rVideo = null, rRaf = 0, rTel = null, rIniciada = false, rQuiere = false, marchaAnt = null;

  function armarTablero() {
    const barra = $("#hud-rpm");
    if (!barra || barra.childElementCount) return;
    for (let i = 0; i < SEG; i++) {
      const s = document.createElement("i");
      s.className = i >= SEG - 3 ? "rojo" : i >= SEG - 7 ? "ambar" : "";
      barra.appendChild(s);
    }
  }
  function bucleR() {
    rRaf = requestAnimationFrame(bucleR);
    if (!rVideo || !rTel || rVideo.readyState < 2) return;
    const n = rTel.cuadros.length, i = Math.min(n - 1, Math.floor(rVideo.currentTime * rTel.fps)) % n;
    const [kmh, rpm, marcha, incl] = rTel.cuadros[i];
    const hud = $("#hud");
    $("#hud-kmh").textContent = kmh;
    $("#hud-incl").textContent = Math.abs(incl) + "°";
    const ico = $("#hud-incl-ico"); if (ico) ico.style.transform = `rotate(${incl}deg)`;
    // barra de rpm: segmentos encendidos y luz de cambio cerca del corte
    const encendidos = Math.round(Math.min(1, rpm / 11000) * SEG);
    document.querySelectorAll("#hud-rpm i").forEach((s, k) => s.classList.toggle("on", k < encendidos));
    hud.classList.toggle("corte", rpm > 9300);
    hud.classList.toggle("veloz", kmh >= 90);
    hud.classList.toggle("tumbado", Math.abs(incl) >= 35);
    hud.style.setProperty("--intensidad", Math.min(1, kmh / 130).toFixed(3));
    if (marcha !== marchaAnt) {
      $("#hud-marcha").textContent = marcha;
      const caja = $("#hud-marcha-box");
      if (caja && marchaAnt !== null) { caja.classList.remove("cambio"); void caja.offsetWidth; caja.classList.add("cambio"); }
      marchaAnt = marcha;
    }
    if (App.Gauge && App.Gauge.seguir) App.Gauge.seguir(rpm / 12000);
  }
  function aplicarR() {
    const vista = $("#view-login");
    const debe = rQuiere && rVideo && !document.hidden && !(App.Views.Intro && App.Views.Intro.isOpen && App.Views.Intro.isOpen());
    if (!rVideo) return;
    if (debe && !pocoMovimiento()) { rVideo.play().catch(() => {}); cancelAnimationFrame(rRaf); bucleR(); }
    else { try { rVideo.pause(); } catch (e) { /* nada */ } cancelAnimationFrame(rRaf); rRaf = 0; }
    if (vista) vista.classList.toggle("en-marcha", !!debe);
  }
  const ruta = {
    /** La vista de acceso se mostró (true) o se ocultó (false) */
    activa(si) {
      rQuiere = si;
      if (si && !rIniciada && !enJsdom()) {
        rVideo = $("#login-video");
        if (!rVideo) return;
        rIniciada = true;
        armarTablero();
        const vista = $("#view-login");
        rVideo.poster = CARPETA + "acceso.jpg";
        rVideo.addEventListener("loadeddata", () => { vista.classList.add("con-video"); aplicarR(); });
        rVideo.addEventListener("error", () => vista.classList.remove("con-video"));
        rVideo.src = CARPETA + "acceso.mp4"; rVideo.load();
        fetch(CARPETA + "acceso.json").then((r) => (r.ok ? r.json() : null)).then((d) => { rTel = d; }).catch(() => {});
      }
      aplicarR();
    },
    refrescar: aplicarR
  };
  document.addEventListener("visibilitychange", () => {
    aplicarR();
    if (pVideo && pIniciada && !document.hidden && !pocoMovimiento() && App.Views.Intro && App.Views.Intro.isOpen && App.Views.Intro.isOpen()) pVideo.play().catch(() => {});
  });
  if (App.I18n && App.I18n.onChange) App.I18n.onChange(() => pausaBoton(pVideo ? pVideo.paused : false));

  App.Cine = { portada, ruta };
})(window.App);
