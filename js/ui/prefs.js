/* =====================================================================
   prefs.js — Preferencias de la persona: tema (claro/oscuro) e idioma (ES/EN).
   Se guardan en el navegador y se aplican al abrir (ver core/tema-inicial.js).
   ===================================================================== */
(function (App) {
  "use strict";

  const raiz = document.documentElement;
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };

  App.Prefs = {
    theme: () => (raiz.dataset.theme === "light" ? "light" : "dark"),
    setTheme(tema) {
      raiz.dataset.theme = tema === "light" ? "light" : "dark";
      guardar("taller.tema", raiz.dataset.theme);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", raiz.dataset.theme === "light" ? "#f3f2ee" : "#141414");
      if (App.Engine) App.Engine.redraw();
    },
    init() {
      const tema = document.getElementById("pref-tema"), idioma = document.getElementById("pref-idioma");
      if (!tema || !idioma) return;
      if (!raiz.dataset.theme) raiz.dataset.theme = "dark";
      tema.addEventListener("click", () => this.setTheme(this.theme() === "light" ? "dark" : "light"));
      const rotular = () => idioma.setAttribute("aria-label", App.I18n.lang() === "en" ? "Cambiar a español" : "Switch to English");
      idioma.addEventListener("click", () => { App.I18n.set(App.I18n.lang() === "en" ? "es" : "en"); rotular(); });
      rotular();
    }
  };
})(window.App);
