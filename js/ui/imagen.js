/* =====================================================================
   imagen.js — Muestra imágenes del curso (lecciones, actividades y preguntas).
   Acepta archivos subidos (assets/imagenes/...) y enlaces https://.
   Al tocar una imagen se abre en grande (visor) y, si es parte de una
   galería, se puede pasar a la siguiente con las flechas.
   ===================================================================== */
(function (App) {
  "use strict";

  const { esc } = App.Utils;
  const valida = (u) => { const s = String(u || "").trim(); return (/^assets\/imagenes\/[^<>"']+$/i.test(s) && !s.includes("..")) || /^https?:\/\/[^\s<>"']+$/i.test(s); };

  function html(url, titulo) {
    if (!valida(url)) return "";
    const t = String(titulo || "").trim();
    return `<figure class="img-fig">
      <button type="button" class="img-zoom" data-img-zoom="${esc(url)}" data-img-cap="${esc(t)}" aria-label="Ver imagen en grande${t ? ": " + esc(t) : ""}">
        <img src="${esc(url)}" alt="${esc(t || "Imagen de apoyo")}" loading="lazy" decoding="async"></button>
      ${t ? `<figcaption>${esc(t)}</figcaption>` : ""}
    </figure>`;
  }
  const galeria = (lista) => {
    const ok = (lista || []).filter((i) => i && valida(i.url));
    return ok.length ? `<div class="img-grid${ok.length === 1 ? " uno" : ""}">${ok.map((i) => html(i.url, i.titulo)).join("")}</div>` : "";
  };

  /* ---------- Visor en grande ---------- */
  let visor = null, lista = [], pos = 0, antesFoco = null;
  function pintar() {
    const it = lista[pos];
    visor.querySelector("img").src = it.url;
    visor.querySelector("img").alt = it.cap || "Imagen";
    visor.querySelector("figcaption").textContent = it.cap || "";
    visor.querySelector(".lb-n").textContent = lista.length > 1 ? `${pos + 1} / ${lista.length}` : "";
    visor.querySelectorAll(".lb-nav").forEach((b) => { b.hidden = lista.length < 2; });
  }
  function abrir(btn) {
    if (!visor) {
      visor = document.createElement("div");
      visor.id = "img-visor"; visor.className = "lightbox"; visor.setAttribute("role", "dialog"); visor.setAttribute("aria-modal", "true"); visor.setAttribute("aria-label", "Imagen ampliada");
      visor.innerHTML = `<button type="button" class="lb-close" aria-label="Cerrar">✕</button>
        <button type="button" class="lb-nav lb-prev" aria-label="Imagen anterior">‹</button>
        <figure><img alt=""><figcaption></figcaption></figure>
        <button type="button" class="lb-nav lb-next" aria-label="Imagen siguiente">›</button><span class="lb-n"></span>`;
      document.body.appendChild(visor);
      visor.addEventListener("click", (e) => {
        if (e.target.closest(".lb-prev")) { pos = (pos - 1 + lista.length) % lista.length; pintar(); return; }
        if (e.target.closest(".lb-next")) { pos = (pos + 1) % lista.length; pintar(); return; }
        if (e.target.closest(".lb-close") || e.target === visor) cerrar();
      });
    }
    const grupo = btn.closest(".img-grid") || btn.parentNode;
    const botones = [...grupo.querySelectorAll("[data-img-zoom]")];
    lista = botones.map((b) => ({ url: b.dataset.imgZoom, cap: b.dataset.imgCap }));
    pos = Math.max(0, botones.indexOf(btn));
    antesFoco = document.activeElement;
    pintar(); visor.hidden = false; document.body.classList.add("lb-open");
    visor.querySelector(".lb-close").focus();
  }
  function cerrar() { if (!visor || visor.hidden) return; visor.hidden = true; document.body.classList.remove("lb-open"); if (antesFoco) antesFoco.focus(); }

  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-img-zoom]"); if (b) { e.preventDefault(); abrir(b); } });
  document.addEventListener("keydown", (e) => {
    if (!visor || visor.hidden) return;
    if (e.key === "Escape") { e.stopPropagation(); cerrar(); }
    if (e.key === "ArrowRight" && lista.length > 1) { pos = (pos + 1) % lista.length; pintar(); }
    if (e.key === "ArrowLeft" && lista.length > 1) { pos = (pos - 1 + lista.length) % lista.length; pintar(); }
  }, true);

  App.Imagen = { valida, html, galeria, cerrar };
})(window.App);
