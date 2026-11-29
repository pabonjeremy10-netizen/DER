/* =====================================================================
   engine.js — Motor de cuatro tiempos animado (portada).
   Dibuja en un <canvas> el corte de un motor monocilíndrico: pistón, biela,
   cigüeñal, válvulas y bujía, siguiendo el ciclo real
   Admisión → Compresión → Explosión → Escape (dos vueltas de cigüeñal).
   App.Engine.start(canvas, alCambiarTiempo) / stop() / throttle(0..1)
   ===================================================================== */
(function (App) {
  "use strict";

  const TIEMPOS = ["Admisión", "Compresión", "Explosión", "Escape"];
  const W = 520, H = 620;                       // tamaño lógico del dibujo
  const CX = 260, CY = 462, R = 50, L = 150;    // cigüeñal: centro, radio de manivela, largo de biela
  const MITAD = 80, CULATA = 196;               // medio diámetro del cilindro, borde inferior de la culata
  const RALENTI = 3.4, MAXIMO = 21;             // velocidad del cigüeñal en rad/s

  const OSCURO = { linea: "#e8e8e6", tenue: "#5a5a5a", metal: "#1e1e1e", metal2: "#2b2b2b", rojo: "#ff4d4f", ambar: "#ffb020", azul: "#7fb2ff", humo: "#bdbdbd" };
  const CLARO = { linea: "#1c1c1c", tenue: "#a9a59b", metal: "#ffffff", metal2: "#e2dfd8", rojo: "#e03a3c", ambar: "#d98a00", azul: "#2f6fd6", humo: "#7d7d7d" };
  let C = OSCURO;
  let ctx = null, lienzo = null, raf = 0, antes = 0, ang = 0, vel = RALENTI, objetivo = RALENTI, tiempo = -1, aviso = null;
  const quieto = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function dibujar() {
    const fase = ang % (4 * Math.PI), t = Math.floor(fase / Math.PI), p = (fase % Math.PI) / Math.PI;   // tiempo 0..3 y avance 0..1
    const sx = CX + R * Math.sin(ang), sy = CY - R * Math.cos(ang);                                     // muñequilla
    const py = CY - (R * Math.cos(ang) + Math.sqrt(L * L - Math.pow(R * Math.sin(ang), 2)));            // bulón del pistón
    const techo = py - 42;                                                                              // cara superior del pistón
    const admision = t === 0 ? Math.sin(p * Math.PI) * 17 : 0, escape = t === 3 ? Math.sin(p * Math.PI) * 17 : 0;

    C = document.documentElement.dataset.theme === "light" ? CLARO : OSCURO;
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round"; ctx.lineCap = "round";

    // gases dentro de la cámara, según el tiempo
    const gas = [`rgba(127,178,255,${0.10 + 0.22 * p})`, `rgba(255,176,32,${0.16 + 0.34 * p})`, `rgba(255,77,79,${0.85 - 0.6 * p})`, `rgba(150,150,150,${0.34 - 0.24 * p})`][t];
    ctx.fillStyle = gas; ctx.fillRect(CX - MITAD + 2, CULATA, MITAD * 2 - 4, techo - CULATA);
    if (t === 2 && p < 0.22) {                                             // chispa y frente de llama
      const g = ctx.createRadialGradient(CX, CULATA + 6, 2, CX, CULATA + 6, 130 * (0.3 + p * 3));
      g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.3, "rgba(255,176,32,.7)"); g.addColorStop(1, "rgba(255,77,79,0)");
      ctx.fillStyle = g; ctx.fillRect(CX - MITAD + 2, CULATA, MITAD * 2 - 4, techo - CULATA);
    }

    // conductos de admisión (izquierda) y escape (derecha) con su flujo
    const conducto = (dir, activo, color) => {
      ctx.strokeStyle = C.tenue; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(CX + dir * 26, CULATA - 6); ctx.quadraticCurveTo(CX + dir * 60, 120, CX + dir * 190, 96); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(CX + dir * 64, CULATA - 6); ctx.quadraticCurveTo(CX + dir * 92, 150, CX + dir * 190, 136); ctx.stroke();
      if (!activo) return;
      ctx.fillStyle = color;
      for (let i = 0; i < 5; i++) {
        let k = (p * 2 + i / 5) % 1; if (dir > 0) k = 1 - k;               // admisión entra, escape sale
        const x = CX + dir * (185 - 135 * k), y = 116 + 62 * k * k;
        ctx.globalAlpha = 0.25 + 0.6 * Math.sin(k * Math.PI); ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    conducto(-1, t === 0, C.azul); conducto(1, t === 3, C.humo);

    // cilindro, culata y cárter
    ctx.strokeStyle = C.linea; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(CX - MITAD, CULATA); ctx.lineTo(CX - MITAD, 372); ctx.moveTo(CX + MITAD, CULATA); ctx.lineTo(CX + MITAD, 372); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, 112, -Math.PI * 0.25, Math.PI * 1.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CX - MITAD, 372); ctx.lineTo(CX - MITAD, CY - 79); ctx.moveTo(CX + MITAD, 372); ctx.lineTo(CX + MITAD, CY - 79); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CX - MITAD, CULATA); ctx.lineTo(CX - 64, CULATA); ctx.moveTo(CX - 26, CULATA); ctx.lineTo(CX - 9, CULATA);
    ctx.moveTo(CX + 9, CULATA); ctx.lineTo(CX + 26, CULATA); ctx.moveTo(CX + 64, CULATA); ctx.lineTo(CX + MITAD, CULATA); ctx.stroke();
    ctx.strokeStyle = C.tenue; ctx.lineWidth = 2;                           // aletas de refrigeración
    for (let y = 222; y <= 350; y += 22) { ctx.beginPath(); ctx.moveTo(CX - MITAD - 6, y); ctx.lineTo(CX - MITAD - 30, y); ctx.moveTo(CX + MITAD + 6, y); ctx.lineTo(CX + MITAD + 30, y); ctx.stroke(); }

    // válvulas (bajan para abrir) y bujía
    const valvula = (dir, abre, color) => {
      const x = CX + dir * 45, y = CULATA + abre;
      ctx.strokeStyle = abre > 1 ? color : C.linea; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 19, y); ctx.lineTo(x + 19, y); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dir * 8, y - 74); ctx.stroke();
    };
    valvula(-1, admision, C.azul); valvula(1, escape, C.ambar);
    ctx.strokeStyle = C.linea; ctx.lineWidth = 3; ctx.strokeRect(CX - 8, 128, 16, 62);
    ctx.fillStyle = t === 2 && p < 0.15 ? "#fff" : C.rojo; ctx.fillRect(CX - 3, 190, 6, 10);

    // cigüeñal con contrapeso
    ctx.save(); ctx.translate(CX, CY); ctx.rotate(ang);
    ctx.fillStyle = C.metal2; ctx.strokeStyle = C.linea; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 78, Math.PI * 0.12, Math.PI * 0.88); ctx.lineTo(-20, -R - 14); ctx.arc(0, -R, 22, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // biela
    ctx.strokeStyle = C.linea; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(CX, py); ctx.stroke();
    ctx.strokeStyle = C.metal; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(CX, py); ctx.stroke();
    ctx.fillStyle = C.metal; ctx.strokeStyle = C.linea; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, sy, 15, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, 13, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.rojo; ctx.beginPath(); ctx.arc(CX, CY, 4, 0, 7); ctx.fill();

    // pistón con sus anillos
    ctx.fillStyle = C.metal2; ctx.strokeStyle = C.linea; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(CX - MITAD + 5, techo, MITAD * 2 - 10, 74); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.tenue; ctx.lineWidth = 2;
    for (const dy of [11, 20, 29]) { ctx.beginPath(); ctx.moveTo(CX - MITAD + 5, techo + dy); ctx.lineTo(CX + MITAD - 5, techo + dy); ctx.stroke(); }
    ctx.fillStyle = C.metal; ctx.strokeStyle = C.linea; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(CX, py, 11, 0, 7); ctx.fill(); ctx.stroke();

    if (t !== tiempo) { tiempo = t; if (aviso) aviso(t + 1, TIEMPOS[t]); }
  }

  function cuadro(ahora) {
    const dt = Math.min(0.05, (ahora - antes) / 1000 || 0); antes = ahora;
    vel += (objetivo - vel) * Math.min(1, dt * 3.2);   // el motor tarda un poco en subir y bajar de vueltas
    ang += vel * dt;
    dibujar();
    raf = requestAnimationFrame(cuadro);
  }

  App.Engine = {
    start(canvas, alCambiarTiempo) {
      if (raf || !canvas || /jsdom/i.test(navigator.userAgent)) return;
      try { ctx = canvas.getContext("2d"); } catch (e) { ctx = null; }
      if (!ctx) return;
      lienzo = canvas; aviso = alCambiarTiempo || null; tiempo = -1;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      lienzo.width = W * dpr; lienzo.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (quieto) { ang = Math.PI * 0.6; return dibujar(); }   // sin movimiento: una imagen fija
      antes = performance.now(); raf = requestAnimationFrame(cuadro);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    /** Vuelve a pintar (p. ej. al cambiar de tema con el motor detenido). */
    redraw() { if (ctx) { tiempo = -1; dibujar(); } },
    /** 0 = ralentí, 1 = a fondo. */
    throttle(v) { objetivo = RALENTI + (MAXIMO - RALENTI) * Math.max(0, Math.min(1, v)); },
    speed: () => (vel - RALENTI) / (MAXIMO - RALENTI)
  };
})(window.App);
