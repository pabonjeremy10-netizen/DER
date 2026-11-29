/* =====================================================================
   builder.view.js — "Módulos del curso": un solo lugar para armar cada módulo.

   Izquierda: la lista de módulos (+ Nuevo módulo).
   Derecha: el módulo elegido, en el mismo orden en que lo recorre el estudiante:
       ① Lecciones  →  ② Actividades  →  ③ Evaluación  →  ④ Desafío 3D
   Todo se crea, edita, ordena y elimina desde aquí. Los formularios se abren
   en un panel lateral con dos pestañas: "Editar" y "Vista del estudiante".
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$, esc } = App.Utils;
  const UI = App.UI;

  const NIVELES = { basico: "Básico", intermedio: "Intermedio", avanzado: "Avanzado" };
  const NIVEL_TXT = { basico: "Para empezar desde cero.", intermedio: "Requiere lo visto en módulos anteriores.", avanzado: "Diagnóstico y análisis de fallas." };
  const T_ACT = { relacionar: "Relacionar", ordenar: "Ordenar pasos" };
  const T_ACT_TXT = { relacionar: "El estudiante une cada elemento con su respuesta correcta.", ordenar: "El estudiante numera los pasos en el orden correcto." };
  const T_PREG = { opcion: "Selección múltiple", vf: "Verdadero o falso", situacion: "Situación" };
  const T_PREG_TXT = { opcion: "Varias opciones, una correcta.", vf: "Solo Verdadero o Falso.", situacion: "Un caso práctico con varias opciones." };
  const NOMBRE = { modulo: "módulo", leccion: "lección", actividad: "actividad", pregunta: "pregunta" };

  let selDb = null;          // id (base de datos) del módulo abierto
  let datos = null;          // { modulo, lecciones, actividades } del módulo abierto
  let banco = [];            // preguntas de su evaluación
  let cajon = null;          // editor abierto: { kind, id, draft, dirty }

  /* ================= Utilidades ================= */
  const mods = () => App.Course.modules();
  const modCliente = () => mods().find((m) => m.dbId === selDb);
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const clon = (o) => JSON.parse(JSON.stringify(o));

  // Diálogo de confirmación propio (más claro que el del navegador).
  function confirmar({ titulo, texto, ok = "Aceptar", peligro = false }) {
    return new Promise((resolve) => {
      const box = $("#confirm"), si = $("#confirm-yes"), no = $("#confirm-no");
      $("#confirm-title").textContent = titulo; $("#confirm-text").textContent = texto;
      si.textContent = ok; si.classList.toggle("danger-solid", peligro);
      box.hidden = false; App.Motion.enterModal($(".confirm-box")); (peligro ? no : si).focus();
      const fin = (v) => { box.hidden = true; si.onclick = no.onclick = box.onkeydown = null; resolve(v); };
      si.onclick = () => fin(true); no.onclick = () => fin(false);
      box.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); fin(false); } };
    });
  }

  /* ================= Datos ================= */
  async function cargar() {
    await App.Course.load();
    if (!mods().length) { datos = null; banco = []; return; }
    if (!mods().some((m) => m.dbId === selDb)) selDb = mods()[0].dbId;
    const [c, b] = await Promise.all([App.Api.get("/contenido/" + selDb), App.Exams.bankOf(modCliente().id)]);
    datos = c; banco = b;
  }

  async function refrescar(resaltar) {
    await cargar();
    pintar();
    if (resaltar) {
      const el = $(`#b-main [data-item="${resaltar}"]`);
      if (el) { el.classList.add("flash"); el.scrollIntoView({ block: "nearest", behavior: "smooth" }); setTimeout(() => el.classList.remove("flash"), 1600); }
    }
  }

  /* ================= Dibujo ================= */
  function pintar() {
    pintarLista();
    if (!datos) { $("#b-main").innerHTML = `<div class="b-empty-all"><h2>Aún no hay módulos</h2><p class="muted">Crea el primero con el botón <b>+ Nuevo módulo</b>.</p></div>`; return; }
    const m = datos.modulo, n = modCliente().id, umbral = App.Progress.umbral();
    const listo = { lecciones: datos.lecciones.length > 0, preguntas: banco.length > 0 };
    const def = m.tieneDesafio ? App.Challenges.forModule(n) : null;

    $("#b-main").innerHTML = `
      <header class="b-head">
        <div>
          <p class="eyebrow">Módulo ${n} · Nivel ${esc(NIVELES[m.nivel] || m.nivel)}</p>
          <h2>${esc(m.nombre)}</h2>
          <p class="muted">${esc(m.descripcion || "Sin objetivo escrito.")}</p>
        </div>
        <button class="btn" data-b="edit-mod">✏️ Editar datos del módulo</button>
      </header>

      ${m.publicado
        ? `<div class="b-status ok"><span class="dot"></span><div><b>Publicado.</b> Los estudiantes ven este módulo.</div><button class="btn small" data-b="ocultar">Ocultar</button></div>`
        : `<div class="b-status draft"><span class="dot"></span><div><b>Borrador.</b> Los estudiantes todavía no lo ven. Para publicarlo necesita:
             <ul class="b-check"><li class="${listo.lecciones ? "ok" : ""}">${listo.lecciones ? "✓" : "○"} Al menos 1 lección</li><li class="${listo.preguntas ? "ok" : ""}">${listo.preguntas ? "✓" : "○"} Al menos 1 pregunta en la evaluación</li></ul></div>
             <button class="btn primary" data-b="publicar" ${listo.lecciones && listo.preguntas ? "" : "disabled"}>Publicar módulo</button></div>`}

      <nav class="b-steps" aria-label="Partes del módulo">
        <a href="#b-sec-leccion"><span>1</span>Lecciones <b>${datos.lecciones.length}</b></a><i aria-hidden="true">→</i>
        <a href="#b-sec-actividad"><span>2</span>Actividades <b>${datos.actividades.length}</b></a><i aria-hidden="true">→</i>
        <a href="#b-sec-pregunta"><span>3</span>Evaluación <b>${banco.length}</b></a><i aria-hidden="true">→</i>
        <a href="#b-sec-desafio"><span>4</span>Desafío 3D</a>
      </nav>
      <p class="hint b-steps-hint">Este es el camino del estudiante dentro del módulo, en este orden.</p>

      ${seccion("leccion", 1, "Lecciones", "Lo que el estudiante lee y ve (texto, ideas clave y videos) antes de practicar.", datos.lecciones,
        (l) => [plural(l.contenido ? l.contenido.split(/\n\n/).length : 0, "párrafo", "párrafos"), l.claves.length ? plural(l.claves.length, "idea clave", "ideas clave") : "", l.videos.length ? "▶ " + plural(l.videos.length, "video", "videos") : "", (l.imagenes || []).length ? "🖼 " + plural(l.imagenes.length, "imagen", "imágenes") : ""])}
      ${seccion("actividad", 2, "Actividades de aprendizaje", "Práctica para afianzar lo aprendido. Son opcionales.", datos.actividades,
        (a) => [T_ACT[a.tipo] || a.tipo, plural(a.items.length, "elemento", "elementos"), a.video ? "▶ Con video" : "", a.imagen ? "🖼 Con imagen" : ""])}
      ${seccion("pregunta", 3, "Evaluación", `Preguntas del examen final del módulo. Se presentan todas, en este orden. Para aprobar se necesita el ${umbral} % (se cambia en Ajustes).`, banco.map((q) => ({ ...q, titulo: q.enunciado })),
        (q) => [T_PREG[q.tipo] || q.tipo, "✓ " + ((q.opciones.find((o) => o.correcta) || {}).texto || "—"), q.video ? "▶ Con video" : "", q.imagen ? "🖼 Con imagen" : ""])}

      <section class="b-sec" id="b-sec-desafio">
        <header class="b-sec-head"><span class="b-step">4</span><div><h3>Desafío en el simulador 3D</h3>
          <p class="muted">${m.tieneDesafio ? "Práctica final: el estudiante diagnostica y repara una falla en la moto 3D." : "Este módulo no tiene desafío 3D: el estudiante lo completa al aprobar la evaluación."}</p></div></header>
        ${def ? `<div class="b-chal"><div><b>${esc(def.titulo)}</b> · ${esc(def.nivel)}<p class="muted">${esc(def.situacion)}</p></div><button class="btn" data-b="probar" data-chal="${esc(def.id)}">▶ Probar desafío</button></div>` : ""}
      </section>`;
  }

  function seccion(kind, paso, titulo, ayuda, items, meta) {
    const filas = items.map((it, i) => `
      <li class="b-item" data-item="${kind}-${it.id}">
        <span class="b-num">${i + 1}</span>
        <button class="b-open" data-b="abrir" data-kind="${kind}" data-id="${it.id}" title="Editar">
          <b>${esc(it.titulo)}</b>
          <span class="b-meta">${meta(it).filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join("")}</span>
        </button>
        <div class="b-acts">
          <button class="iconbtn" data-b="mover" data-kind="${kind}" data-id="${it.id}" data-dir="-1" ${i === 0 ? "disabled" : ""} title="Subir" aria-label="Subir ${NOMBRE[kind]} ${i + 1}">↑</button>
          <button class="iconbtn" data-b="mover" data-kind="${kind}" data-id="${it.id}" data-dir="1" ${i === items.length - 1 ? "disabled" : ""} title="Bajar" aria-label="Bajar ${NOMBRE[kind]} ${i + 1}">↓</button>
          <button class="iconbtn" data-b="abrir" data-kind="${kind}" data-id="${it.id}" title="Editar" aria-label="Editar ${NOMBRE[kind]} ${i + 1}">✏️</button>
          <button class="iconbtn danger" data-b="borrar" data-kind="${kind}" data-id="${it.id}" title="Eliminar" aria-label="Eliminar ${NOMBRE[kind]} ${i + 1}">🗑</button>
        </div>
      </li>`).join("");
    return `<section class="b-sec" id="b-sec-${kind}">
      <header class="b-sec-head"><span class="b-step">${paso}</span><div><h3>${titulo} <small>(${items.length})</small></h3><p class="muted">${ayuda}</p></div></header>
      ${items.length ? `<ol class="b-list">${filas}</ol>` : `<p class="b-none">Todavía no hay ${kind === "leccion" ? "lecciones" : kind === "actividad" ? "actividades" : "preguntas"} en este módulo.</p>`}
      <button class="b-add" data-b="nuevo" data-kind="${kind}">+ Agregar ${NOMBRE[kind]}</button>
    </section>`;
  }

  function pintarLista() {
    $("#b-mods").innerHTML = mods().map((m) => `<li><button class="b-mod ${m.dbId === selDb ? "active" : ""} ${m.publicado === false ? "draft" : ""}" data-b="modulo" data-db="${m.dbId}" aria-current="${m.dbId === selDb}">
        <span class="b-mod-num">${m.id}</span>
        <span class="b-mod-txt"><b>${esc(m.titulo)}</b><small>${m.publicado === false ? "Borrador" : "Publicado"} · ${plural(m.lecciones.length, "lección", "lecciones")} · ${plural(m.numPreguntas, "pregunta", "preguntas")}</small></span>
      </button></li>`).join("");
  }

  /* ================= Panel lateral (editor) ================= */
  const campo = (etiqueta, control, ayuda) => `<label class="field"><span>${etiqueta}</span>${control}</label>${ayuda ? `<p class="hint">${ayuda}</p>` : ""}`;
  const tarjetas = (nombre, opciones, textos, actual) => `<div class="cards-pick" role="radiogroup">${Object.keys(opciones).map((k) => `
      <label class="pick ${k === actual ? "on" : ""}"><input type="radio" name="${nombre}" value="${k}" ${k === actual ? "checked" : ""}><b>${opciones[k]}</b><small>${textos[k]}</small></label>`).join("")}</div>`;

  function formulario() {
    const d = cajon.draft;
    if (cajon.kind === "modulo") return `
      ${campo("Nombre del módulo", `<input data-f="nombre" maxlength="100" value="${esc(d.nombre)}" placeholder="Ej.: Motos automáticas">`)}
      ${campo("Objetivo (qué aprenderá el estudiante)", `<textarea data-f="descripcion" rows="3" maxlength="1000">${esc(d.descripcion)}</textarea>`)}
      <div class="field"><span>Nivel</span>${tarjetas("nivel", NIVELES, NIVEL_TXT, d.nivel)}</div>
      ${cajon.id ? "" : `<p class="hint">El módulo se crea como <b>borrador</b> y queda después del último. Luego le agregas lecciones, actividades y preguntas, y lo publicas cuando esté listo.</p>`}`;

    if (cajon.kind === "leccion") return `
      ${campo("Título de la lección", `<input data-f="titulo" maxlength="150" value="${esc(d.titulo)}" placeholder="Ej.: Sistema de frenos">`)}
      ${campo("Contenido", `<textarea data-f="contenido" rows="12" class="grow">${esc(d.contenido)}</textarea>`, "Escribe la explicación. Para separar párrafos deja una línea en blanco.")}
      <fieldset class="b-fs"><legend>Ideas clave <small>(opcional)</small></legend>
        <p class="hint">Frases cortas que el estudiante debe recordar. Aparecen en un recuadro al final de la lección.</p>
        ${d.claves.map((c, i) => `<div class="b-row"><input data-clave value="${esc(c)}" maxlength="300" placeholder="Idea clave ${i + 1}"><button type="button" class="iconbtn" data-d="quitar-clave" data-i="${i}" aria-label="Quitar idea">✕</button></div>`).join("")}
        <button type="button" class="b-add small" data-d="mas-clave">+ Agregar idea clave</button>
      </fieldset>
      <fieldset class="b-fs"><legend>Videos <small>(opcional)</small></legend>
        <p class="hint">Sube un video desde tu computador o pega un enlace de YouTube, Vimeo o Google Drive. Se muestran después del texto.</p>
        ${d.videos.map((v, i) => `<div class="b-video" data-video="${i}">
            <div class="b-video-head"><b>Video ${i + 1}</b><button type="button" class="btn small" data-d="quitar-video" data-i="${i}">Quitar</button></div>
            ${campo("Título (opcional)", `<input data-vt maxlength="150" value="${esc(v.titulo || "")}" placeholder="Ej.: Así funciona el freno de disco">`)}
            ${App.VideoField.html({ value: v.url })}
          </div>`).join("")}
        <button type="button" class="b-add small" data-d="mas-video">+ Agregar video</button>
      </fieldset>
      <fieldset class="b-fs"><legend>Imágenes <small>(opcional)</small></legend>
        <p class="hint">Fotos, diagramas o capturas que acompañan la lección. Súbelas desde tu computador (cualquier formato de imagen) o pega un enlace. El estudiante puede tocarlas para verlas en grande.</p>
        ${(d.imagenes || []).map((im, i) => `<div class="b-image" data-imagen="${i}">
            <div class="b-video-head"><b>Imagen ${i + 1}</b><button type="button" class="btn small" data-d="quitar-imagen" data-i="${i}">Quitar</button></div>
            ${campo("Descripción (opcional)", `<input data-imt maxlength="200" value="${esc(im.titulo || "")}" placeholder="Ej.: Partes de la bujía">`)}
            ${App.ImageField.html({ value: im.url })}
          </div>`).join("")}
        <div class="upload-row">
          <button type="button" class="b-add small" data-d="mas-imagen">+ Agregar imagen</button>
          <label class="btn small upload-btn"><input type="file" multiple data-b-imgs accept="${App.ImageField.ACCEPT}">⬆ Subir varias imágenes a la vez</label>
        </div>
        <p class="msg" data-b-imgs-msg role="status"></p>
      </fieldset>`;

    if (cajon.kind === "actividad") {
      const ord = d.tipo === "ordenar";
      return `
      <div class="field"><span>Tipo de actividad</span>${tarjetas("tipo", T_ACT, T_ACT_TXT, d.tipo)}</div>
      ${campo("Título", `<input data-f="titulo" maxlength="150" value="${esc(d.titulo)}" placeholder="${ord ? "Ej.: Ordena el cambio de aceite" : "Ej.: Relaciona cada pieza con su sistema"}">`)}
      ${campo("Instrucciones para el estudiante", `<textarea data-f="instrucciones" rows="2" maxlength="1000">${esc(d.instrucciones)}</textarea>`)}
      <fieldset class="b-fs"><legend>${ord ? "Pasos, en el orden correcto" : "Parejas: elemento → respuesta correcta"}</legend>
        <p class="hint">${ord ? "Escríbelos en el orden correcto (usa ↑ ↓ para moverlos). Al estudiante le aparecerán desordenados." : "El estudiante verá cada elemento y elegirá su respuesta de una lista. Una respuesta se puede repetir en varios elementos."}</p>
        ${ord ? "" : `<div class="b-row b-row-head"><span>Elemento</span><span>Respuesta correcta</span><span></span></div>`}
        ${d.items.map((it, i) => `<div class="b-row ${ord ? "ord" : "pair"}">
            ${ord ? `<span class="b-num small">${i + 1}</span>` : ""}
            <input data-it="termino" value="${esc(it.termino)}" maxlength="500" placeholder="${ord ? "Paso " + (i + 1) : "Ej.: Bujía"}">
            ${ord ? `<button type="button" class="iconbtn" data-d="item-mover" data-i="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir paso">↑</button><button type="button" class="iconbtn" data-d="item-mover" data-i="${i}" data-dir="1" ${i === d.items.length - 1 ? "disabled" : ""} aria-label="Bajar paso">↓</button>`
                  : `<input data-it="respuesta" value="${esc(it.respuesta)}" maxlength="255" placeholder="Ej.: Sistema eléctrico">`}
            <button type="button" class="iconbtn" data-d="item-quitar" data-i="${i}" aria-label="Quitar">✕</button></div>`).join("")}
        <button type="button" class="b-add small" data-d="item-mas">+ Agregar ${ord ? "paso" : "pareja"}</button>
      </fieldset>
      <fieldset class="b-fs"><legend>Video <small>(opcional)</small></legend>
        <p class="hint">Si la actividad pregunta sobre un video, agrégalo aquí: el estudiante lo verá encima de la actividad.</p>
        ${App.VideoField.html({ value: d.video })}
      </fieldset>
      <fieldset class="b-fs b-img-fs"><legend>Imagen <small>(opcional)</small></legend>
        <p class="hint">Por ejemplo, la foto de una pieza que el estudiante debe reconocer. Se muestra encima de la actividad.</p>
        ${App.ImageField.html({ value: d.imagen })}
      </fieldset>`;
    }

    // pregunta
    const vf = d.tipo === "vf";
    return `
      <div class="field"><span>Tipo de pregunta</span>${tarjetas("tipo", T_PREG, T_PREG_TXT, d.tipo)}</div>
      ${campo("Pregunta", `<textarea data-f="enunciado" rows="3">${esc(d.enunciado)}</textarea>`)}
      <fieldset class="b-fs"><legend>Opciones de respuesta</legend>
        <p class="hint">${vf ? "Marca cuál es la correcta." : "Escribe las opciones y marca con el círculo la correcta."}</p>
        ${d.opciones.map((o, i) => `<div class="b-row opt ${o.correcta ? "correct" : ""}">
            <label class="b-ok" title="Marcar como correcta"><input type="radio" name="b-ok" value="${i}" ${o.correcta ? "checked" : ""}><span>${o.correcta ? "✓ Correcta" : "Marcar"}</span></label>
            <input data-op value="${esc(o.texto)}" ${vf ? "readonly" : ""} placeholder="Opción ${i + 1}" maxlength="500">
            ${vf || d.opciones.length <= 2 ? "" : `<button type="button" class="iconbtn" data-d="op-quitar" data-i="${i}" aria-label="Quitar opción">✕</button>`}</div>`).join("")}
        ${vf || d.opciones.length >= 6 ? "" : `<button type="button" class="b-add small" data-d="op-mas">+ Agregar opción</button>`}
      </fieldset>
      ${campo("Retroalimentación", `<textarea data-f="explicacion" rows="2">${esc(d.explicacion)}</textarea>`, "La explicación que verá el estudiante al revisar su resultado.")}
      <fieldset class="b-fs"><legend>Video de apoyo <small>(opcional)</small></legend>
        <p class="hint">Si la pregunta es sobre un video, el estudiante lo verá encima de las opciones.</p>
        ${App.VideoField.html({ value: d.video })}
      </fieldset>
      <fieldset class="b-fs b-img-fs"><legend>Imagen <small>(opcional)</small></legend>
        <p class="hint">Por ejemplo: «¿Qué pieza es esta?». El estudiante la verá encima de las opciones y puede ampliarla.</p>
        ${App.ImageField.html({ value: d.imagen })}
      </fieldset>
      ${cajon.id ? "" : campo("Posición en la evaluación", `<select data-f="pos">${Array.from({ length: banco.length + 1 }, (_, i) => `<option value="${i + 1}" ${Number(d.pos) === i + 1 ? "selected" : ""}>Pregunta ${i + 1}${i === banco.length ? " (al final)" : ""}</option>`).join("")}</select>`)}`;
  }

  // Lo que verá el estudiante (pestaña "Vista del estudiante").
  function vistaPrevia() {
    leer();
    const d = cajon.draft;
    if (cajon.kind === "leccion") {
      const pars = String(d.contenido || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      return `<article class="lesson preview-box"><h1>${esc(d.titulo || "Sin título")}</h1>${UI.paragraphs(pars)}
        ${d.videos.filter((v) => v.url).length ? `<div class="lesson-videos"><h3>Mira y aprende</h3><div class="video-grid">${d.videos.filter((v) => v.url).map((v) => App.Video.html(v.url, v.titulo)).join("")}</div></div>` : ""}
        ${App.Imagen.galeria(d.imagenes)}
        ${d.claves.filter(Boolean).length ? `<aside class="keys"><h3>Ideas clave</h3><ul>${d.claves.filter(Boolean).map((c) => `<li>${esc(c)}</li>`).join("")}</ul></aside>` : ""}</article>`;
    }
    if (cajon.kind === "actividad") {
      const items = d.items.filter((i) => i.termino.trim());
      const opciones = d.tipo === "ordenar" ? items.map((_, i) => String(i + 1)) : [...new Set(items.map((i) => i.respuesta.trim()).filter(Boolean))];
      const mezcla = d.tipo === "ordenar" ? items.slice().reverse() : items;
      return `<div class="preview-box"><h1>${esc(d.titulo || "Sin título")}</h1><p class="muted">${esc(d.instrucciones)}</p>
        ${d.video ? `<div class="qvideo">${App.Video.html(d.video)}</div>` : ""}
        ${d.imagen ? `<div class="qimg">${App.Imagen.html(d.imagen)}</div>` : ""}
        <div class="arows">${mezcla.map((i) => `<div class="arow"><span>${esc(i.termino)}</span><select disabled><option>${d.tipo === "ordenar" ? "Posición…" : "Elige…"}</option>${opciones.map((o) => `<option>${esc(o)}</option>`).join("")}</select><span></span></div>`).join("")}</div>
        <p class="hint">${d.tipo === "ordenar" ? "Los pasos aparecen desordenados para el estudiante." : `Opciones de la lista: ${opciones.map(esc).join(" · ") || "—"}`}</p></div>`;
    }
    if (cajon.kind === "pregunta") return `<div class="preview-box exam">
        <p class="qtype">${esc(T_PREG[d.tipo] || "Pregunta")}</p><h2 class="qtext">${esc(d.enunciado || "Sin enunciado")}</h2>
        ${d.video ? `<div class="qvideo">${App.Video.html(d.video)}</div>` : ""}
        ${d.imagen ? `<div class="qimg">${App.Imagen.html(d.imagen)}</div>` : ""}
        <div class="opts">${d.opciones.map((o) => `<label class="opt ${o.correcta ? "sel" : ""}"><input type="radio" disabled ${o.correcta ? "checked" : ""}><span>${esc(o.texto || "—")}${o.correcta ? " <b class=\"ok-t\">✓ correcta</b>" : ""}</span></label>`).join("")}</div>
        <p class="hint"><b>Retroalimentación:</b> ${esc(d.explicacion || "—")}</p></div>`;
    return "";
  }

  // Pasa lo escrito en el formulario al borrador (para no perderlo al redibujar).
  function leer() {
    const body = $("#drawer-body");
    if (!cajon || !body.querySelector("[data-form]")) return;
    const d = cajon.draft;
    $$("[data-f]", body).forEach((el) => { d[el.dataset.f] = el.value; });
    const radio = (n) => { const r = body.querySelector(`input[name="${n}"]:checked`); return r ? r.value : undefined; };
    if (cajon.kind === "modulo") d.nivel = radio("nivel") || d.nivel;
    if (cajon.kind === "leccion") {
      d.claves = $$("[data-clave]", body).map((i) => i.value);
      d.videos = $$(".b-video", body).map((v) => ({ titulo: v.querySelector("[data-vt]").value.trim(), url: App.VideoField.value(v) }));
      d.imagenes = $$(".b-image", body).map((v) => ({ titulo: v.querySelector("[data-imt]").value.trim(), url: App.ImageField.value(v) }));
    }
    if (cajon.kind === "actividad") {
      d.tipo = radio("tipo") || d.tipo;
      d.items = $$(".b-row.ord, .b-row.pair", body).map((r) => ({ termino: r.querySelector('[data-it="termino"]').value, respuesta: (r.querySelector('[data-it="respuesta"]') || {}).value || "" }));
      d.video = App.VideoField.value(body.querySelector(".vfield").parentNode);
      d.imagen = App.ImageField.value(body.querySelector(".b-img-fs"));
    }
    if (cajon.kind === "pregunta") {
      d.tipo = radio("tipo") || d.tipo;
      const ok = Number(radio("b-ok"));
      d.opciones = $$("[data-op]", body).map((i, k) => ({ texto: i.value, correcta: k === ok }));
      d.video = App.VideoField.value(body.querySelector(".vfield").parentNode);
      d.imagen = App.ImageField.value(body.querySelector(".b-img-fs"));
    }
  }

  function pintarCajon(tab = "edit") {
    const body = $("#drawer-body"), tieneVista = cajon.kind !== "modulo";
    $("#drawer-tabs").hidden = !tieneVista;
    $$("#drawer-tabs [data-dtab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.dtab === tab)));
    if (tab === "preview") { body.innerHTML = vistaPrevia(); return; }
    body.innerHTML = `<div data-form>${formulario()}</div>`;
    $$("textarea.grow", body).forEach(crecer);
    App.VideoField.refresh();
    App.ImageField.refresh();
  }
  const crecer = (t) => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 4, 560) + "px"; };

  function abrirCajon(kind, id, draft) {
    cajon = { kind, id, draft, dirty: false };
    const lista = { leccion: datos && datos.lecciones, actividad: datos && datos.actividades, pregunta: banco }[kind] || [];
    const pos = id ? lista.findIndex((x) => x.id === id) + 1 : 0;
    $("#drawer-kicker").textContent = kind === "modulo" ? (id ? "Módulo " + modCliente().id : "Curso") : `Módulo ${modCliente().id} · ${{ leccion: "Lecciones", actividad: "Actividades", pregunta: "Evaluación" }[kind]}`;
    $("#drawer-title").textContent = id ? `Editar ${NOMBRE[kind]}${pos ? " " + pos : ""}` : `Nueva ${NOMBRE[kind]}`.replace("Nueva módulo", "Nuevo módulo");
    const m = datos && datos.modulo;
    const borrable = id && (kind !== "modulo" || (!m.publicado && !m.usadoPorEstudiantes && !m.tieneDesafio));
    $("#drawer-del").hidden = !borrable;
    $("#drawer-save").textContent = id ? "Guardar cambios" : kind === "modulo" ? "Crear módulo" : `Agregar ${NOMBRE[kind]}`;
    $("#drawer-save").disabled = App.VideoField.busy() || App.ImageField.busy();
    $("#drawer-msg").textContent = "";
    pintarCajon("edit");
    $("#drawer").hidden = false;
    document.body.classList.add("drawer-open");
    App.Motion.drawer($(".drawer-panel"));
    const primero = $("#drawer-body input:not([type=radio]):not([type=file]), #drawer-body textarea");
    if (primero) primero.focus({ preventScroll: true });
  }

  async function cerrarCajon(forzar) {
    if (!cajon) return;
    if (!forzar && (App.VideoField.busy() || App.ImageField.busy()) && !(await confirmar({ titulo: "Hay un archivo subiéndose", texto: "Si cierras ahora se cancela la subida. ¿Cerrar de todas formas?", ok: "Cerrar", peligro: true }))) return;
    if (!forzar && cajon.dirty && !(await confirmar({ titulo: "¿Descartar los cambios?", texto: "Hiciste cambios que no se han guardado.", ok: "Descartar", peligro: true }))) return;
    cajon = null;
    $("#drawer").hidden = true;
    document.body.classList.remove("drawer-open");
    $("#drawer-body").innerHTML = "";
  }

  const msgCajon = (t, error) => { const p = $("#drawer-msg"); p.textContent = t; p.classList.toggle("is-error", !!error); if (error) App.Motion.shake(p); };

  /* ================= Guardar y eliminar ================= */
  async function guardar() {
    if (App.VideoField.busy() || App.ImageField.busy()) return msgCajon("Espera a que termine de subir el archivo.", true);
    leer();
    const { kind, id } = cajon, d = cajon.draft, mod = selDb;
    const boton = $("#drawer-save"); boton.disabled = true; msgCajon("Guardando…");
    let resaltar = null;
    try {
      if (kind === "modulo") {
        const cuerpo = { nombre: d.nombre, descripcion: d.descripcion, nivel: d.nivel };
        if (id) await App.Api.put("/modulos/" + id, cuerpo);
        else { const r = await App.Api.post("/modulos", cuerpo); selDb = r.modulo.id; }
      }
      if (kind === "leccion") {
        const cuerpo = { titulo: d.titulo, contenido: d.contenido, claves: d.claves.map((c) => c.trim()).filter(Boolean), videos: d.videos.filter((v) => v.url || v.titulo), imagenes: (d.imagenes || []).filter((v) => v.url || v.titulo) };
        const r = id ? await App.Api.put("/lecciones/" + id, cuerpo) : await App.Api.post(`/modulos/${mod}/lecciones`, cuerpo);
        resaltar = "leccion-" + r.id;
      }
      if (kind === "actividad") {
        const cuerpo = { tipo: d.tipo, titulo: d.titulo, instrucciones: d.instrucciones, video: d.video, imagen: d.imagen || "", items: d.items };
        const r = id ? await App.Api.put("/actividades/" + id, cuerpo) : await App.Api.post(`/modulos/${mod}/actividades`, cuerpo);
        resaltar = "actividad-" + r.id;
      }
      if (kind === "pregunta") {
        const limpio = { ...d, id, opciones: d.opciones.filter((o) => o.texto.trim()) };
        const r = await App.Exams.saveQuestion(limpio, modCliente().id);
        if (!r.ok) throw new Error(r.error);
        const nueva = r.question;
        if (!id && nueva && Number(d.pos) && Number(d.pos) <= banco.length) {   // se eligió una posición distinta al final
          const ids = banco.map((q) => q.id);
          ids.splice(Number(d.pos) - 1, 0, nueva.id);
          await App.Exams.reorder(modCliente().id, ids);
        }
        resaltar = nueva ? "pregunta-" + nueva.id : null;
      }
    } catch (e) {
      boton.disabled = false;
      return msgCajon(e.message, true);
    }
    const texto = id ? "Cambios guardados." : kind === "modulo" ? "Módulo creado como borrador." : `${NOMBRE[kind][0].toUpperCase() + NOMBRE[kind].slice(1)} agregada.`;
    await cerrarCajon(true);
    await refrescar(resaltar);
    UI.toast(texto, "ok");
  }

  async function eliminar(kind, id) {
    const lista = { leccion: datos.lecciones, actividad: datos.actividades, pregunta: banco }[kind];
    const it = kind === "modulo" ? datos.modulo : lista.find((x) => x.id === id);
    const nombre = kind === "modulo" ? it.nombre : kind === "pregunta" ? it.enunciado : it.titulo;
    const avisos = {
      modulo: "Se borran también sus lecciones, actividades y preguntas. No se puede deshacer.",
      leccion: "El avance de los estudiantes en esta lección también se borra.",
      actividad: "El avance de los estudiantes en esta actividad también se borra.",
      pregunta: "Los resultados anteriores de los estudiantes se conservan."
    };
    if (!(await confirmar({ titulo: `¿Eliminar ${kind === "modulo" ? "el módulo" : "esta " + NOMBRE[kind]}?`, texto: `"${String(nombre).slice(0, 90)}". ${avisos[kind]}`, ok: "Eliminar", peligro: true }))) return;
    if (kind === "modulo") await App.Api.del("/modulos/" + id);
    else if (kind === "pregunta") await App.Exams.deleteQuestion(id);
    else await App.Api.del(`/${kind === "leccion" ? "lecciones" : "actividades"}/${id}`);
    if (cajon) await cerrarCajon(true);
    if (kind === "modulo") selDb = null;
    await refrescar();
    UI.toast(kind === "modulo" ? "Módulo eliminado." : `${NOMBRE[kind][0].toUpperCase() + NOMBRE[kind].slice(1)} eliminada.`, "ok");
  }

  async function mover(kind, id, dir) {
    const lista = { leccion: datos.lecciones, actividad: datos.actividades, pregunta: banco }[kind];
    const ids = lista.map((x) => x.id), i = ids.indexOf(id), j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    if (kind === "pregunta") await App.Exams.reorder(modCliente().id, ids);
    else await App.Api.put(`/modulos/${selDb}/${kind === "leccion" ? "lecciones" : "actividades"}-orden`, { ids });
    await refrescar(kind + "-" + id);
    const b = $(`#b-main [data-b="mover"][data-kind="${kind}"][data-id="${id}"][data-dir="${dir}"]`);
    if (b && !b.disabled) b.focus({ preventScroll: true });
  }

  /* ================= Acciones de la página ================= */
  const VACIOS = {
    leccion: () => ({ titulo: "", contenido: "", claves: [], videos: [], imagenes: [] }),
    actividad: () => ({ tipo: "relacionar", titulo: "", instrucciones: "", video: "", imagen: "", items: [{ termino: "", respuesta: "" }, { termino: "", respuesta: "" }, { termino: "", respuesta: "" }] }),
    pregunta: () => ({ tipo: "opcion", enunciado: "", explicacion: "", video: "", imagen: "", pos: banco.length + 1, opciones: [0, 1, 2, 3].map((i) => ({ texto: "", correcta: i === 0 })) })
  };

  async function accionPagina(btn) {
    const b = btn.dataset.b, kind = btn.dataset.kind, id = Number(btn.dataset.id);
    if (b === "modulo") {
      const nuevo = Number(btn.dataset.db);
      if (nuevo === selDb) return;
      selDb = nuevo; await refrescar();
      $("#b-main").scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    if (b === "edit-mod") return abrirCajon("modulo", datos.modulo.id, { nombre: datos.modulo.nombre, descripcion: datos.modulo.descripcion, nivel: datos.modulo.nivel });
    if (b === "nuevo") return abrirCajon(kind, null, VACIOS[kind]());
    if (b === "abrir") {
      const lista = { leccion: datos.lecciones, actividad: datos.actividades, pregunta: banco }[kind];
      const it = clon(lista.find((x) => x.id === id));
      if (kind === "leccion") it.imagenes = it.imagenes || [];
      if (kind !== "leccion") it.imagen = it.imagen || "";
      if (kind === "pregunta") it.opciones = it.opciones.map((o) => ({ texto: o.texto, correcta: !!o.correcta }));
      return abrirCajon(kind, id, it);
    }
    if (b === "borrar") return eliminar(kind, id);
    if (b === "mover") return mover(kind, id, Number(btn.dataset.dir));
    if (b === "publicar") {
      await App.Api.put(`/modulos/${selDb}/publicar`, { publicado: true });
      await refrescar(); App.Motion.burst($(".b-status")); return UI.toast("Módulo publicado: los estudiantes ya lo ven.", "ok");
    }
    if (b === "ocultar") {
      if (!(await confirmar({ titulo: "¿Ocultar este módulo?", texto: "Los estudiantes dejarán de verlo y el módulo siguiente se desbloqueará con el anterior. Su avance no se borra; puedes publicarlo de nuevo cuando quieras.", ok: "Ocultar" }))) return;
      await App.Api.put(`/modulos/${selDb}/publicar`, { publicado: false });
      await refrescar(); return UI.toast("Módulo oculto.", "ok");
    }
    if (b === "probar") return App.Router.go("simulator", { modo: "desafio", id: btn.dataset.chal });
  }

  /* Lección: subir varias imágenes de una vez desde el explorador de archivos (una tras otra). */
  async function subirVarias(input) {
    const archivos = [...(input.files || [])]; input.value = "";
    if (!archivos.length || !cajon) return;
    leer();
    const d = cajon.draft; d.imagenes = d.imagenes || [];
    const aviso = (t, err) => { const p = $("#drawer-body [data-b-imgs-msg]"); if (p) { p.textContent = t; p.classList.toggle("is-error", !!err); p.classList.toggle("is-ok", !err); } };
    const fallos = [];
    for (let k = 0; k < archivos.length; k++) {
      const f = archivos[k];
      aviso(`Subiendo ${k + 1} de ${archivos.length}: ${f.name}…`);
      try {
        const r = await App.ImageField.upload(f, (p) => aviso(`Subiendo ${k + 1} de ${archivos.length}: ${f.name}… ${Math.round(p * 100)} %`));
        if (!cajon || cajon.draft !== d) return;
        d.imagenes.push({ titulo: f.name.replace(/\.[^.]*$/, "").replace(/[_-]+/g, " ").slice(0, 200), url: r.url });
      } catch (e) { fallos.push(`${f.name}: ${e.message}`); }
    }
    if (!cajon || cajon.draft !== d) return;
    cajon.dirty = true;
    const scroll = $("#drawer-body").scrollTop; pintarCajon("edit"); $("#drawer-body").scrollTop = scroll;
    const ok = archivos.length - fallos.length;
    aviso(fallos.length ? `Se subieron ${ok} de ${archivos.length}. ${fallos.join(" · ")}` : `${ok} imagen${ok === 1 ? "" : "es"} subida${ok === 1 ? "" : "s"}. Revisa las descripciones y guarda.`, fallos.length > 0);
  }

  // Botones dentro del formulario (agregar/quitar filas, mover pasos…): cambian el borrador y redibujan.
  function accionCajon(btn) {
    leer();
    const d = cajon.draft, i = Number(btn.dataset.i), a = btn.dataset.d;
    if (a === "mas-clave") d.claves.push("");
    if (a === "quitar-clave") d.claves.splice(i, 1);
    if (a === "mas-video") d.videos.push({ titulo: "", url: "" });
    if (a === "quitar-video") d.videos.splice(i, 1);
    if (a === "mas-imagen") (d.imagenes = d.imagenes || []).push({ titulo: "", url: "" });
    if (a === "quitar-imagen") d.imagenes.splice(i, 1);
    if (a === "item-mas") d.items.push({ termino: "", respuesta: "" });
    if (a === "item-quitar") d.items.splice(i, 1);
    if (a === "item-mover") { const j = i + Number(btn.dataset.dir); [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; }
    if (a === "op-mas") d.opciones.push({ texto: "", correcta: false });
    if (a === "op-quitar") { const eraCorrecta = d.opciones[i].correcta; d.opciones.splice(i, 1); if (eraCorrecta && d.opciones[0]) d.opciones[0].correcta = true; }
    cajon.dirty = true;
    const scroll = $("#drawer-body").scrollTop;
    pintarCajon("edit");
    $("#drawer-body").scrollTop = scroll;
    // enfocar la fila nueva
    const sel = { "mas-clave": "[data-clave]", "mas-video": "[data-vt]", "mas-imagen": "[data-imt]", "item-mas": '[data-it="termino"]', "op-mas": "[data-op]" }[a];
    if (sel) { const todos = $$("#drawer-body " + sel); const u = todos[todos.length - 1]; if (u) u.focus(); }
  }

  App.Views.Builder = {
    async render() {
      try { await cargar(); } catch (e) { UI.toast(e.message, "bad"); }
      pintar();
    },

    init() {
      App.VideoField.init();
      App.ImageField.init();
      $("#b-mods").addEventListener("click", (e) => { const b = e.target.closest("[data-b]"); if (b) accionPagina(b).catch((err) => UI.toast(err.message, "bad")); });
      $("#b-main").addEventListener("click", (e) => {
        const b = e.target.closest("[data-b]");
        if (b && !b.disabled) accionPagina(b).catch((err) => UI.toast(err.message, "bad"));
        const a = e.target.closest(".b-steps a");
        if (a) { e.preventDefault(); const s = $(a.getAttribute("href")); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); }
      });
      $("#b-new").addEventListener("click", () => abrirCajon("modulo", null, { nombre: "", descripcion: "", nivel: "basico" }));

      // Panel lateral
      $$("[data-dclose]", $("#drawer")).forEach((el) => el.addEventListener("click", () => cerrarCajon()));
      $("#drawer-save").addEventListener("click", () => guardar().catch((e) => msgCajon(e.message, true)));
      $("#drawer-del").addEventListener("click", () => cajon && eliminar(cajon.kind, cajon.id).catch((e) => msgCajon(e.message, true)));
      $("#drawer-tabs").addEventListener("click", (e) => { const t = e.target.closest("[data-dtab]"); if (!t || !cajon) return; leer(); pintarCajon(t.dataset.dtab); });
      $("#drawer-body").addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (b && !b.disabled && cajon) accionCajon(b); });
      $("#drawer-body").addEventListener("input", (e) => { if (!cajon) return; cajon.dirty = true; if (e.target.matches("textarea.grow")) crecer(e.target); });
      $("#drawer-body").addEventListener("change", (e) => {
        if (!cajon) return;
        cajon.dirty = true;
        if (e.target.matches("[data-b-imgs]")) { subirVarias(e.target); return; }
        // cambiar el tipo (actividad/pregunta) o la opción correcta reorganiza el formulario
        if (e.target.name === "tipo" || e.target.name === "nivel" || e.target.name === "b-ok") {
          leer();
          if (cajon.kind === "pregunta" && e.target.name === "tipo") {
            const d = cajon.draft;
            if (d.tipo === "vf") d.opciones = [{ texto: "Verdadero", correcta: true }, { texto: "Falso", correcta: false }];
            else if (d.opciones.length === 2 && d.opciones[0].texto === "Verdadero") d.opciones = [0, 1, 2, 3].map((i) => ({ texto: "", correcta: i === 0 }));
          }
          const scroll = $("#drawer-body").scrollTop; pintarCajon("edit"); $("#drawer-body").scrollTop = scroll;
        }
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && cajon && $("#confirm").hidden) cerrarCajon(); });
      document.addEventListener("videofield:busy", (e) => { const b = $("#drawer-save"); if (b && cajon) b.disabled = e.detail > 0 || App.ImageField.busy(); });
      document.addEventListener("imagefield:busy", (e) => { const b = $("#drawer-save"); if (b && cajon) b.disabled = e.detail > 0 || App.VideoField.busy(); });
    }
  };
})(window.App);
