/* =====================================================================
   learn.view.js — Lecciones y actividades de aprendizaje.
   Las lecciones y actividades completadas las guarda el servidor, que
   también comprueba las respuestas de las actividades.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $$, esc } = App.Utils;
  const UI = App.UI;
  const SV = App.Views.Student;
  const back = (a, mod) => `<button class="btn small back" data-a="${a}" data-mod="${mod}">← Volver al módulo ${mod}</button>`;
  let act = null;   // estado temporal de la actividad abierta

  /* ---------- Lecciones ---------- */
  SV.screens.lesson = () => {
    const { mod, idx } = SV.state, lessons = App.Course.lessonsOf(mod), l = lessons[idx];
    if (!l) return back("open-module", mod);
    const last = idx === lessons.length - 1;
    return `${back("open-module", mod)}
      <section class="panel lesson">
        <p class="muted small-t">Lección ${idx + 1} de ${lessons.length}</p>${UI.bar(((idx + 1) / lessons.length) * 100)}
        <h1>${esc(l.titulo)}</h1>
        ${UI.paragraphs(l.texto)}
        ${(l.videos || []).length ? `<div class="lesson-videos"><h3>Mira y aprende</h3><div class="video-grid">${l.videos.map((v) => App.Video.html(v.url, v.titulo)).join("")}</div></div>` : ""}
        ${(l.imagenes || []).length ? `<div class="lesson-imgs"><h3>Observa</h3>${App.Imagen.galeria(l.imagenes)}</div>` : ""}
        ${l.claves.length ? `<aside class="keys"><h3>Ideas clave</h3><ul>${l.claves.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></aside>` : ""}
        <div class="navrow">
          <button class="btn" data-a="lesson-prev" ${idx === 0 ? "disabled" : ""}>← Anterior</button>
          <button class="btn primary" data-a="lesson-next">${last ? "Completar lecciones" : "Completar y continuar →"}</button>
        </div>
      </section>`;
  };
  SV.actions["open-lesson"] = (el) => SV.go("lesson", { mod: Number(el.dataset.mod), idx: Number(el.dataset.idx) });
  SV.actions["lesson-prev"] = () => SV.go("lesson", { idx: Math.max(0, SV.state.idx - 1) });
  SV.actions["lesson-next"] = async () => {
    const { mod, idx } = SV.state, lessons = App.Course.lessonsOf(mod), user = SV.user();
    await App.Progress.completeLesson(user.id, mod, lessons[idx].id);   // el servidor guarda el avance
    if (idx < lessons.length - 1) return SV.go("lesson", { idx: idx + 1 });
    return SV.go("module", { mod, aviso: { tipo: "ok", texto: "Terminaste las lecciones del módulo." } });
  };

  /* ---------- Actividades ---------- */
  SV.actions["open-activity"] = (el) => {
    const mod = Number(el.dataset.mod), a = App.Course.activitiesOf(mod).find((x) => String(x.id) === el.dataset.act);
    if (!a) return;
    act = { id: a.id, mod, answers: {}, marks: null, done: false };
    return SV.go("activity", { mod, act: a.id });
  };
  SV.actions["back-module"] = (el) => SV.go("module", { mod: Number(el.dataset.mod), aviso: null });

  SV.screens.activity = () => {
    const { mod } = SV.state;
    const a = App.Course.activitiesOf(mod).find((x) => act && x.id === act.id);
    if (!a) return `<button class="btn small back" data-a="back-module" data-mod="${mod}">← Volver al módulo ${mod}</button>`;
    const mark = (id) => (act.marks ? (act.marks[id] ? "good" : "bad") : "");
    const sym = (id) => (act.marks ? (act.marks[id] ? "✓" : "✗") : "");
    let rows;
    if (a.tipo === "relacionar") {
      rows = a.items.map((it) => `<div class="arow ${mark(it.id)}"><span class="at">${esc(it.texto)}</span>
        <select data-i="${it.id}" aria-label="${esc(it.texto)}"><option value="">Elige…</option>${a.opciones.map((o) => `<option value="${esc(o)}" ${act.answers[it.id] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select><span class="mk">${sym(it.id)}</span></div>`).join("");
    } else {
      const n = a.items.length;
      rows = a.items.map((it) => `<div class="arow ${mark(it.id)}"><span class="at">${esc(it.texto)}</span>
        <select data-i="${it.id}" aria-label="Orden"><option value="">Orden…</option>${Array.from({ length: n }, (_, k) => `<option value="${k + 1}" ${String(act.answers[it.id]) === String(k + 1) ? "selected" : ""}>${k + 1}</option>`).join("")}</select><span class="mk">${sym(it.id)}</span></div>`).join("");
    }
    const wrong = act.marks ? Object.values(act.marks).filter((m) => !m).length : 0;
    const feedback = act.done
      ? `<div class="banner ok" role="status">¡Actividad completada! Todas tus respuestas son correctas.</div>`
      : act.marks ? `<div class="banner bad" role="status">Tienes ${wrong} respuesta${wrong === 1 ? "" : "s"} por corregir (marcadas con ✗). Revisa la lección y vuelve a comprobar.</div>` : "";
    return `<button class="btn small back" data-a="back-module" data-mod="${mod}">← Volver al módulo ${mod}</button>
      <section class="panel"><h1>${esc(a.titulo)}</h1><p class="muted">${esc(a.instrucciones)}</p>
        ${a.video ? `<div class="qvideo">${App.Video.html(a.video)}</div>` : ""}
        ${a.imagen ? `<div class="qimg">${App.Imagen.html(a.imagen)}</div>` : ""}
        <div class="arows">${rows}</div>${feedback}
        <div class="navrow">${act.done ? `<button class="btn primary" data-a="back-module" data-mod="${mod}">Volver al módulo</button>` : `<button class="btn primary" data-a="check-activity">Comprobar respuestas</button>`}</div>
      </section>`;
  };

  // El servidor compara con las respuestas correctas (que nunca llegan al navegador) y guarda el avance.
  SV.actions["check-activity"] = async () => {
    $$("#st-main select[data-i]").forEach((s) => { act.answers[s.dataset.i] = s.value; });
    const r = await App.Api.post("/actividades/" + act.id + "/comprobar", { respuestas: act.answers });
    act.marks = r.marcas;
    act.done = r.completada;
    if (act.done) await App.Progress.loadMine();
    await SV.draw();
  };
})(window.App);
