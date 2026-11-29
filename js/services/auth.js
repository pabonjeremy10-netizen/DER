/* =====================================================================
   auth.js — Inicio de sesión (contra el servidor), sesión y permisos de interfaz.
   La seguridad real vive en el backend: aquí solo se decide qué mostrar.
   ===================================================================== */
(function (App) {
  "use strict";

  let user = null;   // usuario con sesión (lo confirma el servidor)

  const isStaff = (u) => u.rol === "admin" || u.rol === "docente";

  // Permisos para mostrar u ocultar pantallas. El servidor vuelve a comprobarlos en cada petición.
  const PERMISOS = {
    admin: ["progreso.ver", "reportes.ver", "banco.ver", "banco.editar", "contenido.editar", "ajustes.editar", "usuarios.gestionar"],
    docente: ["progreso.ver", "reportes.ver", "banco.ver", "banco.editar", "contenido.editar", "ajustes.editar", "usuarios.gestionar"]
  };

  const RULES = {
    student: (u) => u.rol === "estudiante",
    admin: isStaff,
    simulator: () => true
  };

  App.Auth = {
    isStaff,
    can: (u, permiso) => !!u && (PERMISOS[u.rol] || []).includes(permiso),
    canAccess: (u, view) => !!u && !!RULES[view] && RULES[view](u),
    homeFor: (u) => (isStaff(u) ? "admin" : "student"),
    current: () => user,

    // rolSeleccionado: "estudiante" | "docente" | "admin". Devuelve { ok:true, user } o { ok:false, error }
    async login(correo, clave, rolSeleccionado) {
      correo = (correo || "").trim().toLowerCase();
      if (!correo || !clave) return { ok: false, error: "Escribe tu correo y tu contraseña." };
      if (!App.Utils.isEmail(correo)) return { ok: false, error: "El correo no es válido. Ejemplo: nombre@colegio.edu.co" };
      try {
        const r = await App.Api.request("POST", "/auth/login", { correo, clave, rol: rolSeleccionado }, { sinRedireccion: true });
        App.Api.setToken(r.token);
        user = r.usuario;
        return { ok: true, user };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },

    // Entrar con Google: credencial = el "ID token" que entrega el botón de Google.
    // registro (opcional): { tipo: "estudiante" | "docente", solicitud } cuando viene de «Crear cuenta».
    async conGoogle(credencial, registro) {
      try {
        const r = await App.Api.request("POST", "/auth/google", Object.assign({ credencial }, registro || {}), { sinRedireccion: true });
        if (r.pendiente) return { ok: true, pendiente: true, nombre: r.nombre, correo: r.correo };   // docente: espera al administrador
        App.Api.setToken(r.token);
        user = r.usuario;
        return { ok: true, user, nueva: !!r.nueva };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
    proveedores: () => App.Api.request("GET", "/auth/proveedores", undefined, { sinRedireccion: true }).catch(() => ({})),

    // Al abrir la página: si hay un token, el servidor confirma que sigue siendo válido.
    // Devuelve el usuario o null. Lanza el error solo si no hay conexión con el servidor.
    async restore() {
      if (!App.Api.hasToken()) return null;
      try {
        user = (await App.Api.request("GET", "/auth/me", undefined, { sinRedireccion: true })).usuario;
        return user;
      } catch (e) {
        if (e.estado === 0) throw e;
        App.Api.clearToken(); user = null;
        return null;
      }
    },

    // Crear cuenta por cuenta propia.
    //  · estudiante: deja la sesión iniciada → { ok, user }
    //  · docente: queda como solicitud para el administrador → { ok, pendiente: true, nombre, correo } (sin sesión)
    async register({ tipo, nombre, correo, clave, pregunta, respuesta, solicitud }) {
      try {
        const cuerpo = { tipo: tipo || "estudiante", nombre, correo, clave, pregunta, respuesta };
        if (tipo === "docente") cuerpo.solicitud = solicitud;
        const r = await App.Api.request("POST", "/auth/registro", cuerpo, { sinRedireccion: true });
        if (r.pendiente) return { ok: true, pendiente: true, nombre: r.nombre, correo: r.correo };
        App.Api.setToken(r.token);
        user = r.usuario;
        return { ok: true, user };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    // Recuperar contraseña: 1) qué pregunta tiene la cuenta  2) respuesta + contraseña nueva.
    async recoveryQuestion(correo) {
      try { return { ok: true, pregunta: (await App.Api.request("POST", "/auth/recuperar/pregunta", { correo }, { sinRedireccion: true })).pregunta }; }
      catch (e) { return { ok: false, error: e.message }; }
    },
    async recover({ correo, respuesta, claveNueva }) {
      try { await App.Api.request("POST", "/auth/recuperar", { correo, respuesta, claveNueva }, { sinRedireccion: true }); return { ok: true }; }
      catch (e) { return { ok: false, error: e.message }; }
    },

    // Mi cuenta: pregunta de seguridad actual y cambios (contraseña y/o pregunta).
    async account() { return App.Api.get("/cuenta"); },
    async updateAccount(datos) {
      try { await App.Api.put("/cuenta", datos); return { ok: true }; }
      catch (e) { return { ok: false, error: e.message }; }
    },

    logout() { App.Api.clearToken(); user = null; }
  };
})(window.App);
