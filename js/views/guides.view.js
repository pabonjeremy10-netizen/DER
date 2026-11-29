/* =====================================================================
   guides.view.js — Guías de mecánica:
     · App.Views.Guias.estudiante()  → pantalla «Guías» del estudiante
     · pestaña «Guías» del docente: crear, editar, ordenar y eliminar.
   Cada guía tiene un resumen y, si el docente quiere, una explicación completa,
   enlaces a más información (manuales, artículos, informes), un video y una imagen.
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  const UI = App.UI;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const MAX_ENLACES = 6;

  /* Texto del docente → HTML seguro. Una línea en blanco separa párrafos;
     las líneas que empiezan con «- » se muestran como lista. */
  function textoHtml(t) {
    return String(t || "").trim().split(/\n\s*\n/).filter((b) => b.trim()).map((b) => {
      const lineas = b.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lineas.every((l) => /^[-•*]\s+/.test(l))) return `<ul>${lineas.map((l) => `<li>${esc(l.replace(/^[-•*]\s+/, ""))}</li>`).join("")}</ul>`;
      return `<p>${lineas.map(esc).join("<br>")}</p>`;
    }).join("");
  }
  const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } };
  const tieneMas = (g) => !!(g.contenido || g.enlaces.length || g.video || g.imagen);

  /** Tarjeta de una guía tal como la ve el estudiante. */
  function tarjeta(g, abierta) {
    const marcas = [g.contenido ? "📄 Explicación" : "", g.imagen ? "🖼 Imagen" : "", g.video ? "🎬 Video" : "", g.enlaces.length ? `🔗 ${g.enlaces.length} enlace${g.enlaces.length === 1 ? "" : "s"}` : ""].filter(Boolean);
    const cabeza = `<div class="guia-cab"><strong>${esc(g.titulo)}</strong><span class="muted">${esc(g.resumen)}</span>
      ${marcas.length ? `<span class="guia-marcas">${marcas.map((m) => `<span>${m}</span>`).join("")}</span>` : ""}</div>`;
    if (!tieneMas(g)) return `<li class="guia simple">${cabeza}</li>`;
    return `<li class="guia"><details ${abierta ? "open" : ""}><summary>${cabeza}<span class="guia-ver" aria-hidden="true">Ver guía</span></summary>
      <div class="guia-cuerpo">
        ${g.imagen ? `<div class="guia-img">${App.Imagen.html(g.imagen, g.titulo)}</div>` : ""}
        ${g.contenido ? `<div class="guia-texto">${textoHtml(g.contenido)}</div>` : ""}
        ${g.video ? `<div class="guia-video">${App.Video.html(g.video, g.titulo)}</div>` : ""}
        ${g.enlaces.length ? `<div class="guia-enlaces"><h4>Para saber más</h4>${g.enlaces.map((e) =>
          `<a class="btn small" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(e.titulo || dominio(e.url))} <span class="muted">↗</span></a>`).join("")}</div>` : ""}
        ${g.autor ? `<p class="guia-autor muted">Actualizada por ${esc(g.autor)}</p>` : ""}
      </div></details></li>`;
  }

  async function estudiante() {
    let guias = [];
    try { guias = await App.Guias.listar(); } catch (e) { return `<section class="panel"><h2>Guías de mecánica y taller</h2><p class="msg is-error">${esc(e.message)}</p></section>`; }
    return `<section class="panel"><h2>Guías de mecánica y taller</h2>
      <p class="muted">Repaso rápido de cada sistema de la moto. Abre una guía para ver la explicación completa, imágenes, videos y enlaces que dejó tu docente.</p>
      ${guias.length ? `<ul class="guias">${guias.map((g) => tarjeta(g)).join("")}</ul>` : `<p class="muted">Tu docente todavía no ha publicado guías.</p>`}</section>`;
  }

  /* ======================= Pestaña del docente ======================= */
  let lista = [], edit = null;   // edit = { id|null, d: {titulo, resumen, contenido, enlaces, video, imagen}, vista }

  const aviso = (t, error) => { const p = $("#g-msg"); if (!p) return; p.textContent = t; p.classList.toggle("is-error", !!error); p.classList.toggle("is-ok", !error && !!t); };

  function pintarLista() {
    $("#g-list").innerHTML = lista.length ? lista.map((g, i) => `<li class="g-item ${edit && edit.id === g.id ? "editando" : ""}">
        <span class="b-num small">${i + 1}</span>
        <div class="g-txt"><strong>${esc(g.titulo)}</strong><span class="muted">${esc(g.resumen)}</span>
          <span class="guia-marcas">${g.contenido ? "<span>📄 Texto</span>" : ""}${g.imagen ? "<span>🖼 Imagen</span>" : ""}${g.video ? "<span>🎬 Video</span>" : ""}${g.enlaces.length ? `<span>🔗 ${g.enlaces.length}</span>` : ""}${tieneMas(g) ? "" : '<span class="vacia">Solo resumen</span>'}</span></div>
        <div class="g-acc">
          <button type="button" class="iconbtn" data-g="subir" data-id="${g.id}" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
          <button type="button" class="iconbtn" data-g="bajar" data-id="${g.id}" ${i === lista.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
          <button type="button" class="btn small" data-g="editar" data-id="${g.id}">✏️ Editar</button>
          <button type="button" class="btn small danger" data-g="borrar" data-id="${g.id}">🗑</button>
        </div></li>`).join("") : `<li class="muted">No hay guías. Crea la primera con «+ Nueva guía».</li>`;
  }

  function formulario() {
    const d = edit.d;
    return `<div class="g-form panel-sub">
      <h3>${edit.id ? "Editar guía" : "Nueva guía"}</h3>
      <label class="field"><span>Título</span><input data-gf="titulo" maxlength="120" value="${esc(d.titulo)}" placeholder="Ej.: Sistema eléctrico"></label>
      <label class="field"><span>Resumen <small class="muted">(una frase; es lo que se ve en la lista)</small></span><input data-gf="resumen" maxlength="300" value="${esc(d.resumen)}"></label>
      <label class="field"><span>Explicación completa <small class="muted">(opcional)</small></span>
        <textarea data-gf="contenido" rows="8" maxlength="8000" placeholder="Explica el sistema con más detalle.&#10;&#10;Deja una línea en blanco para separar párrafos.&#10;- Empieza una línea con guion para hacer una lista">${esc(d.contenido)}</textarea></label>
      <fieldset class="b-fs"><legend>Enlaces para saber más <small>(opcional)</small></legend>
        <p class="hint">Un manual del fabricante, un informe, un artículo, una carpeta de Drive con más material… Se abren en otra pestaña.</p>
        ${d.enlaces.map((e, i) => `<div class="b-row g-enlace">
          <input data-gl="titulo" data-i="${i}" maxlength="120" value="${esc(e.titulo)}" placeholder="Nombre (ej.: Manual Pulsar NS200)">
          <input data-gl="url" data-i="${i}" maxlength="500" value="${esc(e.url)}" placeholder="https://…">
          <button type="button" class="iconbtn" data-g="enlace-quitar" data-i="${i}" aria-label="Quitar enlace">✕</button></div>`).join("")}
        ${d.enlaces.length < MAX_ENLACES ? `<button type="button" class="b-add small" data-g="enlace-mas">+ Agregar enlace</button>` : ""}
      </fieldset>
      <fieldset class="b-fs g-video"><legend>Video <small>(opcional)</small></legend>${App.VideoField.html({ value: d.video })}</fieldset>
      <fieldset class="b-fs g-imagen"><legend>Imagen <small>(opcional)</small></legend>${App.ImageField.html({ value: d.imagen })}</fieldset>
      <div class="cta-row">
        <button type="button" class="btn primary" data-g="guardar">${edit.id ? "Guardar cambios" : "Crear guía"}</button>
        <button type="button" class="btn" data-g="vista">${edit.vista ? "Ocultar vista previa" : "👁 Vista del estudiante"}</button>
        <button type="button" class="btn" data-g="cancelar">Cancelar</button>
      </div>
      <div id="g-prev">${edit.vista ? `<p class="hint">Así lo verá el estudiante:</p><ul class="guias">${tarjeta({ ...d, enlaces: d.enlaces.filter((e) => e.url.trim()), autor: null }, true)}</ul>` : ""}</div>
    </div>`;
  }

  function leer() {
    if (!edit) return;
    const caja = $("#g-editor");
    $$("[data-gf]", caja).forEach((el) => { edit.d[el.dataset.gf] = el.value; });
    $$("[data-gl]", caja).forEach((el) => { edit.d.enlaces[Number(el.dataset.i)][el.dataset.gl] = el.value; });
    edit.d.video = App.VideoField.value($(".g-video", caja));
    edit.d.imagen = App.ImageField.value($(".g-imagen", caja));
  }

  function pintarEditor(enfocar) {
    const caja = $("#g-editor");
    caja.innerHTML = edit ? formulario() : "";
    $("#g-new").hidden = !!edit;
    if (!edit) return;
    App.VideoField.refresh(); App.ImageField.refresh();
    if (enfocar) { caja.scrollIntoView({ behavior: "smooth", block: "start" }); const t = $("[data-gf=titulo]", caja); if (t) t.focus({ preventScroll: true }); }
  }

  function abrir(g) {
    edit = { id: g ? g.id : null, vista: false, d: g ? { titulo: g.titulo, resumen: g.resumen, contenido: g.contenido, enlaces: g.enlaces.map((e) => ({ ...e })), video: g.video, imagen: g.imagen }
      : { titulo: "", resumen: "", contenido: "", enlaces: [], video: "", imagen: "" } };
    aviso(""); pintarEditor(true); pintarLista();
  }

  async function mover(id, dir) {
    const i = lista.findIndex((g) => g.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    const ids = lista.map((g) => g.id); [ids[i], ids[j]] = [ids[j], ids[i]];
    lista = await App.Guias.ordenar(ids); pintarLista();
  }

  async function accion(b) {
    const a = b.dataset.g, id = Number(b.dataset.id);
    if (a === "nueva") return abrir(null);
    if (a === "editar") return abrir(lista.find((g) => g.id === id));
    if (a === "subir" || a === "bajar") return mover(id, a === "subir" ? -1 : 1);
    if (a === "borrar") {
      const g = lista.find((x) => x.id === id);
      if (!g || !window.confirm(`¿Eliminar la guía «${g.titulo}»? Los estudiantes dejarán de verla.`)) return;
      await App.Guias.eliminar(id);
      if (edit && edit.id === id) { edit = null; pintarEditor(); }
      lista = await App.Guias.listar(); pintarLista(); UI.toast("Guía eliminada.", "ok"); return;
    }
    if (!edit) return;
    leer();
    if (a === "enlace-mas") { edit.d.enlaces.push({ titulo: "", url: "" }); pintarEditor(); const u = $$("#g-editor [data-gl=titulo]").pop(); if (u) u.focus(); return; }
    if (a === "enlace-quitar") { edit.d.enlaces.splice(Number(b.dataset.i), 1); return pintarEditor(); }
    if (a === "vista") { edit.vista = !edit.vista; pintarEditor(); if (edit.vista) $("#g-prev").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
    if (a === "cancelar") { edit = null; pintarEditor(); pintarLista(); return; }
    if (a === "guardar") {
      if (App.VideoField.busy() || App.ImageField.busy()) return aviso("Espera a que termine de subir el archivo.", true);
      const d = edit.d, cuerpo = { ...d, enlaces: d.enlaces.filter((e) => e.url.trim() || e.titulo.trim()) };
      if (cuerpo.enlaces.some((e) => !e.url.trim())) return aviso("A un enlace le falta la dirección (https://…).", true);
      const malo = cuerpo.enlaces.find((e) => !/^https?:\/\/\S+$/i.test(e.url.trim()));
      if (malo) return aviso(`El enlace «${malo.url.trim().slice(0, 60)}» no es válido: debe empezar por https://`, true);
      b.disabled = true; aviso("Guardando…");
      try {
        const g = edit.id ? await App.Guias.actualizar(edit.id, cuerpo) : await App.Guias.crear(cuerpo);
        edit = null; pintarEditor();
        lista = await App.Guias.listar(); pintarLista();
        aviso(`Guía «${g.titulo}» guardada. Los estudiantes ya la ven así.`);
      } catch (e) { b.disabled = false; aviso(e.message, true); }
    }
  }

  App.Views.Guias = {
    estudiante, textoHtml,
    async render() {
      lista = await App.Guias.listar();
      pintarLista(); pintarEditor();
    },
    init() {
      $("#tab-guias").addEventListener("click", (e) => {
        const b = e.target.closest("[data-g]");
        if (b && !b.disabled) accion(b).catch((err) => { aviso(err.message, true); UI.toast(err.message, "bad"); });
      });
    }
  };
})(window.App);
