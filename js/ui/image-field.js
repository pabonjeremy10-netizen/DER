/* =====================================================================
   image-field.js — Campo de imagen para el panel del docente
   (lecciones, actividades y preguntas):
     · botón "Subir imagen desde mi computador" (abre el explorador de archivos)
     · también se puede arrastrar la imagen al recuadro
     · campo para pegar un enlace o elegir una imagen ya subida
     · vista previa
   Acepta CUALQUIER imagen que el navegador pueda abrir: las que no son
   JPG/PNG/GIF/WebP (HEIC del celular en Safari, TIFF, SVG, BMP, AVIF…) o las
   muy grandes se convierten y achican aquí mismo antes de subirlas.
   Uso:  App.ImageField.html({ value, label })  →  HTML del campo
         App.ImageField.value(contenedor)         →  enlace escrito
         App.ImageField.upload(file, onProgress)  →  { url, nombre, bytes }
         App.ImageField.busy()                    →  hay subidas en curso
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  let subidas = null, enCurso = 0, iniciado = false;
  const timers = new WeakMap();
  const mb = (b) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
  const LADO_MAX = 2560;                 // las fotos más grandes se achican a este lado mayor
  const PESO_DIRECTO = 4 * 1048576;      // JPG/PNG/WebP de hasta 4 MB se suben tal cual

  function preview(url) {
    const u = String(url || "").trim();
    if (!u) return "";
    if (!App.Imagen.valida(u)) return `<p class="msg is-error">Ese enlace no es válido. Sube la imagen o pega un enlace que empiece por https://</p>`;
    return `<div class="img-prev-box"><img src="${esc(u)}" alt="Vista previa" loading="lazy" onerror="this.parentNode.classList.add('err')"><span>No se pudo cargar la imagen de ese enlace.</span></div>`;
  }

  async function cargarSubidas(forzar) {
    if (!subidas || forzar) {
      try { subidas = await App.Api.get("/imagenes"); } catch (e) { subidas = subidas || { maxBytes: 0, imagenes: [] }; }
    }
    let dl = document.getElementById("if-subidas");
    if (!dl) { dl = document.createElement("datalist"); dl.id = "if-subidas"; document.body.appendChild(dl); }
    dl.innerHTML = subidas.imagenes.map((v) => `<option value="${esc(v.url)}">${esc(v.nombre)} · ${mb(v.bytes)}</option>`).join("");
    return subidas;
  }

  /* ---------- Preparar la imagen en el navegador ---------- */
  function decodificar(file) {
    if (window.createImageBitmap && !/svg/i.test(file.type)) return createImageBitmap(file).catch(() => porImg(file));
    return porImg(file);
  }
  function porImg(file) {
    return new Promise((ok, mal) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("no se pudo abrir")); };
      img.src = url;
    });
  }
  const aBlob = (canvas, tipo, q) => new Promise((ok) => canvas.toBlob(ok, tipo, q));
  async function preparar(file) {
    const tipo = (file.type || "").toLowerCase(), ext = ((file.name || "").match(/\.[^.]+$/) || [""])[0].toLowerCase();
    const base = (file.name || "imagen").replace(/\.[^.]*$/, "") || "imagen";
    if (tipo === "image/gif" || ext === ".gif") return file;                     // los GIF se suben tal cual (animación)
    const comun = /^image\/(jpeg|png|webp)$/.test(tipo) || /^\.(jpe?g|jfif|png|webp)$/.test(ext);
    let img;
    try { img = await decodificar(file); }
    catch (e) {
      if (comun) return file;
      throw new Error(`Tu navegador no puede abrir «${file.name}». Si es una foto HEIC del iPhone o un TIFF, ábrela y guárdala como JPG o PNG (o toma una captura) e inténtalo de nuevo.`);
    }
    let w = img.width || img.naturalWidth || 1200, h = img.height || img.naturalHeight || 900;
    const k = Math.min(1, LADO_MAX / Math.max(w, h));
    if (comun && k === 1 && file.size <= PESO_DIRECTO) return file;             // ya está bien: no se toca
    w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    const conFondo = !(tipo === "image/png" || ext === ".png" || /svg/.test(tipo) || ext === ".svg");
    if (conFondo) { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }
    g.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();
    let blob = null, sal = "";
    if (!conFondo) { blob = await aBlob(c, "image/png"); sal = ".png"; if (blob && blob.size > 6 * 1048576) blob = null; }   // conserva la transparencia
    if (!blob) { blob = await aBlob(c, "image/webp", 0.88); sal = ".webp"; if (blob && blob.type !== "image/webp") blob = null; }   // navegadores sin WebP
    if (!blob) { blob = await aBlob(c, "image/jpeg", 0.9); sal = ".jpg"; }
    if (!blob) throw new Error("No se pudo preparar la imagen para subirla.");
    return new File([blob], base + sal, { type: blob.type });
  }

  function upload(file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", App.Config.API_URL + "/imagenes?nombre=" + encodeURIComponent(file.name));
      const token = App.Api.token();
      if (token) xhr.setRequestHeader("Authorization", "Bearer " + token);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        let d = null; try { d = JSON.parse(xhr.responseText); } catch (e) { /* sin cuerpo */ }
        if (xhr.status >= 200 && xhr.status < 300 && d) resolve(d);
        else reject(new Error((d && d.error) || (xhr.status === 413 ? "La imagen es demasiado pesada." : "No se pudo subir la imagen (" + xhr.status + ").")));
      };
      xhr.onerror = () => reject(new Error("Se perdió la conexión con el servidor durante la subida."));
      xhr.send(file);
    });
  }
  /* Prepara y sube; avisa el progreso y el estado "ocupado" a toda la página */
  async function prepararYSubir(file, onProgress) {
    if (file.type && !/^image\//.test(file.type) && !/\.(heic|heif|tiff?|svg|bmp|avif|ico)$/i.test(file.name || "")) throw new Error(`«${file.name}» no es una imagen.`);
    enCurso++; document.dispatchEvent(new CustomEvent("imagefield:busy", { detail: enCurso }));
    try {
      const listo = await preparar(file);
      const info = await cargarSubidas();
      if (info.maxBytes && listo.size > info.maxBytes) throw new Error(`La imagen pesa ${mb(listo.size)} y el máximo es ${mb(info.maxBytes)}.`);
      const r = await upload(listo, onProgress);
      cargarSubidas(true);
      return r;
    } finally { enCurso--; document.dispatchEvent(new CustomEvent("imagefield:busy", { detail: enCurso })); }
  }

  function avisar(campo, texto, error) {
    const p = campo.querySelector("[data-if-msg]"); if (!p) return;
    p.textContent = texto; p.classList.toggle("is-error", !!error); p.classList.toggle("is-ok", !error && !!texto);
  }
  async function subirEnCampo(campo, file) {
    const prog = campo.querySelector("[data-if-prog]"), barra = prog.querySelector("i"), txt = prog.querySelector("span");
    prog.hidden = false; avisar(campo, "", false);
    const pintar = (p) => { barra.style.width = Math.round(p * 100) + "%"; txt.textContent = `Subiendo ${file.name}… ${Math.round(p * 100)} %`; };
    pintar(0); txt.textContent = `Preparando ${file.name}…`;
    try {
      const r = await prepararYSubir(file, pintar);
      campo.querySelector("[data-if-url]").value = r.url;
      campo.querySelector("[data-if-prev]").innerHTML = preview(r.url);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
      avisar(campo, `Imagen subida (${mb(r.bytes)}). No olvides guardar.`, false);
    } catch (e) {
      avisar(campo, e.message, true);
    } finally {
      prog.hidden = true;
      const f = campo.querySelector("[data-if-file]"); if (f) f.value = "";
    }
  }

  App.ImageField = {
    preview, upload: prepararYSubir,
    busy: () => enCurso > 0,
    refresh: () => cargarSubidas(),
    ACCEPT: "image/*,.heic,.heif,.tif,.tiff,.svg,.bmp,.avif,.jfif,.ico",

    html({ value, label } = {}) {
      return `<div class="ifield" data-if-drop>
        <div class="upload-row">
          <label class="btn small upload-btn"><input type="file" data-if-file accept="${this.ACCEPT}">🖼 Subir imagen desde mi computador</label>
          <span class="muted small-t">Cualquier imagen: JPG, PNG, GIF, WebP, HEIC, BMP… · o arrástrala aquí</span>
        </div>
        <div class="upload-prog" data-if-prog hidden><div class="pbar"><i style="width:0%"></i></div><span></span></div>
        <label class="field"><span>${esc(label || "…o pega un enlace https:// o elige una imagen ya subida")}</span>
          <input type="text" data-if-url list="if-subidas" value="${esc(value || "")}" placeholder="https://...  o  assets/imagenes/..." autocomplete="off" spellcheck="false"></label>
        <p class="msg" data-if-msg role="status"></p>
        <div class="img-prev" data-if-prev>${preview(value)}</div>
      </div>`;
    },

    value(contenedor) { const i = contenedor && contenedor.querySelector("[data-if-url]"); return i ? i.value.trim() : ""; },

    init() {
      if (iniciado) return;
      iniciado = true;
      document.addEventListener("change", (e) => {
        if (!e.target.matches || !e.target.matches("[data-if-file]") || !e.target.files || !e.target.files[0]) return;
        subirEnCampo(e.target.closest(".ifield"), e.target.files[0]);
      });
      document.addEventListener("input", (e) => {
        if (!e.target.matches || !e.target.matches("[data-if-url]")) return;
        const campo = e.target.closest(".ifield");
        clearTimeout(timers.get(campo));
        timers.set(campo, setTimeout(() => { campo.querySelector("[data-if-prev]").innerHTML = preview(e.target.value); }, 450));
      });
      document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches("[data-if-url]")) cargarSubidas(); });
      /* Arrastrar y soltar una imagen sobre el campo */
      ["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => {
        const c = e.target.closest && e.target.closest("[data-if-drop]"); if (!c) return;
        e.preventDefault(); c.classList.add("drop-on");
      }));
      ["dragleave", "drop"].forEach((ev) => document.addEventListener(ev, (e) => {
        const c = e.target.closest && e.target.closest("[data-if-drop]"); if (!c) return;
        if (ev === "dragleave" && c.contains(e.relatedTarget)) return;
        c.classList.remove("drop-on");
        if (ev === "drop") { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) subirEnCampo(c, f); }
      }));
    }
  };
})(window.App);
