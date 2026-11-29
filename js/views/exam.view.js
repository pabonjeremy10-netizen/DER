/* =====================================================================
   exam.view.js — Evaluación de 10 preguntas: instrucciones, navegación,
   indicador de progreso, confirmación, calificación y retroalimentación.
   El servidor arma la evaluación y la califica; esta vista solo la muestra.
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  const UI = App.UI;
  const SV = App.Views.Student;
  const TIPOS = { opcion: "Selección múltiple", vf: "Verdadero o falso", situacion: "Análisis de una situación" };
  let exam = null;      // evaluación en curso { mod, intento, qs, answers, idx, confirming, error, sending }
  let result = null;    // último resultado { mod, intento, qs, detalle }

  /* ---- Mientras la evaluación está en curso, el estudiante no puede salir de ella ----
     · se ocultan el menú (Mi curso, Historial, Guías), «Mi cuenta» y «Cerrar sesión»
     · si recarga la página o se le cierra, al volver a entrar continúa donde iba (mismo intento) */
  const llave = () => "tvm.examen." + (SV.user() ? SV.user().id : "");
  const enCurso = () => !!(exam && exam.idx >= 0);
  function guardarAvance() { try { App.Storage.setSession(llave(), { mod: exam.mod, intento: exam.intento, answers: exam.answers, idx: exam.idx }); } catch (e) { /* sin espacio */ } }
  function avisoSalida(e) { if (enCurso()) { e.preventDefault(); e.returnValue = ""; } }
  function bloquear(si) {
    document.body.classList.toggle("examen-activo", si);
    if (si) window.addEventListener("beforeunload", avisoSalida); else window.removeEventListener("beforeunload", avisoSalida);
  }
  SV.soltar = () => { exam = null; bloquear(false); };
  SV.bloqueo = () => enCurso() ? "Termina y envía la evaluación antes de salir." : "";
  // Al entrar a la plataforma: si había una evaluación sin enviar, se retoma.
  SV.reanudar = async () => {
    const g = App.Storage.getSession(llave());
    if (!g || !g.mod) return false;
    let r;
    try { r = await App.Exams.start(g.mod); } catch (e) { App.Storage.removeSession(llave()); return false; }
    const mismo = r.intento === g.intento;
    const validas = new Set(r.preguntas.map((q) => String(q.id)));
    const answers = mismo ? Object.fromEntries(Object.entries(g.answers || {}).filter(([k]) => validas.has(k))) : {};
    const primeraLibre = r.preguntas.findIndex((q) => !answers[q.id]);
    exam = { mod: g.mod, intento: r.intento, qs: r.preguntas, umbral: r.umbral, answers, idx: 0, confirming: false, error: "", sending: false };
    exam.idx = Math.max(0, Math.min(Number(g.idx) || 0, primeraLibre < 0 ? r.preguntas.length - 1 : primeraLibre));
    guardarAvance(); bloquear(true);
    await SV.go("exam", { mod: g.mod });
    UI.toast(mismo ? "Tienes una evaluación sin terminar: continúa donde ibas." : "Tienes una evaluación pendiente. Respóndela y envíala para continuar.", "ok");
    return true;
  };

  const backBtn = (mod) => `<button class="btn small back" data-a="back-module" data-mod="${mod}">← Volver al módulo ${mod}</button>`;
  const optText = (q, id) => { const o = q.opciones.find((x) => x.id === id); return o ? o.texto : "Sin responder"; };

  SV.actions["start-exam"] = async (el) => {
    const mod = Number(el.dataset.mod), user = SV.user();
    const gate = App.Progress.canExam(user.id, mod);
    if (!gate.ok || !App.Exams.hasEnough(mod)) return;
    const r = await App.Exams.start(mod);    // el servidor sortea las preguntas y abre el intento
    exam = { mod, intento: r.intento, qs: r.preguntas, umbral: r.umbral, answers: {}, idx: -1, confirming: false, error: "", sending: false };
    return SV.go("exam", { mod });
  };

  function intro() {
    const m = App.Course.module(exam.mod);
    return `${backBtn(exam.mod)}<section class="panel exam">
      <h1>Evaluación · Módulo ${m.id}: ${esc(m.titulo)}</h1>
      <h3>Instrucciones</h3>
      <ul class="plain">
        <li>La evaluación tiene <b>${exam.qs.length} preguntas</b> de distintos tipos: selección múltiple, verdadero o falso y análisis de situaciones.</li>
        <li><b>Debes elegir una respuesta para pasar a la siguiente pregunta.</b> Puedes volver a las anteriores y cambiar tu respuesta.</li>
        <li>Cuando pulses <b>Comenzar</b> ya no podrás salir a otras secciones (curso, historial, guías ni tu cuenta) hasta enviar la evaluación.</li>
        <li>Algunas preguntas traen un video: míralo antes de responder.</li>
        <li>Para aprobar necesitas <b>${exam.umbral} %</b> o más. Si no lo logras, repasas las lecciones y vuelves a intentarlo.</li>
        <li>El botón <b>Finalizar evaluación</b> aparece en la última pregunta. Al enviarla recibes tu calificación y la explicación de cada respuesta.</li>
        <li>Aprobar la evaluación desbloquea el desafío práctico en el simulador.</li>
      </ul>
      <div class="navrow"><button class="btn primary" data-a="exam-begin">Comenzar evaluación</button></div></section>`;
  }
  SV.actions["exam-begin"] = () => { exam.idx = 0; guardarAvance(); bloquear(true); return SV.draw(); };

  // Hasta qué pregunta se puede llegar: las ya respondidas y la primera sin responder.
  const alcance = () => { const i = exam.qs.findIndex((x) => !exam.answers[x.id]); return i < 0 ? exam.qs.length - 1 : i; };
  const todas = () => exam.qs.every((x) => exam.answers[x.id]);

  function question() {
    const q = exam.qs[exam.idx], n = exam.qs.length, answered = Object.keys(exam.answers).length, last = exam.idx === n - 1;
    const tope = alcance(), respondida = !!exam.answers[q.id];
    const pills = exam.qs.map((x, i) => `<button class="pill ${exam.answers[x.id] ? "answered" : ""} ${i === exam.idx ? "current" : ""}" data-a="exam-goto" data-i="${i}" data-qid="${x.id}" ${i > tope ? "disabled" : ""} aria-label="Pregunta ${i + 1}${exam.answers[x.id] ? " respondida" : ""}">${i + 1}</button>`).join("");
    const opts = q.opciones.map((o) => `<label class="opt ${exam.answers[q.id] === o.id ? "sel" : ""}"><input type="radio" name="opt" value="${o.id}" data-change="exam-answer" data-q="${q.id}" ${exam.answers[q.id] === o.id ? "checked" : ""}><span>${esc(o.texto)}</span></label>`).join("");
    const confirm = exam.confirming ? `<div class="confirm" role="alertdialog" aria-label="Confirmar envío">
        <p><b>¿Enviar la evaluación?</b></p>
        <p class="muted">Respondiste todas las preguntas. Después de enviar no podrás cambiar tus respuestas.</p>
        ${exam.error ? `<p class="msg is-error">${esc(exam.error)}</p>` : ""}
        <div class="navrow"><button class="btn" data-a="exam-cancel" ${exam.sending ? "disabled" : ""}>Seguir revisando</button><button class="btn primary" data-a="exam-send" ${exam.sending ? "disabled" : ""}>${exam.sending ? "Enviando…" : "Enviar evaluación"}</button></div></div>` : "";
    return `<section class="panel exam">
      <div class="exam-top"><b>Pregunta ${exam.idx + 1} de ${n}</b><span class="muted" id="exam-count">${answered} respondida${answered === 1 ? "" : "s"}</span></div>
      <div id="exam-bar">${UI.bar((answered / n) * 100)}</div><div class="pills">${pills}</div>
      <div class="qbody">
        <p class="qtype">${esc(TIPOS[q.tipo] || "Pregunta")}</p>
        <h2 class="qtext">${esc(q.texto)}</h2>
        ${q.video ? `<div class="qvideo">${App.Video.html(q.video)}</div>` : ""}
        ${q.imagen ? `<div class="qimg">${App.Imagen.html(q.imagen)}</div>` : ""}
        <div class="opts" role="radiogroup">${opts}</div>
      </div>
      <div class="navrow">
        <button class="btn" data-a="exam-prev" ${exam.idx === 0 ? "disabled" : ""}>← Anterior</button>
        ${last ? `<button class="btn primary" data-a="exam-finish" ${todas() ? "" : "disabled"}>Finalizar evaluación</button>` : `<button class="btn primary" data-a="exam-next" ${respondida ? "" : "disabled"}>Siguiente →</button>`}
      </div>
      <p class="exam-falta muted" id="exam-falta" ${respondida ? "hidden" : ""}>Elige una respuesta para continuar.</p>${confirm}</section>`;
  }

  SV.screens.exam = () => {
    if (!exam) return `<div class="panel"><p class="muted">No hay una evaluación en curso.</p><button class="btn" data-a="home">Volver al curso</button></div>`;
    return exam.idx < 0 ? intro() : question();
  };

  // Elegir una respuesta NO vuelve a dibujar la pantalla: solo se actualizan las marcas.
  // (Redibujar hacía parpadear las opciones y reiniciaba el video de la pregunta.)
  SV.actions["exam-answer"] = (el) => {
    const qid = el.dataset.q, n = exam.qs.length;
    exam.answers[qid] = Number(el.value);
    const raiz = document.getElementById("st-main");
    raiz.querySelectorAll(".opt").forEach((o) => o.classList.toggle("sel", o.contains(el)));
    const pill = raiz.querySelector(`.pill[data-qid="${qid}"]`);
    if (pill) { pill.classList.add("answered"); pill.setAttribute("aria-label", `Pregunta ${Number(pill.dataset.i) + 1} respondida`); }
    const answered = Object.keys(exam.answers).length;
    raiz.querySelector("#exam-count").textContent = `${answered} respondida${answered === 1 ? "" : "s"}`;
    raiz.querySelector("#exam-bar").innerHTML = UI.bar((answered / n) * 100);
    // Ya respondió: se habilita el botón para avanzar y la siguiente bolita
    const sig = raiz.querySelector('[data-a="exam-next"]'), fin = raiz.querySelector('[data-a="exam-finish"]');
    if (sig) sig.disabled = false;
    if (fin) fin.disabled = !todas();
    const falta = raiz.querySelector("#exam-falta"); if (falta) falta.hidden = true;
    const tope = alcance();
    raiz.querySelectorAll(".pill").forEach((p) => { p.disabled = Number(p.dataset.i) > tope; });
    guardarAvance();
  };

  // Cambiar de pregunta: se dibuja sin la animación de entrada de página y solo la pregunta se desliza.
  async function moverA(idx) {
    const antes = exam.idx;
    exam.idx = Math.max(0, Math.min(alcance(), idx)); exam.confirming = false;
    if (exam.idx === antes) return;
    guardarAvance();
    await SV.draw({ quiet: true });
    App.Motion.slide(document.querySelector("#st-main .qbody"), exam.idx > antes ? 1 : -1);
  }
  SV.actions["exam-goto"] = (el) => moverA(Number(el.dataset.i));
  SV.actions["exam-prev"] = () => moverA(exam.idx - 1);
  SV.actions["exam-next"] = () => moverA(exam.idx + 1);
  SV.actions["exam-finish"] = async () => {
    if (!todas()) return;
    exam.confirming = true; exam.error = ""; await SV.draw({ quiet: true });
    const c = document.querySelector("#st-main .confirm");
    if (c) { c.scrollIntoView({ block: "nearest", behavior: "smooth" }); App.Motion.slide(c, 1); }
  };
  SV.actions["exam-cancel"] = () => { exam.confirming = false; return SV.draw({ quiet: true }); };
  SV.actions["exam-send"] = async () => {
    if (exam.sending) return;
    exam.sending = true; exam.error = ""; await SV.draw({ quiet: true });
    try {
      const r = await App.Exams.submit(exam.intento, exam.answers);     // el servidor califica y guarda el intento
      result = { mod: exam.mod, intento: r.intento, detalle: r.detalle, qs: exam.qs };
      exam = null;
      App.Storage.removeSession(llave()); bloquear(false);
      await App.Progress.loadMine();
      await SV.go("result", { mod: result.mod });
    } catch (e) {
      exam.sending = false; exam.error = e.message;
      await SV.draw({ quiet: true });
    }
  };

  SV.screens.result = () => {
    if (!result) return `<div class="panel"><button class="btn" data-a="home">Volver al curso</button></div>`;
    const { intento: it, detalle, qs, mod } = result;
    const items = qs.map((q, i) => {
      const d = detalle.find((x) => x.pregunta === q.id) || {};
      return `<li class="rq ${d.ok ? "good" : "bad"}"><div class="rq-h"><span class="num ${d.ok ? "ok" : "no"}">${d.ok ? "✓" : "✗"}</span><b>${i + 1}. ${esc(q.texto)}</b></div>
        <p>Tu respuesta: <b>${esc(d.elegida ? optText(q, d.elegida) : "Sin responder")}</b></p>
        ${d.ok ? "" : `<p>Respuesta correcta: <b>${esc(optText(q, d.correcta))}</b></p>`}
        <p class="muted">${esc(d.explicacion || "")}</p></li>`;
    }).join("");
    const next = it.aprobado
      ? `<div class="banner ok">¡Aprobaste! El desafío práctico del simulador ya está desbloqueado.</div><div class="navrow"><button class="btn primary" data-a="start-challenge" data-mod="${mod}">Ir al desafío práctico</button><button class="btn" data-a="back-module" data-mod="${mod}">Volver al módulo</button></div>`
      : `<div class="banner bad">No alcanzaste el ${it.umbral} % necesario. Repasa las lecciones, revisa las explicaciones de abajo y vuelve a intentarlo.</div><div class="navrow"><button class="btn" data-a="back-module" data-mod="${mod}">Repasar el módulo</button><button class="btn primary" data-a="start-exam" data-mod="${mod}">Volver a intentar</button></div>`;
    return `<section class="panel exam"><h1>Resultado de la evaluación</h1>
      <div class="score ${it.aprobado ? "ok" : "bad"}"><b>${it.porcentaje} %</b><span>${it.correctas} de ${it.total} correctas · mínimo ${it.umbral} %</span>${UI.chip(it.aprobado ? "Aprobado" : "No aprobado", it.aprobado ? "ok" : "off")}</div>
      ${next}<h3>Retroalimentación</h3><ul class="rqs">${items}</ul></section>`;
  };
})(window.App);
