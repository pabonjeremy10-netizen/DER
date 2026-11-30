/* =====================================================================
   login.view.js — Pantalla de acceso con paneles en la misma tarjeta:
     · iniciar sesión   · crear cuenta (estudiante o solicitud de docente)
     · solicitud enviada   · recuperar contraseña
   Solo lee formularios y muestra resultados; las reglas viven en App.Auth y el servidor.
   El tacómetro reacciona: acelera al pasarle el cursor y al escribir, cae si algo
   falla y sube al tope cuando el servidor acepta.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$ } = App.Utils;
  const t = (k, es) => App.I18n.t(k, es);
  const RALENTI = 0.12;   // 1.400 rpm aprox.: motor encendido en reposo
  const PREGUNTAS = {
    mascota: "¿Cómo se llamaba tu primera mascota?", ciudad: "¿En qué ciudad naciste?", colegio: "¿Cuál fue tu primer colegio?",
    comida: "¿Cuál es tu comida favorita?", apodo: "¿Cuál era tu apodo de infancia?", moto: "¿Cuál fue la primera moto que manejaste?"
  };

  let reposo = null, acelerando = null, recPregunta = null;
  const alRalenti = (ms) => { clearTimeout(reposo); reposo = setTimeout(() => App.Gauge.set(RALENTI, { duration: 1400, ease: "outElastic(1, .6)" }), ms); };
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  // Mientras el cursor está sobre el tacómetro: sube de vueltas y vibra cerca del corte.
  function acelerar() {
    if (acelerando) return;
    clearTimeout(reposo);
    App.Gauge.set(0.88, { duration: 700, ease: "outQuad" });
    acelerando = setInterval(() => App.Gauge.set(0.8 + Math.random() * 0.16, { duration: 130, ease: "inOutSine" }), 180);
  }
  function soltar() {
    if (!acelerando) return;
    clearInterval(acelerando); acelerando = null;
    alRalenti(0);
  }
  // Reacciones comunes a los tres formularios.
  function fallo(sel, texto) {
    const p = $(sel); p.classList.remove("ok-msg"); p.textContent = texto;
    clearTimeout(reposo);
    App.Gauge.set(0, { duration: 500, ease: "outBounce" });   // se ahogó el motor
    App.Motion.shake($("#login-card"));
    alRalenti(1200);
  }
  async function aFondo() {
    if (!App.Motion.on()) return;
    clearTimeout(reposo);
    App.Gauge.set(1, { duration: 520, ease: "inQuad" });
    await esperar(560);
  }
  // Bloquea el botón mientras el servidor responde y lo deja como estaba al terminar.
  async function conBoton(form, textoOcupado, tarea) {
    const boton = $("button[type=submit]", form), antes = boton.textContent;
    boton.disabled = true; boton.classList.add("busy"); boton.textContent = textoOcupado;
    try { return await tarea(boton); }
    finally { boton.disabled = false; boton.classList.remove("busy"); if (boton.isConnected && boton.textContent === textoOcupado) boton.textContent = antes; }
  }

  function rotulos() {
    $("#login-form button[type=submit]").textContent = t("login.boton", "Entrar");
    $("#ver-clave").textContent = $("#clave").type === "password" ? t("login.ver", "Ver") : t("login.ocultar", "Ocultar");
    $("#rec-boton").textContent = recPregunta ? t("rec.guardar", "Guardar contraseña nueva") : t("rec.continuar", "Continuar");
    const docente = ($("input[name=reg-tipo]:checked") || {}).value === "docente";
    $("#reg-form button[type=submit]").textContent = docente ? t("reg.botonDoc", "Enviar solicitud") : t("reg.boton", "Crear mi cuenta");
    if (recPregunta) $("#rec-pregunta").textContent = t("preg." + recPregunta, PREGUNTAS[recPregunta] || recPregunta);
  }

  function reiniciarRecuperacion() {
    recPregunta = null;
    $("#rec-paso2").hidden = true; $("#rec-paso1").hidden = false;
    $("#rec-correo").readOnly = false;
    rotulos();
  }

  App.Views.Login = {
    // onSuccess(user) y onIntro() los define el enrutador (app.js)
    init(onSuccess, onIntro) {
      App.Gauge.draw($("#gauge"));
      App.Gauge.set(RALENTI);
      App.I18n.onChange(rotulos);
      rotulos();

      $$("input[name=rol]").forEach((r) => r.addEventListener("change", () => { this.setError(""); App.Gauge.set(0.36, { duration: 220 }); alRalenti(260); }));
      // Crear cuenta: al elegir «Docente» aparece el campo para presentarse ante el administrador.
      $$("input[name=reg-tipo]").forEach((r) => r.addEventListener("change", () => this.tipoCuenta()));
      const caja = $("#gauge-box");
      caja.addEventListener("pointerenter", acelerar); caja.addEventListener("pointerdown", acelerar);
      caja.addEventListener("pointerleave", soltar); caja.addEventListener("pointerup", soltar); caja.addEventListener("pointercancel", soltar);

      // Cada tecla es un toque de acelerador.
      $$("#login-card input").forEach((campo) => campo.addEventListener("input", () => {
        if (campo.type === "radio") return;
        App.Gauge.set(Math.min(0.8, App.Gauge.value() + 0.06), { duration: 160, ease: "outQuad" });
        alRalenti(420);
      }));

      $("#ver-clave").addEventListener("click", (e) => {
        const ver = $("#clave").type === "password";
        $("#clave").type = ver ? "text" : "password";
        e.currentTarget.setAttribute("aria-pressed", String(ver));
        e.currentTarget.setAttribute("aria-label", ver ? "Ocultar la contraseña" : "Mostrar la contraseña");
        rotulos();
      });
      $("#ver-intro").addEventListener("click", () => { if (onIntro) onIntro(); });
      $$("[data-ir]", $("#login-card")).forEach((b) => b.addEventListener("click", () => this.panel(b.dataset.ir)));

      /* ----- Iniciar sesión ----- */
      $("#login-form").addEventListener("submit", (e) => {
        e.preventDefault();
        this.setError("");
        return conBoton(e.target, t("login.verificando", "Verificando…"), async (boton) => {
          const result = await App.Auth.login($("#correo").value, $("#clave").value, $("input[name=rol]:checked").value);
          if (!result.ok) return fallo("#login-error", result.error);
          if (App.Motion.on()) boton.textContent = t("login.adelante", "¡Adelante!");
          await aFondo();
          await onSuccess(result.user);
          boton.textContent = t("login.boton", "Entrar");
        });
      });

      /* ----- Entrar con Google (solo si el servidor tiene GOOGLE_CLIENT_ID) ----- */
      this.social(onSuccess);

      /* ----- Crear cuenta ----- */
      $("#reg-form").addEventListener("submit", (e) => {
        e.preventDefault();
        $("#reg-error").textContent = "";
        const tipo = $("input[name=reg-tipo]:checked").value;
        const datos = { tipo, nombre: $("#reg-nombre").value.trim(), correo: $("#reg-correo").value.trim().toLowerCase(), clave: $("#reg-clave").value,
          pregunta: $("#reg-pregunta").value, respuesta: $("#reg-respuesta").value.trim(), solicitud: $("#reg-solicitud").value.trim() };
        if (!datos.nombre || !datos.correo || !datos.clave || !datos.pregunta || !datos.respuesta) return fallo("#reg-error", t("error.campos", "Completa todos los campos."));
        if (!App.Utils.isEmail(datos.correo)) return fallo("#reg-error", t("error.correo", "El correo no es válido."));
        if (tipo === "docente" && datos.solicitud.length < 5) return fallo("#reg-error", t("error.solicitud", "Cuéntale al administrador quién eres: institución y materia que enseñas."));
        return conBoton(e.target, tipo === "docente" ? t("reg.enviando", "Enviando…") : t("reg.creando", "Creando…"), async () => {
          const r = await App.Auth.register(datos);
          if (!r.ok) return fallo("#reg-error", r.error);
          if (r.pendiente) {                                   // docente: no entra todavía, espera al administrador
            e.target.reset(); this.tipoCuenta();
            $("#sol-nombre").textContent = r.nombre; $("#sol-correo").textContent = r.correo;
            $("#correo").value = r.correo;
            const docente = $("input[name=rol][value=docente]"); if (docente) docente.checked = true;
            App.Gauge.set(0.7, { duration: 400 }); alRalenti(700);
            return this.panel("solicitud");
          }
          await aFondo();
          e.target.reset();
          await onSuccess(r.user);
          this.panel("login", true);
        });
      });

      /* ----- Recuperar contraseña (dos pasos en el mismo formulario) ----- */
      $("#rec-form").addEventListener("submit", (e) => {
        e.preventDefault();
        $("#rec-error").textContent = "";
        const correo = $("#rec-correo").value.trim().toLowerCase();
        if (!App.Utils.isEmail(correo)) return fallo("#rec-error", t("error.correo", "El correo no es válido."));
        return conBoton(e.target, recPregunta ? t("rec.guardando", "Guardando…") : t("login.verificando", "Verificando…"), async () => {
          if (!recPregunta) {                                   // paso 1: ¿qué pregunta tiene esta cuenta?
            const r = await App.Auth.recoveryQuestion(correo);
            if (!r.ok) return fallo("#rec-error", r.error);
            recPregunta = r.pregunta;
            $("#rec-paso1").hidden = true; $("#rec-paso2").hidden = false; $("#rec-correo").readOnly = true;
            rotulos(); App.Motion.panel($("#rec-paso2"));
            return $("#rec-respuesta").focus();
          }
          const respuesta = $("#rec-respuesta").value.trim(), claveNueva = $("#rec-clave").value;   // paso 2
          if (!respuesta || !claveNueva) return fallo("#rec-error", t("error.campos", "Completa todos los campos."));
          const r = await App.Auth.recover({ correo, respuesta, claveNueva });
          if (!r.ok) return fallo("#rec-error", r.error);
          e.target.reset(); reiniciarRecuperacion();
          this.panel("login", true);
          $("#correo").value = correo;
          const aviso = $("#login-error"); aviso.classList.add("ok-msg"); aviso.textContent = t("rec.listo", "Contraseña actualizada. Ya puedes entrar.");
          App.Gauge.set(0.6, { duration: 300 }); alRalenti(500);
          $("#clave").focus();
        });
      });
    },

    /** Botones oficiales de Google, en «Iniciar sesión» y en «Crear cuenta».
        - Iniciar sesión: si el correo ya tiene cuenta (estudiante, docente o admin) entra con su rol; si no, se crea de estudiante.
        - Crear cuenta como estudiante: queda lista y entra. Como docente: queda como solicitud para el administrador. */
    async social(onSuccess) {
      const p = await App.Auth.proveedores();
      if (!p || !p.google) return;
      const cargar = () => new Promise((ok, mal) => {
        if (window.google && window.google.accounts) return ok();
        const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
        sc.onload = ok; sc.onerror = mal; document.head.appendChild(sc);
      });
      try { await cargar(); } catch (e) { return; }                  // sin conexión con Google: no se muestran
      let desde = "login";                                           // qué botón se pulsó
      window.google.accounts.id.initialize({
        client_id: p.google, ux_mode: "popup", auto_select: false, cancel_on_tap_outside: true,
        callback: async (resp) => {
          const enReg = desde === "registro", err = enReg ? $("#social-reg-error") : $("#social-error");
          err.textContent = "";
          let datos = null;
          if (enReg) {
            const tipo = ($("input[name=reg-tipo]:checked") || {}).value || "estudiante";
            datos = { tipo, solicitud: $("#reg-solicitud").value.trim(), clave: $("#reg-clave").value, pregunta: $("#reg-pregunta").value, respuesta: $("#reg-respuesta").value.trim() };
            if (!datos.clave || !datos.pregunta || !datos.respuesta) { err.textContent = "Primero escribe arriba una contraseña y elige tu pregunta de seguridad: así también podrás entrar sin Google."; $(datos.clave ? (datos.pregunta ? "#reg-respuesta" : "#reg-pregunta") : "#reg-clave").focus(); return; }
            if (tipo === "docente" && datos.solicitud.length < 5) { err.textContent = t("error.solicitud", "Cuéntale al administrador quién eres: institución y materia que enseñas."); $("#reg-solicitud").focus(); return; }
          }
          const r = await App.Auth.conGoogle(resp && resp.credential, datos);
          if (!r.ok) { err.textContent = r.error; return; }
          if (r.pendiente) {                                         // docente nuevo: misma pantalla que el registro normal
            $("#reg-form").reset(); this.tipoCuenta();
            $("#sol-nombre").textContent = r.nombre; $("#sol-correo").textContent = r.correo;
            $("#correo").value = r.correo;
            const docente = $("input[name=rol][value=docente]"); if (docente) docente.checked = true;
            return this.panel("solicitud");
          }
          await aFondo();
          await onSuccess(r.user);
          if (enReg) this.panel("login", true);
              if (r.nueva && App.UI && App.UI.toast) App.UI.toast("Cuenta creada con tu correo de Google. ¡Bienvenido(a)!", "ok");
        }
      });
      const ancho = Math.min(400, Math.max(220, ($("#login-card").clientWidth || 320) - 48));    // Google no deja más de 400 px
      const claro = document.documentElement.getAttribute("data-theme") === "light";
      /* Si el navegador ya tiene una sesión de Google, el botón muestra «Continuar como <nombre>» con la foto:
         es el mismo botón (la flecha deja elegir otra cuenta). */
      const opciones = (texto, origen) => ({ theme: claro ? "outline" : "filled_black", size: "large", shape: "pill", text: texto, locale: "es", width: ancho, logo_alignment: "center",
        click_listener: () => { desde = origen; } });
      window.google.accounts.id.renderButton($("#google-btn"), opciones("continue_with", "login"));
      $("#social").hidden = false;
      /* El de «Crear cuenta» se dibuja cuando ese panel se ve por primera vez (oculto, Google lo dibuja mal) */
      this._googleReg = () => {
        if (this._googleRegListo) return; this._googleRegListo = true;
        $("#social-reg").hidden = false;
        window.google.accounts.id.renderButton($("#google-btn-reg"), opciones("signup_with", "registro"));
      };
      if (!$('#login-card [data-panel="registro"]').hidden) this._googleReg();
    },

    /** Crear cuenta: muestra lo propio de cada tipo (estudiante / docente). */
    tipoCuenta() {
      const docente = ($("input[name=reg-tipo]:checked") || {}).value === "docente";
      $("#reg-solicitud-box").hidden = !docente;
      $("#reg-nota-doc").hidden = !docente; $("#reg-nota-est").hidden = docente;
      if ($("#social-reg-doc")) $("#social-reg-doc").hidden = !docente;
      $("#reg-form button[type=submit]").textContent = docente ? t("reg.botonDoc", "Enviar solicitud") : t("reg.boton", "Crear mi cuenta");
      if (docente && App.Motion.on()) App.Motion.panel($("#reg-solicitud-box"));
    },

    /** Muestra uno de los paneles de la tarjeta: "login" | "registro" | "solicitud" | "recuperar". */
    panel(nombre, sinAnimar) {
      $$("#login-card [data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== nombre; });
      if (App.Ruta && !App.Auth.current() && !App.Views.Intro.isOpen()) App.Ruta.poner(nombre === "registro" || nombre === "recuperar" ? nombre : "acceso");
      $$("#login-card .error").forEach((p) => { p.textContent = ""; p.classList.remove("ok-msg"); });
      if (nombre !== "recuperar") reiniciarRecuperacion();
      const activo = $(`#login-card [data-panel="${nombre}"]`);
      if (nombre === "registro" && this._googleReg) this._googleReg();
      if (!sinAnimar) { App.Motion.panel(activo); App.Gauge.set(0.4, { duration: 220 }); alRalenti(280); }
      const primero = $("input:not([type=radio])", activo);
      if (primero && !sinAnimar) primero.focus({ preventScroll: true });
    },

    /** Animación de llegada. "espera" (ms) la retrasa mientras sube la portada. */
    enter(espera) {
      if (!App.Motion.on()) return App.Gauge.set(RALENTI);
      App.Motion.loginIntro($("#view-login"), espera || 0);
      App.Gauge.set(1, { duration: 900, ease: "inOutQuad", delay: (espera || 0) + 350 });
      alRalenti((espera || 0) + 1350);
      setTimeout(() => { if ($("#view-login").classList.contains("active") && !App.Views.Intro.isOpen()) $("#correo").focus({ preventScroll: true }); }, (espera || 0) + 800);
    },

    setError(text) { const p = $("#login-error"); p.classList.remove("ok-msg"); p.textContent = text; },

    reset() {
      $("#login-form").reset(); $("#reg-form").reset(); $("#rec-form").reset(); this.tipoCuenta();
      $("#clave").type = "password";
      this.panel("login", true);
      rotulos();
      this.enter();
    }
  };
})(window.App);
