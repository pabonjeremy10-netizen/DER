/* =====================================================================
   account.view.js — Ventana emergente común y dos usos:
     · App.Views.Account.open()        "Mi cuenta": cambiar contraseña y pregunta de seguridad
     · App.Views.Account.edit(usuario) editar a otra persona (docente → estudiantes; administrador → todos)
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, esc } = App.Utils;
  const t = (k, es) => App.I18n.t(k, es);
  const PREGUNTAS = {
    mascota: "¿Cómo se llamaba tu primera mascota?", ciudad: "¿En qué ciudad naciste?", colegio: "¿Cuál fue tu primer colegio?",
    comida: "¿Cuál es tu comida favorita?", apodo: "¿Cuál era tu apodo de infancia?", moto: "¿Cuál fue la primera moto que manejaste?"
  };
  const ROLES = { estudiante: "Estudiante", docente: "Docente", admin: "Administrador" };
  let alGuardar = null, ocupado = false, anterior = null;

  const Modal = {
    init() {
      $("#modal-cancel").addEventListener("click", () => this.close());
      $("#modal").addEventListener("pointerdown", (e) => { if (e.target.id === "modal") this.close(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) this.close(); });
      $("#modal-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (ocupado || !alGuardar) return;
        ocupado = true; $("#modal-ok").disabled = true; $("#modal-error").textContent = "";
        try {
          const error = await alGuardar();                 // devuelve un texto de error, o nada si salió bien
          if (error) { $("#modal-error").textContent = error; App.Motion.shake($(".modal-box")); } else this.close();
        } catch (err) { $("#modal-error").textContent = err.message; }
        finally { ocupado = false; $("#modal-ok").disabled = false; }
      });
    },
    /** onSubmit: función async que devuelve un mensaje de error (o nada si se guardó). */
    open({ title, html, onSubmit }) {
      anterior = document.activeElement;
      $("#modal-title").textContent = title; $("#modal-body").innerHTML = html; $("#modal-error").textContent = "";
      alGuardar = onSubmit;
      $("#modal").hidden = false;
      App.Motion.enterModal($(".modal-box"));
      const primero = $("#modal-body input:not([readonly]), #modal-body select");
      if (primero) primero.focus();
    },
    close() { $("#modal").hidden = true; alGuardar = null; $("#modal-body").innerHTML = ""; if (anterior && anterior.focus) anterior.focus(); }
  };

  const opcionesPregunta = (actual) => `<option value="">${esc(t("preg.elige", "Elige una pregunta…"))}</option>` +
    Object.keys(PREGUNTAS).map((k) => `<option value="${k}"${k === actual ? " selected" : ""}>${esc(t("preg." + k, PREGUNTAS[k]))}</option>`).join("");

  App.Views.Account = {
    init() {
      Modal.init();
      document.querySelectorAll("[data-cuenta]").forEach((b) => b.addEventListener("click", () => this.open()));
    },

    /** Mi cuenta: cambiar mi contraseña y mi pregunta de seguridad. */
    async open() {
      const yo = App.Auth.current();
      if (!yo) return;
      let cuenta;
      try { cuenta = await App.Auth.account(); } catch (e) { return App.UI.toast(e.message, "bad"); }
      Modal.open({
        title: t("comun.cuenta", "Mi cuenta"),
        html: `<p class="modal-who"><strong>${esc(yo.nombre)}</strong> · ${esc(yo.correo)}</p>
          ${cuenta.pregunta ? "" : `<p class="hint">${esc(t("cuenta.sinpregunta", "Aún no tienes pregunta de seguridad: agrégala para poder recuperar tu contraseña por tu cuenta."))}</p>`}
          <label class="field"><span>${esc(t("cuenta.actual", "Contraseña actual"))}</span><input id="mc-actual" type="password" autocomplete="current-password"></label>
          <label class="field"><span>${esc(t("cuenta.nueva", "Contraseña nueva (vacío para no cambiarla)"))}</span><input id="mc-nueva" type="password" autocomplete="new-password"></label>
          <label class="field"><span>${esc(t("reg.pregunta", "Pregunta de seguridad"))}</span><select id="mc-pregunta">${opcionesPregunta(cuenta.pregunta)}</select></label>
          <label class="field"><span>${esc(t("cuenta.respuesta", "Respuesta (vacío para no cambiarla)"))}</span><input id="mc-respuesta" autocomplete="off" maxlength="100"></label>`,
        onSubmit: async () => {
          const datos = { claveActual: $("#mc-actual").value };
          if (!datos.claveActual) return t("cuenta.actual", "Contraseña actual") + ".";
          if ($("#mc-nueva").value) datos.claveNueva = $("#mc-nueva").value;
          const respuesta = $("#mc-respuesta").value.trim(), pregunta = $("#mc-pregunta").value;
          if (respuesta || pregunta !== (cuenta.pregunta || "")) { datos.pregunta = pregunta; datos.respuesta = respuesta; }
          const r = await App.Auth.updateAccount(datos);
          if (!r.ok) return r.error;
          App.UI.toast(t("cuenta.guardado", "Tu cuenta quedó actualizada."), "ok");
        }
      });
    },

    /** Editar a otra persona. alTerminar() se llama cuando se guardó. */
    edit(usuario, alTerminar) {
      const yo = App.Auth.current();
      const puedeRol = !!yo && yo.rol === "admin" && usuario.id !== yo.id;
      Modal.open({
        title: t("editar.titulo", "Editar usuario"),
        html: `<label class="field"><span>${esc(t("campo.nombre", "Nombre completo"))}</span><input id="ed-nombre" maxlength="100" value="${esc(usuario.nombre)}"></label>
          <label class="field"><span>${esc(t("campo.correo", "Correo"))}</span><input id="ed-correo" type="email" value="${esc(usuario.correo)}"></label>
          ${puedeRol ? `<label class="field"><span>${esc(t("editar.rol", "Rol"))}</span><select id="ed-rol">${Object.keys(ROLES).map((r) =>
            `<option value="${r}"${r === usuario.rol ? " selected" : ""}>${esc(t("rol." + r, ROLES[r]))}</option>`).join("")}</select></label>` : ""}
          <label class="field"><span>${esc(t("editar.clave", "Contraseña temporal nueva (opcional)"))}</span><input id="ed-clave" autocomplete="off"></label>`,
        onSubmit: async () => {
          const datos = { nombre: $("#ed-nombre").value.trim(), correo: $("#ed-correo").value.trim().toLowerCase() };
          if (!datos.nombre || !datos.correo) return t("error.campos", "Completa todos los campos.");
          if (!App.Utils.isEmail(datos.correo)) return t("error.correo", "El correo no es válido.");
          if (puedeRol) datos.rol = $("#ed-rol").value;
          if ($("#ed-clave").value) datos.clave = $("#ed-clave").value;
          const r = await App.Users.update(usuario.id, datos);
          if (!r.ok) return r.error;
          App.UI.toast(t("editar.guardado", "Usuario actualizado: ") + r.user.nombre, "ok");
          if (alTerminar) await alTerminar();
        }
      });
    }
  };
  App.Modal = Modal;
})(window.App);
