/* =====================================================================
   guides.js — Guías de mecánica y taller. Viven en la base de datos:
   el docente las edita (texto, enlaces, video e imagen) y todos las leen.
   ===================================================================== */
(function (App) {
  "use strict";
  App.Guias = {
    listar: async () => (await App.Api.get("/guias")).guias,
    crear: (g) => App.Api.post("/guias", g),
    actualizar: (id, g) => App.Api.put("/guias/" + id, g),
    eliminar: (id) => App.Api.del("/guias/" + id),
    ordenar: async (ids) => (await App.Api.put("/guias-orden", { ids })).guias
  };
})(window.App);
