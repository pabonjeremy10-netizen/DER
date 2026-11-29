/* =====================================================================
   storage.js — Único lugar que toca sessionStorage.
   Ya NO se guardan datos del curso en el navegador: todo vive en la base
   de datos. Aquí solo queda el token de sesión y la conversación con el tutor
   (las dos se pierden al cerrar la pestaña).
   ===================================================================== */
(function (App) {
  "use strict";

  const parse = (raw, fallback) => {
    try { const v = JSON.parse(raw); return v ?? fallback; } catch { return fallback; }
  };

  App.Storage = {
    getSession: (key) => parse(sessionStorage.getItem(key), null),
    setSession: (key, value) => sessionStorage.setItem(key, JSON.stringify(value)),
    removeSession: (key) => sessionStorage.removeItem(key),
    removeSessionPrefix: (prefix) => Object.keys(sessionStorage).filter((k) => k.startsWith(prefix)).forEach((k) => sessionStorage.removeItem(k))
  };
})(window.App);
