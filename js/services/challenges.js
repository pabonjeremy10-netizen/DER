/* =====================================================================
   challenges.js — Desafíos prácticos. Las definiciones (pasos, pistas,
   piezas) viven en simulador/desafios/ y las usa el simulador; el
   resultado lo verifica el servidor.
   ===================================================================== */
(function (App) {
  "use strict";

  App.Challenges = {
    forModule: (mod) => (window.DESAFIOS && window.DESAFIOS.delModulo(mod)) || null,
    byId: (id) => (window.DESAFIOS && window.DESAFIOS.obtener(id)) || null,
    all: () => (window.DESAFIOS ? window.DESAFIOS.todos() : []),

    // El servidor abre la sesión y empieza a medir el tiempo. Devuelve el token de la sesión.
    async start(codigo) { return (await App.Api.post("/desafios/" + encodeURIComponent(codigo) + "/iniciar")).sesion; },

    // Envía el registro de acciones; el servidor decide si el desafío queda superado.
    send: (token, acciones) => App.Api.post("/desafios/sesiones/" + encodeURIComponent(token) + "/resultado", { acciones })
  };
})(window.App);
