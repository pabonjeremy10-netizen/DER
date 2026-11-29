/* tema-inicial.js — Se carga en el <head> para aplicar el tema (claro/oscuro) y el idioma
   guardados ANTES de pintar la página, y así evitar un parpadeo. No depende de nada más. */
(function () {
  try {
    var raiz = document.documentElement;
    var tema = localStorage.getItem("taller.tema"), idioma = localStorage.getItem("taller.idioma");
    raiz.dataset.theme = tema === "light" ? "light" : "dark";
    raiz.lang = idioma === "en" ? "en" : "es";
  } catch (e) { /* sin almacenamiento: se queda en oscuro y español */ }
})();
