/* =====================================================================
   admin.view.js — Menú de administrador/docente: usuarios, progreso,
   banco de preguntas, reportes, ajustes y simulador.
   Todos los datos vienen del servidor; los permisos finos (editar banco,
   ajustes) se muestran con App.Auth.can y el servidor los vuelve a exigir.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$, esc, formatDate, formatDuration } = App.Utils;
  const UI = App.UI;
  let user = null;
  let detailId = null;      // estudiante abierto en "Progreso"

  // Ejecuta una acción asíncrona y muestra el error (si lo hay) en un aviso.
  const guard = (fn) => async (...args) => {
    try { await fn(...args); } catch (e) { UI.toast(e && e.message ? e.message : "Ocurrió un error.", "bad"); }
  };

  /* ---------- Solicitudes de cuenta docente (solo el administrador) ---------- */
  async function renderRequests() {
    const esAdmin = !!user && user.rol === "admin";
    $("#req-box").hidden = true;
    if (!esAdmin) return marcarSolicitudes(0);
    const lista = await App.Users.requests();
    marcarSolicitudes(lista.length);
    if (!lista.length) return;
    $("#req-box").hidden = false;
    $("#req-count").textContent = lista.length + (lista.length === 1 ? " pendiente" : " pendientes");
    $("#req-list").innerHTML = lista.map((s) => `
      <article class="req">
        <div><b>${esc(s.nombre)}</b><small class="muted">${esc(s.correo)} · pidió la cuenta ${esc(formatDate(s.creadoEn))}</small>
          <p class="req-nota">«${esc(s.nota)}»</p></div>
        <div class="req-acc"><button class="btn small primary" data-aprobar="${s.id}">Aprobar docente</button><button class="btn small" data-rechazar="${s.id}" data-nombre="${esc(s.nombre)}">Rechazar</button></div>
      </article>`).join("");
  }
  // Número de solicitudes junto a la pestaña «Gestión de usuarios»
  function marcarSolicitudes(n) {
    const tab = $('[data-tab="usuarios"]');
    let b = tab.querySelector(".tab-badge");
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("span"); b.className = "tab-badge"; tab.appendChild(b); }
    b.textContent = n; b.title = n + " solicitud(es) de docente";
  }

  /* ---------- Usuarios ---------- */
  async function renderUsers() {
    await renderRequests();
    await App.Users.load();
    const rows = App.Users.students();
    $("#users-body").innerHTML = rows.length ? rows.map((u) => `
      <tr><td>${esc(u.nombre)}</td><td>${esc(u.correo)}</td>
      <td><span class="chip ${u.activo ? "ok" : "off"}">${u.activo ? "Activo" : "Desactivado"}</span></td>
      <td><button class="btn small" data-edit="${u.id}">Editar</button><button class="btn small" data-toggle="${u.id}">${u.activo ? "Desactivar" : "Activar"}</button></td></tr>`).join("")
      : `<tr><td colspan="4" class="muted">No hay estudiantes. Agrega el primero con el formulario.</td></tr>`;
    await renderStaff();
  }

  // Docentes y administradores: solo el administrador los ve y los crea.
  const ROL_TXT = { admin: "Administrador", docente: "Docente", estudiante: "Estudiante" };
  async function renderStaff() {
    const esAdmin = !!user && user.rol === "admin";
    $("#staff-box").hidden = !esAdmin;
    $("#n-rol-box").hidden = !esAdmin;
    if (!esAdmin) return;
    const rows = await App.Users.loadStaff();
    $("#staff-body").innerHTML = rows.map((u) => `
      <tr><td>${esc(u.nombre)}</td><td>${esc(u.correo)}</td><td>${esc(ROL_TXT[u.rol] || u.rol)}</td>
      <td><span class="chip ${u.activo ? "ok" : "off"}">${u.activo ? "Activo" : "Desactivado"}</span></td>
      <td><button class="btn small" data-edit="${u.id}">Editar</button>${u.id === user.id ? `<span class="chip">Tu cuenta</span>` : `<button class="btn small" data-toggle="${u.id}">${u.activo ? "Desactivar" : "Activar"}</button>`}</td></tr>`).join("");
  }

  /* ---------- Progreso (seguimiento académico) ---------- */
  // recargar = false: solo vuelve a dibujar con los datos ya descargados (abrir/cerrar un detalle).
  async function renderProgress(recargar = true) {
    if (recargar !== false) await App.Progress.loadAll();
    const students = App.Progress.students();
    const mods = App.Course.published();
    const rows = students.map((u) => {
      const sts = mods.map((m) => App.Progress.status(u.id, m.id));
      const tries = App.Progress.attemptsOf(u.id);
      const best = tries.length ? Math.max(...tries.map((t) => t.porcentaje)) : null;
      return { u, sts, overall: App.Progress.overall(u.id), tries, best, chals: App.Progress.challengesOf(u.id).length };
    });
    const done = rows.filter((r) => r.sts.length && r.sts.every((s) => s.codigo === "completado")).length;
    const avg = rows.length ? Math.round(rows.reduce((n, r) => n + r.overall, 0) / rows.length) : 0;
    $("#prog-stats").innerHTML = [[students.length, "Estudiantes"], [avg + " %", "Avance promedio"], [done, "Curso completado"], [rows.reduce((n, r) => n + r.chals, 0), "Desafíos superados"]]
      .map(([n, t]) => `<div class="stat"><b>${n}</b>${t}</div>`).join("");

    // Dificultades: estudiantes con 2 o más evaluaciones no aprobadas en un módulo sin aprobar
    const hard = [];
    rows.forEach((r) => mods.forEach((m, k) => {
      const fails = r.tries.filter((t) => t.modulo === m.id && !t.aprobado).length;
      if (fails >= 2 && !r.sts[k].evalOk) hard.push(`${r.u.nombre} · Módulo ${m.id} (${fails} intentos sin aprobar)`);
    }));
    $("#prog-hard").innerHTML = hard.length ? `<div class="banner bad"><b>Posibles dificultades:</b> ${hard.map(esc).join("; ")}.</div>` : "";

    $("#prog-head").innerHTML = `<tr><th>Estudiante</th><th>Avance</th>${mods.map((m) => `<th title="${esc(m.titulo)}">Mód. ${m.id}</th>`).join("")}<th>Mejor nota</th><th>Desafíos</th><th><span class="sr-only">Detalle</span></th></tr>`;
    $("#prog-body").innerHTML = rows.length ? rows.map((r) => `
      <tr class="prow ${detailId === r.u.id ? "open" : ""}" data-detail="${r.u.id}">
        <td><button class="linkname" data-detail="${r.u.id}" aria-expanded="${detailId === r.u.id}">${esc(r.u.nombre)}</button><small class="muted">${esc(r.u.correo || "")}</small></td>
        <td class="pavance">${UI.bar(r.overall, r.overall === 100 ? "ok" : "")}<small>${r.overall} %</small></td>
        ${r.sts.map((s) => `<td>${estadoCorto(s)}</td>`).join("")}
        <td>${r.best === null ? "—" : r.best + " %"}</td><td>${r.chals}</td>
        <td><button class="btn small" data-detail="${r.u.id}" aria-expanded="${detailId === r.u.id}">${detailId === r.u.id ? "Ocultar" : "Ver detalle"}</button></td></tr>
      ${detailId === r.u.id ? `<tr class="pdetail"><td colspan="${mods.length + 5}"><div id="prog-detail" class="detail"></div></td></tr>` : ""}`).join("")
      : `<tr><td colspan="${mods.length + 5}" class="muted">No hay estudiantes.</td></tr>`;
    renderDetail();
  }

  // Estado del módulo en versión corta (para que la tabla quepa sin desplazarse); el texto completo va en el título.
  const CORTO = { bloqueado: "Bloqueado", disponible: "Disponible", progreso: "En curso", evaluacion: "Evaluación", desafio: "Desafío", completado: "Aprobado" };
  const estadoCorto = (s) => UI.estado({ ...s, etiqueta: CORTO[s.codigo] || s.etiqueta }).replace('<span class="estado', `<span title="${esc(s.etiqueta)}" class="estado`);

  function renderDetail() {
    const box = $("#prog-detail");
    const u = detailId ? App.Progress.students().find((s) => s.id === detailId) : null;
    if (!box || !u) return;
    const tries = App.Progress.attemptsOf(u.id).slice().reverse();
    const chals = App.Progress.challengesOf(u.id).slice().reverse();
    const mods = App.Course.published().map((m) => { const s = App.Progress.status(u.id, m.id); return `<li><b>Módulo ${m.id}</b> · ${UI.estado(s)} · lecciones ${s.lDone}/${s.lessons} · actividades ${s.aDone}/${s.acts} · evaluación ${s.evalOk ? "aprobada" : "pendiente"} · desafío ${s.desafioOk ? "superado" : "pendiente"}</li>`; }).join("");
    box.innerHTML = `<h3>Detalle de ${esc(u.nombre)}</h3><ul class="plain">${mods}</ul>
      <h4>Evaluaciones</h4>${tries.length ? `<div class="tbl-wrap"><table><thead><tr><th>Módulo</th><th>Fecha</th><th>Calificación</th><th>Resultado</th></tr></thead><tbody>${tries.map((t) => `<tr><td>${t.modulo}</td><td>${esc(formatDate(t.fecha))}</td><td>${t.correctas}/${t.total} · ${t.porcentaje} %</td><td>${t.aprobado ? UI.chip("Aprobado", "ok") : UI.chip("No aprobado", "off")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Sin evaluaciones.</p>`}
      <h4>Desafíos prácticos</h4>${chals.length ? `<div class="tbl-wrap"><table><thead><tr><th>Módulo</th><th>Fecha</th><th>Errores</th><th>Pistas</th><th>Tiempo</th></tr></thead><tbody>${chals.map((c) => `<tr><td>${c.modulo}</td><td>${esc(formatDate(c.fecha))}</td><td>${c.errores}</td><td>${c.pistas}</td><td>${esc(formatDuration(c.duracionSeg))}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Sin desafíos superados.</p>`}`;
  }

  /* ---------- Reportes de uso ---------- */
  async function renderDudas() {
    const d = await App.Tutor.dudas();
    $("#dudas-modulos").innerHTML = d.porModulo.length ? d.porModulo.map((m) => `<span class="chip">${esc(m.modulo)}: <b>${m.cantidad}</b></span>`).join(" ") : "";
    $("#dudas-body").innerHTML = d.recientes.length ? d.recientes.map((q) => `
      <tr><td class="duda">${esc(q.pregunta)}</td><td>${esc(q.nombre)}</td><td class="muted">${esc([q.modulo, q.leccion].filter(Boolean).join(" · ") || "—")}</td><td class="muted">${esc(formatDate(q.fecha))}</td></tr>`).join("")
      : `<tr><td colspan="4" class="muted">Todavía nadie le ha preguntado al tutor.</td></tr>`;
  }
  async function renderReports() {
    renderDudas().catch(() => { $("#dudas-body").innerHTML = `<tr><td colspan="4" class="muted">No se pudieron cargar las dudas.</td></tr>`; });
    const rows = await App.Activity.usage();
    const total = rows.reduce((n, r) => n + r.cantidad, 0);
    const max = Math.max(1, ...rows.map((r) => r.cantidad));
    $("#stats").innerHTML = [[rows.length, "Estudiantes"], [rows.filter((r) => r.activo).length, "Cuentas activas"], [total, "Prácticas registradas"]]
      .map(([n, t]) => `<div class="stat"><b>${n}</b>${t}</div>`).join("");
    $("#report-body").innerHTML = rows.length ? rows.map((r) => `
      <tr><td>${esc(r.nombre)}</td><td>${r.cantidad}</td>
      <td><span class="bar" style="width:${Math.round((r.cantidad / max) * 120)}px"></span></td>
      <td>${esc(formatDuration(r.segundos))}</td>
      <td class="muted">${r.ultima ? esc(formatDate(r.ultima)) : "Sin prácticas"}</td></tr>`).join("")
      : `<tr><td colspan="5" class="muted">Aún no hay datos de uso.</td></tr>`;
  }

  /* ---------- Ajustes ---------- */
  async function renderSettings() {
    $("#set-umbral").value = App.Progress.umbral();
    $("#set-umbral").disabled = !App.Auth.can(user, "ajustes.editar");
    $("#set-save").hidden = !App.Auth.can(user, "ajustes.editar");
    const e = await App.Tutor.estado();
    $("#tut-activo").checked = e.activo; $("#tut-limite").value = e.limite;
    pintarClave(e);
  }

  /** Estado de la clave de Gemini: de dónde sale, si Google la rechazó y (solo admin) el campo para cambiarla. */
  function pintarClave(e) {
    const fin = e.claveFin ? ` <code>${esc(e.claveFin)}</code>` : "";
    const donde = e.origen === "plataforma" ? `Clave guardada en la plataforma${fin}.` : e.origen === "servidor" ? `Clave del servidor (<code>GEMINI_API_KEY</code>)${fin}.` : "";
    $("#tut-conf").innerHTML = !e.configurado
      ? `<span class="chip warn">Falta la clave de Gemini</span> ${user.rol === "admin" ? "Pégala aquí abajo" : "El administrador debe ponerla en Ajustes"} o ponla como <code>GEMINI_API_KEY</code> en el servidor.`
      : e.problema ? `<span class="chip warn">Google rechazó la clave</span> ${donde}` : `<span class="chip ok">Conectado a Gemini</span> ${donde}`;
    $("#tut-problema").hidden = !e.problema;
    $("#tut-problema").textContent = e.problema ? "Causa: " + e.problema : "";
    $("#tut-clave-box").hidden = user.rol !== "admin";
    $("#tut-clave-del").hidden = e.origen !== "plataforma";
    $("#tut-probar").disabled = !e.configurado;
  }

  function setMessage(sel, text, isError) {
    const el = $(sel);
    el.textContent = text;
    el.classList.toggle("is-error", isError);
    el.classList.toggle("is-ok", !isError);
  }

  /* ---------- Pestañas ---------- */
  const TABS = ["usuarios", "progreso", "contenido", "guias", "reportes", "ajustes", "simulador"];
  const LOADERS = { usuarios: renderUsers, progreso: renderProgress, contenido: () => App.Views.Builder.render(), guias: () => App.Views.Guias.render(), reportes: renderReports, ajustes: renderSettings };

  let tabSeq = 0;
  async function showTab(name) {
    const seq = ++tabSeq;
    $$("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.tab === name)));
    TABS.forEach((n) => { $("#tab-" + n).hidden = n !== name; });
    if (LOADERS[name]) { try { await LOADERS[name](); } catch (e) { if (seq === tabSeq) UI.toast(e.message, "bad"); } }
    if (seq === tabSeq) App.Motion.enter($("#tab-" + name));
  }

  App.Views.Admin = {
    showTab,
    init() {
      $$("[data-tab]").forEach((tab) => tab.addEventListener("click", () => showTab(tab.dataset.tab)));
      App.Views.Guias.init();

      const alternar = guard(async (e) => {
        const editar = Number(e.target.dataset.edit);
        if (editar) { const u = App.Users.findById(editar); if (u) App.Views.Account.edit(u, renderUsers); return; }
        const id = Number(e.target.dataset.toggle);
        if (id && await App.Users.toggleActive(id)) await renderUsers();
      });
      $("#users-body").addEventListener("click", alternar);
      // Solicitudes de docente: aprobar o rechazar
      $("#req-list").addEventListener("click", guard(async (e) => {
        const ap = Number(e.target.dataset.aprobar), re = Number(e.target.dataset.rechazar);
        if (ap) { e.target.disabled = true; const u = await App.Users.approve(ap); UI.toast(`${u.nombre} ya puede entrar como docente.`, "ok"); await renderUsers(); }
        if (re && window.confirm(`¿Rechazar la solicitud de ${e.target.dataset.nombre}? Se borrará y su correo quedará libre.`)) {
          e.target.disabled = true; await App.Users.reject(re); UI.toast("Solicitud rechazada.", "ok"); await renderUsers();
        }
      }));
      $("#staff-body").addEventListener("click", alternar);
      // El título y el botón del formulario siguen al rol elegido (estudiante, docente o administrador).
      const rotuloRol = () => { const t = "Agregar " + ROL_TXT[$("#n-rol").value].toLowerCase(); $("#add-btn").textContent = t; $("#add-titulo").textContent = t; };
      $("#n-rol").addEventListener("change", rotuloRol);
      $("#add-form").addEventListener("submit", guard(async (e) => {
        e.preventDefault();
        const form = e.target;
        const rol = user && user.rol === "admin" ? $("#n-rol").value : "estudiante";
        const r = await App.Users.addStudent({ nombre: $("#n-nombre").value, correo: $("#n-correo").value, clave: $("#n-clave").value, rol });
        if (!r.ok) return setMessage("#add-msg", r.error, true);
        form.reset(); rotuloRol(); await renderUsers();
        setMessage("#add-msg", ROL_TXT[rol] + " agregado: " + r.user.nombre + ".", false);
      }));

      // Clic en el nombre, en "Ver detalle" o en cualquier parte de la fila: abre (o cierra) el detalle debajo de esa fila.
      $("#prog-body").addEventListener("click", guard(async (e) => {
        const el = e.target.closest && e.target.closest("[data-detail]");
        if (!el || e.target.closest(".pdetail")) return;
        const id = Number(el.dataset.detail);
        detailId = detailId === id ? null : id;
        await renderProgress(false);
        const d = $("#prog-detail");
        if (d) { App.Motion.enterModal(d); d.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
      }));

      // Ajustes
      $("#set-save").addEventListener("click", guard(async () => {
        if (!App.Auth.can(user, "ajustes.editar")) return;
        const r = await App.Progress.setUmbral($("#set-umbral").value);
        setMessage("#set-msg", r.ok ? "Porcentaje mínimo guardado: " + App.Progress.umbral() + " %." : r.error, !r.ok);
      }));

      // Tutor con IA
      $("#tut-save").addEventListener("click", guard(async () => {
        const r = await App.Tutor.guardarAjustes({ activo: $("#tut-activo").checked, limite: Number($("#tut-limite").value) });
        setMessage("#tut-msg", r.ok ? `Tutor ${r.activo ? "encendido" : "apagado"} · ${r.limite} preguntas por estudiante cada 24 horas.` : r.error, !r.ok);
      }));
      $("#tut-probar").addEventListener("click", () => App.TutorUI.abrir({ prueba: true }));
      $("#tut-diag").addEventListener("click", guard(async () => {
        setMessage("#tut-msg", "Preguntándole a Google…", false);
        const r = await App.Tutor.diagnostico();
        setMessage("#tut-msg", r.ok ? r.mensaje : r.motivo, !r.ok);
        pintarClave(await App.Tutor.estado());
      }));
      $("#tut-clave-save").addEventListener("click", guard(async () => {
        const campo = $("#tut-clave");
        if (!campo.value.trim()) { setMessage("#tut-clave-msg", "Pega primero la clave.", true); campo.focus(); return; }
        setMessage("#tut-clave-msg", "Probando la clave con Google…", false);
        const r = await App.Tutor.guardarClave(campo.value.trim());
        if (r.ok) { campo.value = ""; setMessage("#tut-msg", "", false); }
        setMessage("#tut-clave-msg", r.ok ? r.mensaje : r.error, !r.ok);
        if (r.ok) pintarClave(await App.Tutor.estado());
      }));
      $("#tut-clave-del").addEventListener("click", guard(async () => {
        if (!confirm("¿Quitar la clave guardada en la plataforma y volver a usar la del servidor?")) return;
        const r = await App.Tutor.quitarClave();
        setMessage("#tut-clave-msg", r.ok ? r.mensaje : r.error, !r.ok);
        if (r.ok) pintarClave(await App.Tutor.estado());
      }));

      // Probar los desafíos como supervisor (no se registra nada)
      $("#chal-preview").addEventListener("click", (e) => {
        const id = e.target.dataset.preview;
        if (id) App.Router.go("simulator", { modo: "desafio", id });
      });
    },

    async render(currentUser) {
      user = currentUser; detailId = null;
      $("#ad-name").textContent = user.nombre;
      $("#ad-area").textContent = user.rol === "admin" ? "Administración" : "Docente";
      // Mostrar solo las pestañas permitidas
      $$("[data-perm]").forEach((t) => { t.hidden = !App.Auth.can(user, t.dataset.perm); });
      $("#chal-preview").innerHTML = App.Challenges.all().map((d) => `<button class="btn" data-preview="${esc(d.id)}">Desafío ${d.modulo}: ${esc(d.titulo)}</button>`).join(" ");
      await showTab("usuarios");
    }
  };
})(window.App);
