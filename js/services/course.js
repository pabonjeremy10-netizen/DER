/* =====================================================================
   course.js — Contenido del curso descargado del servidor (módulos,
   lecciones, actividades). Los módulos se identifican en pantalla por su
   posición (1, 2, 3…); el id real de la base queda en dbId.
   El personal también recibe los módulos en borrador (publicado = false).
   ===================================================================== */
(function (App) {
  "use strict";

  let data = null;

  App.Course = {
    async load() {
      data = await App.Api.get("/curso");
      data.modulos.forEach((m, i) => { m.dbId = m.id; m.id = i + 1; m.nivel = m.nivelEtiqueta; });
      return data;
    },
    clear() { data = null; },
    modules: () => (data ? data.modulos : []),
    published: () => (data ? data.modulos.filter((m) => m.publicado !== false) : []),
    hasChallenge: (id) => { const m = App.Course.module(id); return !!m && m.tieneDesafio !== false; },
    module: (id) => (data && data.modulos.find((m) => m.id === id)) || null,
    lessonsOf: (id) => (App.Course.module(id) || { lecciones: [] }).lecciones,
    activitiesOf: (id) => (App.Course.module(id) || { actividades: [] }).actividades,
    dbId: (id) => (App.Course.module(id) || {}).dbId,
    ordenDe: (dbId) => ((data && data.modulos.find((m) => m.dbId === dbId)) || {}).id,
    umbral: () => (data ? data.umbral : 70),
    setUmbralLocal: (v) => { if (data) data.umbral = v; }
  };
})(window.App);
