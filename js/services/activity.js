/* =====================================================================
   activity.js — Historial del simulador y reportes de uso (en el servidor).
   La duración la calcula el servidor con sus propias fechas.
   ===================================================================== */
(function (App) {
  "use strict";

  App.Activity = {
    // Registra el inicio de una sesión y devuelve su id (o null si no se pudo; no es crítico).
    async start(modo) {
      try { return (await App.Api.post("/simulador/sesiones", { modo: modo || "practica" })).id; } catch { return null; }
    },

    // Cierra la sesión. keepalive hace que la petición salga aunque se cierre la pestaña.
    end(id) {
      if (id == null) return;
      App.Api.patch("/simulador/sesiones/" + id + "/fin", undefined, { keepalive: true, sinRedireccion: true }).catch(() => {});
    },

    // Mis sesiones (estudiante)
    mine: () => App.Api.get("/simulador/sesiones/mias"),

    // Uso por estudiante (docente/administrador): [{ id, nombre, correo, activo, cantidad, segundos, ultima }]
    usage: () => App.Api.get("/reportes/uso")
  };
})(window.App);
