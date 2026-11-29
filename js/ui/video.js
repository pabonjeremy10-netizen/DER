/* =====================================================================
   video.js — Muestra un video a partir de un enlace.
   Reconoce: YouTube (watch, youtu.be, shorts, embed), Vimeo, Google Drive
   (archivo compartido "cualquier persona con el enlace"), archivos de video
   directos (.mp4/.webm/.ogg) y archivos locales en assets/videos/.
   Cualquier otro enlace se muestra como un botón para abrirlo aparte.
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  const ARCHIVO = /\.(mp4|webm|ogg|m4v)(\?.*)?$/i;

  /** { tipo: "youtube"|"vimeo"|"drive"|"archivo"|"enlace"|"invalido", src, nombre } */
  function analizar(url) {
    const u = String(url || "").trim();
    if (!u) return { tipo: "vacio" };
    if (/^assets\/videos\/[^<>"']+$/i.test(u) && !u.includes("..")) return ARCHIVO.test(u) ? { tipo: "archivo", src: u, nombre: "Archivo local" } : { tipo: "invalido" };
    let p;
    try { p = new URL(u); } catch (e) { return { tipo: "invalido" }; }
    if (!/^https?:$/.test(p.protocol)) return { tipo: "invalido" };
    const host = p.hostname.replace(/^www\.|^m\./, "");
    let id = null;
    if (host === "youtu.be") id = p.pathname.slice(1).split("/")[0];
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
      id = p.searchParams.get("v");
      const m = p.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{6,})/);
      if (!id && m) id = m[1];
    }
    if (id && /^[\w-]{6,20}$/.test(id)) {
      const t = parseInt(p.searchParams.get("t") || p.searchParams.get("start") || "0", 10);
      return { tipo: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1${t > 0 ? "&start=" + t : ""}`, nombre: "YouTube" };
    }
    const vimeo = host.endsWith("vimeo.com") && p.pathname.match(/\/(?:video\/)?(\d{5,})/);
    if (vimeo) return { tipo: "vimeo", src: `https://player.vimeo.com/video/${vimeo[1]}`, nombre: "Vimeo" };
    const drive = host === "drive.google.com" && (p.pathname.match(/\/file\/d\/([\w-]{10,})/) || [null, p.searchParams.get("id")]);
    if (drive && drive[1]) return { tipo: "drive", src: `https://drive.google.com/file/d/${drive[1]}/preview`, nombre: "Google Drive" };
    if (ARCHIVO.test(p.pathname)) return { tipo: "archivo", src: u, nombre: "Archivo de video" };
    return { tipo: "enlace", src: u, nombre: "Enlace externo" };
  }

  /** HTML del reproductor. titulo es opcional. */
  function html(url, titulo) {
    const v = analizar(url), t = esc(titulo || "Video");
    const pie = titulo ? `<figcaption>${esc(titulo)}</figcaption>` : "";
    if (v.tipo === "youtube" || v.tipo === "vimeo" || v.tipo === "drive")
      return `<figure class="video"><div class="video-frame"><iframe src="${esc(v.src)}" title="${t}" loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${pie}</figure>`;
    if (v.tipo === "archivo")
      return `<figure class="video"><div class="video-frame"><video src="${esc(v.src)}" controls preload="metadata" playsinline></video></div>${pie}</figure>`;
    if (v.tipo === "enlace")
      return `<figure class="video video-link"><a class="btn" href="${esc(v.src)}" target="_blank" rel="noopener noreferrer">▶ Abrir video${titulo ? ": " + t : ""} ↗</a></figure>`;
    return "";
  }

  App.Video = { analizar, html };
})(window.App);
