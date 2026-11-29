/* =====================================================================
   content.view.js — Pestaña "Contenido del curso" (docente y administrador).
   Permite, sin depender del administrador:
     · crear módulos (nacen en borrador), editarlos, publicarlos u ocultarlos
     · agregar, editar, ordenar y eliminar LECCIONES (texto, ideas clave, videos)
     · agregar, editar, ordenar y eliminar ACTIVIDADES (relacionar u ordenar, con video)
   Los editores se abren justo debajo del elemento que se edita.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$, esc } = App.Utils;
  const UI = App.UI;
  const NIVELES = { basico: "Nivel básico", intermedio: "Nivel intermedio", avanzado: "Nivel avanzado" };
  const TIPOS = { relacionar: "Relacionar", ordenar: "Ordenar pasos" };

  let datos = null;        // contenido del módulo abierto (GET /contenido/:id)
  let edit = null;         // { tipo: "modulo"|"nuevo-modulo"|"leccion"|"actividad", id (o null si es nuevo), borrador: {...} }

  const api = {
    cargar: (dbId) => App.Api.get("/contenido/" + dbId),
    crearModulo: (d) => App.Api.post("/modulos", d),
    guardarModulo: (id, d) => App.Api.put("/modulos/" + id, d),
    publicar: (id, publicado) => App.Api.put("/modulos/" + id + "/publicar", { publicado }),
    eliminarModulo: (id) => App.Api.del("/modulos/" + id),
    crear: (tipo, mod, d) => App.Api.post(`/modulos/${mod}/${tipo === "leccion" ? "lecciones" : "actividades"}`, d),
    guardar: (tipo, id, d) => App.Api.put(`/${tipo === "leccion" ? "lecciones" : "actividades"}/${id}`, d),
    eliminar: (tipo, id) => App.Api.del(`/${tipo === "leccion" ? "lecciones" : "actividades"}/${id}`),
    ordenar: (tipo, mod, ids) => App.Api.put(`/modulos/${mod}/${tipo === "leccion" ? "lecciones" : "actividades"}-orden`, { ids })
  };

  const modActual = () => Number($("#c-mod").value) || 1;
  const dbActual = () => App.Course.dbId(modActual());
  const msg = (texto, error) => { const p = $("#c-editor-msg"); if (p) { p.textContent = texto; p.classList.toggle("is-error", !!error); p.classList.toggle("is-ok", !error); } };

  /* ---------------- Dibujo ---------------- */
  async function render(recargar = true) {
    if (!App.Course.modules().length) await App.Course.load();
    App.Views.Admin.fillModuleSelects();
    if (recargar) datos = await api.cargar(dbActual());
    paint();
  }

  function paint() {
    const m = datos.modulo, n = modActual();
    const listas = (tipo, items, titulo, vacio) => `
      <section class="csec" data-sec="${tipo}">
        <div class="csec-head"><h3>${titulo} <span class="muted small-t">(${items.length})</span></h3>
          <button class="btn small primary" data-c="nuevo" data-tipo="${tipo}">+ Agregar ${tipo === "leccion" ? "lección" : "actividad"}</button></div>
        ${items.length ? `<ul class="qlist">${items.map((it, i) => fila(tipo, it, i, items.length)).join("")}</ul>` : `<p class="muted">${vacio}</p>`}
        ${edit && edit.tipo === tipo && !edit.id ? `<div class="c-editor">${editor()}</div>` : ""}
      </section>`;
    $("#c-body").innerHTML = `
      ${edit && edit.tipo === "nuevo-modulo" ? `<div class="c-editor">${editor()}</div>` : ""}
      <section class="cmod ${m.publicado ? "" : "draft"}">
        <div class="cmod-head">
          <div><p class="eyebrow">Módulo ${n}</p><h3>${esc(m.nombre)}</h3><p class="muted">${esc(m.descripcion || "Sin objetivo escrito.")}</p>
            <div class="mside">${UI.chip(NIVELES[m.nivel] || m.nivel)} ${m.publicado ? UI.chip("Publicado", "ok") : UI.chip("Borrador: los estudiantes no lo ven", "warn")}
              ${m.tieneDesafio ? UI.chip("🔧 Con desafío en el simulador") : UI.chip("Sin desafío en el simulador")}</div></div>
          <div class="qbtns">
            <button class="btn small" data-c="editar-modulo">Editar datos</button>
            ${m.publicado ? `<button class="btn small" data-c="ocultar">Ocultar</button>` : `<button class="btn small primary" data-c="publicar">Publicar</button>`}
            ${!m.publicado && !m.usadoPorEstudiantes && !m.tieneDesafio ? `<button class="btn small" data-c="eliminar-modulo">Eliminar</button>` : ""}
          </div>
        </div>
        ${edit && edit.tipo === "modulo" ? `<div class="c-editor">${editor()}</div>` : ""}
        ${m.publicado ? "" : `<div class="banner warn">Para publicarlo necesita: ${check(datos.lecciones.length > 0, "al menos 1 lección")} · ${check(m.preguntas > 0, `al menos 1 pregunta (tiene ${m.preguntas})`)}
          <button class="linkbtn strong" data-c="ir-banco">Ir al banco de preguntas de este módulo →</button></div>`}
        <p class="muted small-t">Evaluación: <b>${m.preguntas}</b> pregunta${m.preguntas === 1 ? "" : "s"} en el banco. <button class="linkbtn strong" data-c="ir-banco">Editar preguntas →</button></p>
      </section>
      ${listas("leccion", datos.lecciones, "Lecciones", "Este módulo todavía no tiene lecciones.")}
      ${listas("actividad", datos.actividades, "Actividades de aprendizaje", "Este módulo no tiene actividades (son opcionales).")}`;
    App.VideoField.refresh();
  }

  const check = (ok, texto) => `<span class="${ok ? "ok-t" : "bad-t"}">${ok ? "✓" : "✗"} ${esc(texto)}</span>`;

  function fila(tipo, it, i, total) {
    const abierto = edit && edit.tipo === tipo && edit.id === it.id;
    const detalle = tipo === "leccion"
      ? [`${(it.contenido.match(/\n\n/g) || []).length + (it.contenido ? 1 : 0)} párrafos`, `${it.claves.length} ideas clave`, it.videos.length ? `▶ ${it.videos.length} video${it.videos.length === 1 ? "" : "s"}` : ""]
      : [TIPOS[it.tipo] || it.tipo, `${it.items.length} elementos`, it.video ? "▶ Con video" : ""];
    return `<li class="qrow ${abierto ? "editing" : ""}" data-fila="${it.id}">
      <div><b>${i + 1}.</b> ${esc(it.titulo)} ${detalle.filter(Boolean).map((d) => UI.chip(d)).join(" ")}</div>
      <div class="qbtns">
        <button class="btn small icon" data-c="mover" data-tipo="${tipo}" data-id="${it.id}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir" title="Subir">↑</button>
        <button class="btn small icon" data-c="mover" data-tipo="${tipo}" data-id="${it.id}" data-dir="1" ${i === total - 1 ? "disabled" : ""} aria-label="Bajar" title="Bajar">↓</button>
        <button class="btn small" data-c="editar" data-tipo="${tipo}" data-id="${it.id}">Editar</button>
        <button class="btn small" data-c="borrar" data-tipo="${tipo}" data-id="${it.id}">Eliminar</button>
      </div>
      ${abierto ? `<div class="c-editor">${editor()}</div>` : ""}</li>`;
  }

  /* ---------------- Editores ---------------- */
  function editor() {
    const b = edit.borrador, pie = (txt) => `<p id="c-editor-msg" class="msg" role="status"></p>
      <div class="navrow"><button class="btn primary" data-c="guardar" ${App.VideoField.busy() ? "disabled" : ""}>${txt}</button><button class="btn" data-c="cancelar">Cancelar</button></div>`;

    if (edit.tipo === "modulo" || edit.tipo === "nuevo-modulo") return `<div class="editor"><h3>${edit.tipo === "modulo" ? "Editar datos del módulo" : "Nuevo módulo"}</h3>
      ${edit.tipo === "nuevo-modulo" ? `<p class="hint">El módulo se crea en <b>borrador</b>: agrégale lecciones, actividades y preguntas, y publícalo cuando esté listo. Quedará después del último módulo.</p>` : ""}
      <label class="field"><span>Nombre</span><input data-f="nombre" maxlength="100" value="${esc(b.nombre)}" placeholder="Ej.: Motos automáticas"></label>
      <label class="field"><span>Objetivo del módulo</span><textarea data-f="descripcion" rows="2" maxlength="1000">${esc(b.descripcion)}</textarea></label>
      <label class="field"><span>Nivel</span><select data-f="nivel">${Object.keys(NIVELES).map((k) => `<option value="${k}" ${b.nivel === k ? "selected" : ""}>${NIVELES[k]}</option>`).join("")}</select></label>
      ${pie(edit.tipo === "modulo" ? "Guardar módulo" : "Crear módulo")}</div>`;

    if (edit.tipo === "leccion") return `<div class="editor"><h3>${edit.id ? "Editar lección" : "Nueva lección"}</h3>
      <label class="field"><span>Título</span><input data-f="titulo" maxlength="150" value="${esc(b.titulo)}"></label>
      <label class="field"><span>Contenido (lo que lee el estudiante)</span><textarea data-f="contenido" rows="10">${esc(b.contenido)}</textarea></label>
      <p class="hint">Separa los párrafos con una línea en blanco.</p>
      <label class="field"><span>Ideas clave (una por línea, opcional)</span><textarea data-f="claves" rows="4">${esc(b.claves.join("\n"))}</textarea></label>
      <fieldset class="vbox"><legend>Videos de la lección (opcional)</legend>
        ${b.videos.map((v, i) => `<div class="vitem" data-video="${i}">
          <div class="vitem-head"><b>Video ${i + 1}</b><button type="button" class="btn small" data-c="quitar-video" data-i="${i}">Quitar</button></div>
          <label class="field"><span>Título (opcional)</span><input data-vt maxlength="150" value="${esc(v.titulo || "")}" placeholder="Ej.: Así funciona el motor de 4 tiempos"></label>
          ${App.VideoField.html({ value: v.url })}</div>`).join("")}
        <button type="button" class="btn small" data-c="mas-video">+ Agregar video</button>
        <p class="hint">Se muestran dentro de la lección, después del texto. Google Drive: comparte el archivo como “cualquier persona con el enlace”.</p>
      </fieldset>
      ${pie("Guardar lección")}</div>`;

    // actividad
    const ord = b.tipo === "ordenar";
    return `<div class="editor"><h3>${edit.id ? "Editar actividad" : "Nueva actividad"}</h3>
      <div class="editor-row">
        <label class="field"><span>Tipo</span><select data-f="tipo">${Object.keys(TIPOS).map((k) => `<option value="${k}" ${b.tipo === k ? "selected" : ""}>${TIPOS[k]}</option>`).join("")}</select></label>
        <label class="field"><span>Título</span><input data-f="titulo" maxlength="150" value="${esc(b.titulo)}"></label>
      </div>
      <label class="field"><span>Instrucciones para el estudiante</span><textarea data-f="instrucciones" rows="2" maxlength="1000">${esc(b.instrucciones)}</textarea></label>
      <fieldset class="vbox"><legend>Video de la actividad (opcional)</legend>
        ${App.VideoField.html({ value: b.video })}
        <p class="hint">Útil para preguntar sobre lo que se vio en el video: el estudiante lo ve encima de la actividad.</p>
      </fieldset>
      <fieldset><legend>${ord ? "Pasos en el orden CORRECTO" : "Parejas: elemento → respuesta correcta"}</legend>
        <p class="hint">${ord ? "Escríbelos en el orden correcto; al estudiante le aparecerán desordenados y deberá numerarlos." : "El estudiante elige la respuesta de cada elemento en una lista con todas las respuestas. Puedes repetir una respuesta en varios elementos."}</p>
        ${b.items.map((it, i) => `<div class="irow ${ord ? "ord" : ""}" data-item="${i}">
          ${ord ? `<span class="num">${i + 1}</span>` : ""}
          <input data-it="termino" value="${esc(it.termino)}" placeholder="${ord ? "Paso " + (i + 1) : "Elemento (ej.: Bujía)"}" maxlength="500">
          ${ord ? `<button type="button" class="btn small icon" data-c="item-mover" data-i="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button type="button" class="btn small icon" data-c="item-mover" data-i="${i}" data-dir="1" ${i === b.items.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>`
                : `<input data-it="respuesta" value="${esc(it.respuesta)}" placeholder="Respuesta correcta (ej.: Encendido)" maxlength="255">`}
          <button type="button" class="btn small icon" data-c="item-quitar" data-i="${i}" aria-label="Quitar" title="Quitar">✕</button></div>`).join("")}
        <button type="button" class="btn small" data-c="item-mas">+ Agregar ${ord ? "paso" : "pareja"}</button>
      </fieldset>
      ${pie("Guardar actividad")}</div>`;
  }

  // Lee lo escrito en el editor abierto y lo guarda en edit.borrador (para no perderlo al redibujar).
  function leer() {
    const box = $("#c-body .c-editor");
    if (!box || !edit) return;
    const b = edit.borrador, f = (k) => { const el = box.querySelector(`[data-f="${k}"]`); return el ? el.value : undefined; };
    ["nombre", "descripcion", "nivel", "titulo", "contenido", "instrucciones", "tipo"].forEach((k) => { const v = f(k); if (v !== undefined) b[k] = v; });
    if (f("claves") !== undefined) b.claves = f("claves").split("\n").map((x) => x.trim()).filter(Boolean);
    if (edit.tipo === "leccion") b.videos = $$(".vitem", box).map((v) => ({ titulo: v.querySelector("[data-vt]").value.trim(), url: App.VideoField.value(v) }));
    if (edit.tipo === "actividad") {
      b.video = App.VideoField.value(box.querySelector(".vbox"));
      b.items = $$(".irow", box).map((r) => ({ termino: r.querySelector('[data-it="termino"]').value, respuesta: (r.querySelector('[data-it="respuesta"]') || {}).value || "" }));
    }
  }

  function abrir(nuevoEdit) {
    edit = nuevoEdit; paint();
    const box = $("#c-body .c-editor");
    if (box) { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); App.Motion.enterModal(box.querySelector(".editor")); const p = box.querySelector("input,textarea"); if (p) p.focus({ preventScroll: true }); }
  }

  async function guardar() {
    if (App.VideoField.busy()) return msg("Espera a que termine de subir el video.", true);
    leer();
    const b = edit.borrador, mod = dbActual();
    try {
      if (edit.tipo === "nuevo-modulo") {
        const r = await api.crearModulo({ nombre: b.nombre, descripcion: b.descripcion, nivel: b.nivel });
        await App.Course.load(); App.Views.Admin.fillModuleSelects();
        const nuevo = App.Course.modules().find((m) => m.dbId === r.modulo.id);
        if (nuevo) $("#c-mod").value = String(nuevo.id);
        edit = null; await render(); UI.toast("Módulo creado en borrador.", "ok"); return;
      }
      if (edit.tipo === "modulo") await api.guardarModulo(mod, { nombre: b.nombre, descripcion: b.descripcion, nivel: b.nivel });
      if (edit.tipo === "leccion") {
        const d = { titulo: b.titulo, contenido: b.contenido, claves: b.claves, videos: b.videos.filter((v) => v.url || v.titulo) };
        if (edit.id) await api.guardar("leccion", edit.id, d); else await api.crear("leccion", mod, d);
      }
      if (edit.tipo === "actividad") {
        const d = { tipo: b.tipo, titulo: b.titulo, instrucciones: b.instrucciones, video: b.video, items: b.items };
        if (edit.id) await api.guardar("actividad", edit.id, d); else await api.crear("actividad", mod, d);
      }
    } catch (e) { return msg(e.message, true); }
    const guardado = edit.tipo;
    edit = null;
    await App.Course.load();                 // el resto del panel (y los estudiantes) ven el cambio
    await render();
    UI.toast(guardado === "modulo" ? "Módulo guardado." : guardado === "leccion" ? "Lección guardada." : "Actividad guardada.", "ok");
  }

  async function accion(btn) {
    const c = btn.dataset.c, tipo = btn.dataset.tipo, id = Number(btn.dataset.id);
    const lista = tipo === "leccion" ? datos.lecciones : datos.actividades;
    if (c === "guardar") return guardar();
    if (c === "cancelar") { if (App.VideoField.busy() && !confirm("Hay un video subiéndose. ¿Cancelar de todas formas?")) return; edit = null; return paint(); }
    if (c === "editar-modulo") return abrir({ tipo: "modulo", id: datos.modulo.id, borrador: { ...datos.modulo } });
    if (c === "nuevo") return abrir(tipo === "leccion"
      ? { tipo, id: null, borrador: { titulo: "", contenido: "", claves: [], videos: [] } }
      : { tipo, id: null, borrador: { tipo: "relacionar", titulo: "", instrucciones: "", video: "", items: [{ termino: "", respuesta: "" }, { termino: "", respuesta: "" }, { termino: "", respuesta: "" }] } });
    if (c === "editar") return abrir({ tipo, id, borrador: JSON.parse(JSON.stringify(lista.find((x) => x.id === id))) });
    if (c === "borrar") {
      const it = lista.find((x) => x.id === id);
      if (!confirm(`¿Eliminar ${tipo === "leccion" ? "la lección" : "la actividad"} "${it.titulo}"? El avance de los estudiantes en ella también se borra.`)) return;
      await api.eliminar(tipo, id); if (edit && edit.id === id) edit = null;
      await App.Course.load(); return render();
    }
    if (c === "mover") {
      const ids = lista.map((x) => x.id), i = ids.indexOf(id), j = i + Number(btn.dataset.dir);
      if (j < 0 || j >= ids.length) return;
      leer();
      [ids[i], ids[j]] = [ids[j], ids[i]];
      datos = await api.ordenar(tipo, dbActual(), ids);
      await App.Course.load(); paint();
      const f = $(`#c-body [data-sec="${tipo}"] [data-fila="${id}"]`); if (f) { f.classList.add("moved"); setTimeout(() => f.classList.remove("moved"), 900); }
      return;
    }
    if (c === "publicar" || c === "ocultar") {
      if (c === "ocultar" && !confirm("¿Ocultar este módulo? Los estudiantes dejarán de verlo y el módulo siguiente se desbloqueará con el anterior. Su avance no se borra.")) return;
      try { datos = await api.publicar(datos.modulo.id, c === "publicar"); }
      catch (e) { return UI.toast(e.message, "bad"); }
      await App.Course.load(); App.Views.Admin.fillModuleSelects(); paint();
      return UI.toast(c === "publicar" ? "Módulo publicado: los estudiantes ya lo ven." : "Módulo oculto.", "ok");
    }
    if (c === "eliminar-modulo") {
      if (!confirm(`¿Eliminar el módulo "${datos.modulo.nombre}" con sus lecciones, actividades y preguntas? No se puede deshacer.`)) return;
      await api.eliminarModulo(datos.modulo.id);
      await App.Course.load(); $("#c-mod").value = "1"; edit = null; await render(); return UI.toast("Módulo eliminado.", "ok");
    }
    if (c === "ir-banco") return App.Views.Admin.openBank(modActual());
    // dentro de los editores (no guardan todavía)
    leer();
    const b = edit && edit.borrador;
    if (!b) return;
    if (c === "mas-video") b.videos.push({ titulo: "", url: "" });
    if (c === "quitar-video") b.videos.splice(Number(btn.dataset.i), 1);
    if (c === "item-mas") b.items.push({ termino: "", respuesta: "" });
    if (c === "item-quitar") b.items.splice(Number(btn.dataset.i), 1);
    if (c === "item-mover") { const i = Number(btn.dataset.i), j = i + Number(btn.dataset.dir); [b.items[i], b.items[j]] = [b.items[j], b.items[i]]; }
    paint();
    if (c === "mas-video") { const v = $$("#c-body .vitem"); const u = v[v.length - 1]; if (u) u.querySelector("[data-vt]").focus(); }
    if (c === "item-mas") { const r = $$("#c-body .irow"); const u = r[r.length - 1]; if (u) u.querySelector("input").focus(); }
  }

  App.Views.Content = {
    render: () => render(true),
    init() {
      App.VideoField.init();
      $("#c-mod").addEventListener("change", async () => {
        if (edit && !confirm("Tienes un editor abierto. ¿Descartar los cambios?")) return;
        edit = null;
        try { await render(); } catch (e) { UI.toast(e.message, "bad"); }
      });
      $("#c-new-mod").addEventListener("click", () => { if (!datos) return; abrir({ tipo: "nuevo-modulo", id: null, borrador: { nombre: "", descripcion: "", nivel: "basico" } }); });
      $("#c-body").addEventListener("click", async (e) => {
        const btn = e.target.closest && e.target.closest("[data-c]");
        if (!btn || btn.disabled) return;
        try { await accion(btn); } catch (err) { UI.toast(err.message, "bad"); }
      });
      $("#c-body").addEventListener("change", (e) => { if (e.target.dataset && e.target.dataset.f === "tipo") { leer(); paint(); } });
      document.addEventListener("videofield:busy", (e) => { const b = $('#c-body [data-c="guardar"]'); if (b) b.disabled = e.detail > 0; });
    },
    reset() { datos = null; edit = null; }
  };
})(window.App);
