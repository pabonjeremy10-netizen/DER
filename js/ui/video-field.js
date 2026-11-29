/* =====================================================================
   video-field.js — Campo de video reutilizable para el panel del docente
   (preguntas, lecciones y actividades):
     · botón "Subir video desde mi computador" con barra de progreso
     · campo para pegar un enlace o elegir un video ya subido
     · vista previa del video
   Uso:  App.VideoField.html({ value, label })  →  HTML del campo
         App.VideoField.value(contenedor)         →  enlace escrito
         App.VideoField.busy()                    →  hay subidas en curso
   Los eventos se atienden una sola vez para toda la página (delegación).
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  let subidos = null, enCurso = 0, iniciado = false;
  const timers = new WeakMap();
  const mb = (b) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";

  function preview(url) {
    const v = App.Video.analizar(url);
    if (v.tipo === "vacio") return "";
    if (v.tipo === "invalido") return `<p class="msg is-error">Ese enlace no es válido.</p>`;
    if (v.tipo === "enlace") return `<p class="msg is-error">No se reconoce como video (YouTube, Vimeo, Drive o archivo .mp4). Se mostrará como un botón para abrirlo aparte.</p>`;
    return `<p class="msg is-ok">Video reconocido: ${esc(v.nombre)}</p>${App.Video.html(url)}`;
  }

  // Lista común de videos ya subidos (un <datalist> para toda la página).
  async function cargarSubidos(forzar) {
    if (!subidos || forzar) {
      try { subidos = await App.Exams.uploadedVideos(); } catch (e) { subidos = subidos || { maxBytes: 0, videos: [] }; }
    }
    let dl = document.getElementById("vf-subidos");
    if (!dl) { dl = document.createElement("datalist"); dl.id = "vf-subidos"; document.body.appendChild(dl); }
    dl.innerHTML = subidos.videos.map((v) => `<option value="${esc(v.url)}">${esc(v.nombre)} · ${mb(v.bytes)}</option>`).join("");
    if (subidos.maxBytes) document.querySelectorAll("[data-vf-limit]").forEach((s) => { s.textContent = `MP4, WebM u OGG · máximo ${mb(subidos.maxBytes)}`; });
    return subidos;
  }

  function avisar(campo, texto, error) {
    const p = campo.querySelector("[data-vf-msg]");
    if (!p) return;
    p.textContent = texto; p.classList.toggle("is-error", !!error); p.classList.toggle("is-ok", !error);
  }

  async function subir(campo, file) {
    const info = await cargarSubidos();
    if (info.maxBytes && file.size > info.maxBytes)
      return avisar(campo, `El video pesa ${mb(file.size)} y el máximo es ${mb(info.maxBytes)}. Comprímelo o súbelo a YouTube y pega el enlace.`, true);
    const prog = campo.querySelector("[data-vf-prog]"), barra = prog.querySelector("i"), txt = prog.querySelector("span");
    enCurso++; prog.hidden = false; avisar(campo, "", false);
    document.dispatchEvent(new CustomEvent("videofield:busy", { detail: enCurso }));
    const pintar = (p) => { barra.style.width = Math.round(p * 100) + "%"; txt.textContent = `Subiendo ${file.name}… ${Math.round(p * 100)} %`; };
    pintar(0);
    try {
      const r = await App.Exams.uploadVideo(file, pintar);
      const input = campo.querySelector("[data-vf-url]");
      input.value = r.url;
      campo.querySelector("[data-vf-prev]").innerHTML = preview(r.url);
      avisar(campo, `Video subido (${mb(r.bytes)}). No olvides guardar.`, false);
      cargarSubidos(true);
    } catch (e) {
      avisar(campo, e.message, true);
    } finally {
      enCurso--; prog.hidden = true;
      const f = campo.querySelector("[data-vf-file]"); if (f) f.value = "";
      document.dispatchEvent(new CustomEvent("videofield:busy", { detail: enCurso }));
    }
  }

  App.VideoField = {
    preview,
    busy: () => enCurso > 0,
    refresh: () => cargarSubidos(),

    html({ value, label } = {}) {
      return `<div class="vfield">
        <div class="upload-row">
          <label class="btn small upload-btn"><input type="file" data-vf-file accept="video/mp4,video/webm,video/ogg,.mp4,.m4v,.webm,.ogg,.ogv">⬆ Subir video desde mi computador</label>
          <span class="muted small-t" data-vf-limit>MP4, WebM u OGG</span>
        </div>
        <div class="upload-prog" data-vf-prog hidden><div class="pbar"><i style="width:0%"></i></div><span></span></div>
        <label class="field"><span>${esc(label || "…o pega un enlace (YouTube, Vimeo, Google Drive) o elige un video ya subido")}</span>
          <input type="text" data-vf-url list="vf-subidos" value="${esc(value || "")}" placeholder="https://www.youtube.com/watch?v=...  o  assets/videos/..." autocomplete="off" spellcheck="false"></label>
        <p class="msg" data-vf-msg role="status"></p>
        <div class="video-prev" data-vf-prev>${preview(value)}</div>
      </div>`;
    },

    /** Enlace escrito en el (primer) campo de video dentro de "contenedor". */
    value(contenedor) { const i = contenedor && contenedor.querySelector("[data-vf-url]"); return i ? i.value.trim() : ""; },

    init() {
      if (iniciado) return;
      iniciado = true;
      document.addEventListener("change", (e) => {
        if (!e.target.matches || !e.target.matches("[data-vf-file]") || !e.target.files || !e.target.files[0]) return;
        subir(e.target.closest(".vfield"), e.target.files[0]);
      });
      document.addEventListener("input", (e) => {
        if (!e.target.matches || !e.target.matches("[data-vf-url]")) return;
        const campo = e.target.closest(".vfield");
        clearTimeout(timers.get(campo));
        timers.set(campo, setTimeout(() => { campo.querySelector("[data-vf-prev]").innerHTML = preview(e.target.value); }, 450));
      });
      document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches("[data-vf-url]")) cargarSubidos(); });
    }
  };
})(window.App);
