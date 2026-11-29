/* =====================================================================
   cases.js — Casos de cliente (evaluación práctica de diagnóstico).
   Las definiciones y la rúbrica viven en simulador/casos/casos.js (window.CASOS);
   el SERVIDOR elige la falla al azar y califica el resultado.
   ===================================================================== */
(function (App) {
  "use strict";

  App.Cases = {
    all: () => (window.CASOS ? window.CASOS.lista() : []),
    byId: (id) => (window.CASOS ? window.CASOS.obtener(id) : null),

    // El servidor abre la sesión, elige la falla y empieza a medir el tiempo. Devuelve { sesion, falla }.
    start: (id) => App.Api.post("/diagnostico/" + encodeURIComponent(id) + "/iniciar"),

    // Envía el registro de acciones; el servidor lo valida y lo califica con la rúbrica.
    send: (token, acciones) => App.Api.post("/diagnostico/sesiones/" + encodeURIComponent(token) + "/resultado", { acciones }),

    nota: (n) => (n === null || n === undefined ? "—" : Number(n).toFixed(1).replace(".", ","))
  };
})(window.App);
