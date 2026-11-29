/* =====================================================================
   gauge.js — Tacómetro de la pantalla de acceso (SVG).
   draw(svg) lo dibuja;  set(t) mueve la aguja a un valor entre 0 y 1
   (0 = motor apagado, 1 = tope de revoluciones).
   ===================================================================== */
(function (App) {
  "use strict";

  const MAX_RPM = 12;                     // x1000 rpm
  const grados = (t) => 135 + 270 * t;    // ángulo de la aguja para un valor 0..1
  let aguja = null, lectura = null, actual = 0, anim = null, manualHasta = 0;

  function pintar(t) {
    actual = t;
    if (aguja) aguja.style.transform = "rotate(" + grados(t) + "deg)";
    if (lectura) lectura.textContent = (t * MAX_RPM).toFixed(1);
  }

  App.Gauge = {
    draw(svg) {
      const cx = 150, cy = 150;
      const pt = (t, r) => { const a = grados(t) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
      let s = `<circle cx="150" cy="150" r="142" fill="#0d0d0d" stroke="#303030" stroke-width="2"/>
               <circle cx="150" cy="150" r="134" fill="none" stroke="#1f1f1f" stroke-width="10"/>`;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, major = i % 2 === 0, rojo = t >= 10 / 12;
        const [x1, y1] = pt(t, major ? 110 : 119), [x2, y2] = pt(t, 129);
        s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${rojo ? "#ff4d4f" : major ? "#e8e8e6" : "#6b6b6b"}" stroke-width="${major ? 3 : 1.5}"/>`;
        if (major) { const [lx, ly] = pt(t, 92); s += `<text x="${lx}" y="${ly + 6}" fill="${rojo ? "#ff4d4f" : "#d9d9d9"}" font-size="17" font-weight="700" font-family="Saira Condensed, Arial Narrow, sans-serif" text-anchor="middle">${i / 2}</text>`; }
      }
      s += `<text x="150" y="212" fill="#9a9a9a" font-size="10" letter-spacing="2" font-family="ui-monospace, Menlo, monospace" text-anchor="middle">x1000 RPM</text>
            <text id="gauge-num" x="150" y="246" fill="#f2f2f0" font-size="30" font-weight="800" font-family="Saira Condensed, Arial Narrow, sans-serif" text-anchor="middle">0.0</text>
            <g class="needle"><line x1="128" y1="150" x2="252" y2="150" stroke="#ff4d4f" stroke-width="4" stroke-linecap="round"/></g>
            <circle cx="150" cy="150" r="11" fill="#1c1c1c" stroke="#ff4d4f" stroke-width="3"/>`;
      svg.innerHTML = s;
      aguja = svg.querySelector(".needle");
      lectura = svg.querySelector("#gauge-num");
      pintar(0);
    },

    value: () => actual,

    /** Sigue las revoluciones del video del acceso (salvo justo después de un gesto del usuario). */
    seguir(t) {
      if (Date.now() < manualHasta) return;
      if (anim && anim.pause) { anim.pause(); anim = null; }
      pintar(Math.max(0, Math.min(1, actual + (t - actual) * 0.35)));
    },

    /** Mueve la aguja. opciones: { duration, ease } de anime.js. Sin animaciones, salta al valor. */
    set(t, opciones) {
      t = Math.max(0, Math.min(1, t));
      manualHasta = Date.now() + 1600;        // los gestos del usuario mandan un momento sobre el video
      if (anim && anim.pause) anim.pause();
      anim = App.Motion && App.Motion.on() ? App.Motion.value(actual, t, opciones || {}, pintar) : null;
      if (!anim) pintar(t);
      return anim;
    }
  };
})(window.App);
