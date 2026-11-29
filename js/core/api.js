/* =====================================================================
   api.js — Cliente HTTP del backend (fetch). TODA petición al servidor
   pasa por aquí: agrega el token, traduce errores a mensajes claros y
   avisa cuando la sesión venció.
   ===================================================================== */
(function (App) {
  "use strict";

  const { KEYS } = App.Config;
  const S = App.Storage;

  class ApiError extends Error {
    constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
  }

  let alVencerSesion = () => {};

  // opciones: { keepalive } para peticiones que deben salir aunque se cierre la página;
  //           { sinRedireccion } para no tratar un 401 como "sesión vencida" (p. ej. en el login).
  async function request(metodo, ruta, cuerpo, opciones = {}) {
    const headers = {};
    if (cuerpo !== undefined) headers["Content-Type"] = "application/json";
    const token = S.getSession(KEYS.token);
    if (token) headers.Authorization = "Bearer " + token;

    let res;
    try {
      res = await fetch(App.Config.API_URL + ruta, {
        method: metodo, headers, keepalive: !!opciones.keepalive,
        body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
      });
    } catch {
      throw new ApiError(0, "No se pudo conectar con el servidor. Revisa que el backend esté encendido (npm start).");
    }
    let datos = null;
    try { datos = await res.json(); } catch { /* sin cuerpo */ }
    if (!res.ok) {
      const mensaje = (datos && datos.error) || "Ocurrió un error (" + res.status + ").";
      if (res.status === 401 && token && !opciones.sinRedireccion) alVencerSesion(mensaje);
      throw new ApiError(res.status, mensaje);
    }
    return datos;
  }

  App.Api = {
    ApiError, request,
    get: (ruta) => request("GET", ruta),
    post: (ruta, cuerpo, opc) => request("POST", ruta, cuerpo === undefined ? {} : cuerpo, opc),
    put: (ruta, cuerpo) => request("PUT", ruta, cuerpo),
    patch: (ruta, cuerpo, opc) => request("PATCH", ruta, cuerpo, opc),
    del: (ruta) => request("DELETE", ruta),
    setToken: (t) => S.setSession(KEYS.token, t),
    clearToken: () => S.removeSession(KEYS.token),
    hasToken: () => !!S.getSession(KEYS.token),
    token: () => S.getSession(KEYS.token),
    onSesionVencida: (fn) => { alVencerSesion = fn; }
  };
})(window.App);
