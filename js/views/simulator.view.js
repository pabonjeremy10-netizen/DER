/* =====================================================================
   simulator.view.js — Contenedor del simulador 3D (iframe).
   Modos:  práctica libre  |  desafío del curso (?modo=desafio&id=…).
   - Registra la sesión en el servidor (la duración la mide el servidor).
   - En un desafío, el servidor abre una sesión al entrar; al terminar, el
     simulador envía su registro de acciones y el SERVIDOR decide si se superó.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $ } = App.Utils;
  let practiceId = null;   // sesión del historial abierta en el servidor
  let cur = null;          // sesión abierta: { user, modo, mod, ret, token }
  let pending = null;      // envío del resultado en curso (promesa)
  let lastResult = null;   // respuesta del servidor al último resultado
  let onLeave = () => {};

  function endPractice() {
    if (practiceId === null) return;
    App.Activity.end(practiceId);
    practiceId = null;
  }

  function onMessage(e) {
    if (!cur || e.source !== $("#sim-frame").contentWindow) return;
    const d = e.data || {};
    if (d.tipo === "desafio-resultado") {
      // El personal solo prueba el desafío: no se registra nada.
      if (cur.modo === "desafio" && !App.Auth.isStaff(cur.user) && cur.token)
        pending = App.Progress.recordChallenge(cur.token, d.acciones).then((r) => { lastResult = r; return r; });
    } else if (d.tipo === "desafio-salir") {
      onLeave();
    }
  }

  App.Views.Simulator = {
    // onBack() lo define el enrutador (app.js)
    init(onBack) {
      onLeave = onBack;
      $("#sim-back").addEventListener("click", onBack);
      window.addEventListener("message", onMessage);
      window.addEventListener("pagehide", endPractice); // si cierran la pestaña
    },

    // opts: { modo: "practica" | "desafio", id, mod, ret }. Devuelve false si no se puede abrir.
    async open(user, opts) {
      opts = opts || {};
      const staff = App.Auth.isStaff(user);
      const frame = $("#sim-frame");
      let src, token = null, modoSesion = "practica";
      if (opts.modo === "desafio") {
        const def = App.Challenges.byId(opts.id);
        if (!def) return false;
        if (!staff) {
          if (!App.Progress.canChallenge(user.id, def.modulo).ok) return false;
          try { token = await App.Challenges.start(def.id); }      // el servidor abre la sesión y mide el tiempo
          catch (e) { App.UI.toast(e.message, "bad"); return false; }
        }
        modoSesion = "desafio";
        cur = { user, modo: "desafio", mod: def.modulo, ret: opts.ret, token };
        src = App.Config.SIMULATOR_URL + "?modo=desafio&id=" + encodeURIComponent(def.id) + "&t=" + Date.now();   // t fuerza una moto limpia
        $("#sim-mode").textContent = staff ? "Desafío " + def.modulo + " · modo supervisión" : "Desafío del Módulo " + def.modulo;
      } else {
        cur = { user, modo: "practica", ret: null, token: null };
        src = App.Config.SIMULATOR_URL + "?modo=practica";
        $("#sim-mode").textContent = staff ? "Modo supervisión" : "Modo práctica";
      }
      lastResult = null; pending = null;
      endPractice();
      practiceId = staff ? null : await App.Activity.start(modoSesion);
      if (opts.modo === "desafio" || frame.getAttribute("src") !== src) frame.src = src;
      return true;
    },

    // Datos para volver al curso (p. ej. al módulo del desafío) con un aviso del resultado.
    async takeReturn() {
      let nav = null;
      if (pending) await pending;     // espera a que el servidor termine de verificar el resultado
      if (cur && cur.modo === "desafio" && cur.ret) {
        let aviso = null;
        if (lastResult && lastResult.ok) {
          aviso = lastResult.completado
            ? { tipo: "ok", texto: "¡Desafío superado! Completaste el Módulo " + cur.mod + (lastResult.siguiente ? ": ya está disponible el Módulo " + lastResult.siguiente + "." : ". ¡Terminaste el curso!") }
            : { tipo: "ok", texto: "¡Desafío superado!" };
        } else if (lastResult) {
          aviso = { tipo: "bad", texto: lastResult.error };
        }
        nav = Object.assign({}, cur.ret, { aviso });
      }
      lastResult = null; pending = null; cur = null;
      return nav;
    },

    // Al volver al menú: termina la sesión del historial y descarga el simulador,
    // para que el motor (y su sonido) no sigan funcionando en segundo plano.
    close() { endPractice(); $("#sim-frame").src = "about:blank"; },

    // Al cerrar sesión: además libera el simulador de la memoria.
    unload() {
      endPractice(); cur = null; lastResult = null; pending = null;
      $("#sim-frame").src = "about:blank";
    }
  };
})(window.App);
