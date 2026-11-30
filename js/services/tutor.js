/* =====================================================================
   tutor.js (servicio) — Habla con el tutor del taller a través de NUESTRO
   servidor. La clave de Gemini nunca llega al navegador.
   ===================================================================== */
(function (App) {
  "use strict";

  App.Tutor = {
    // { configurado, activo, limite, restantes }
    estado: () => App.Api.get("/tutor/estado"),

    // mensaje: la pregunta · historial: [{ rol: "usuario"|"tutor", texto }] · contexto: { pantalla, modulo, leccion }
    // Devuelve { respuesta, restantes }. Si el servidor no deja (evaluación abierta, límite…), lanza un error con el motivo.
    preguntar: (mensaje, historial, contexto) => App.Api.post("/tutor/preguntar", { mensaje, historial, contexto }),

    // Mis preguntas anteriores con su respuesta: [{ id, pregunta, respuesta, fecha, modulo, leccion }]
    historial: () => App.Api.get("/tutor/historial"),

    // Docente: dudas recientes de los estudiantes
    dudas: () => App.Api.get("/tutor/dudas"),

    async guardarAjustes({ activo, limite }) {
      try { return { ok: true, ...(await App.Api.put("/ajustes/tutor", { activo, limite })) }; }
      catch (e) { return { ok: false, error: e.message }; }
    },

    // Administrador: guardar la clave de Gemini en la plataforma (se prueba antes y se guarda cifrada)
    async guardarClave(clave) {
      try { return { ok: true, ...(await App.Api.put("/ajustes/tutor/clave", { clave })) }; }
      catch (e) { return { ok: false, error: e.message }; }
    },
    // Administrador: volver a usar la clave del servidor (.env)
    async quitarClave() {
      try { return { ok: true, ...(await App.Api.del("/ajustes/tutor/clave")) }; }
      catch (e) { return { ok: false, error: e.message }; }
    },
    // Docente o administrador: ¿la clave que se usa hoy funciona? → { ok, mensaje | motivo }
    async diagnostico() {
      try { return await App.Api.post("/ajustes/tutor/diagnostico", {}); }
      catch (e) { return { ok: false, motivo: e.message }; }
    }
  };
})(window.App);
