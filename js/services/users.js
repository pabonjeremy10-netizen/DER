/* =====================================================================
   users.js — Gestión de cuentas (docente/administrador). Los datos viven en
   el servidor; aquí se guarda solo la última lista descargada.
   ===================================================================== */
(function (App) {
  "use strict";

  let list = [];
  let staff = [];

  App.Users = {
    async load() { list = await App.Api.get("/usuarios?rol=estudiante"); return list; },
    students: () => list,
    // Docentes y administradores (solo los ve el administrador).
    async loadStaff() { staff = (await App.Api.get("/usuarios")).filter((u) => u.rol !== "estudiante"); return staff; },
    staff: () => staff,
    findById: (id) => list.find((u) => u.id === id) || staff.find((u) => u.id === id) || null,

    // Devuelve { ok, user } o { ok:false, error }
    // rol es opcional ("estudiante" por defecto); solo el administrador puede crear docentes o administradores.
    async addStudent({ nombre, correo, clave, rol }) {
      nombre = (nombre || "").trim();
      correo = (correo || "").trim().toLowerCase();
      if (!nombre || !correo || !clave) return { ok: false, error: "Completa nombre, correo y contraseña temporal." };
      if (!App.Utils.isEmail(correo)) return { ok: false, error: "El correo no es válido." };
      try {
        const user = await App.Api.post("/usuarios", rol && rol !== "estudiante" ? { nombre, correo, clave, rol } : { nombre, correo, clave });
        await this.load();
        return { ok: true, user };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    // Activa o desactiva una cuenta (baja lógica: el historial se conserva).
    // Editar una cuenta: { nombre, correo, rol, clave } (solo lo que cambie). Devuelve { ok, user } o { ok:false, error }.
    async update(id, datos) {
      try { const user = await App.Api.patch("/usuarios/" + id, datos); await this.load(); return { ok: true, user }; }
      catch (e) { return { ok: false, error: e.message }; }
    },

    // Solicitudes de cuenta docente (solo el administrador).
    async requests() { return (await App.Api.get("/solicitudes-docente")).solicitudes; },
    async approve(id) { return App.Api.post("/solicitudes-docente/" + id + "/aprobar"); },
    async reject(id) { return App.Api.del("/solicitudes-docente/" + id); },

    async toggleActive(id) {
      const u = this.findById(id);
      if (!u) return false;
      try { await App.Api.patch("/usuarios/" + id, { activo: !u.activo }); await this.load(); return true; }
      catch (e) { App.UI.toast(e.message, "bad"); return false; }
    }
  };
})(window.App);
