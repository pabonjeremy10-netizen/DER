/* =====================================================================
   intro.view.js — Portada: presenta el programa y lleva a "Iniciar sesión".
   Es una capa encima de la pantalla de acceso; al cerrarla queda el acceso.
   El video de cortos de la moto lo maneja js/ui/cine.js.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$ } = App.Utils;
  let alEntrar = () => {};

  App.Views.Intro = {
    init(onEntrar) {
      alEntrar = onEntrar || alEntrar;
      const capa = $("#intro"), motor = $("#engine");
      $$("[data-letras]").forEach((el) => App.Motion.letters(el));
      $$("[data-entrar]", capa).forEach((b) => b.addEventListener("click", () => this.close()));

      // Acelerar el motor: cursor encima, foco con teclado o dedo apoyado.
      const acelerar = (v) => () => App.Engine.throttle(v);
      motor.addEventListener("pointerenter", acelerar(1)); motor.addEventListener("pointerleave", acelerar(0));
      motor.addEventListener("pointerdown", acelerar(1)); motor.addEventListener("pointerup", acelerar(0));
      motor.addEventListener("focus", acelerar(1)); motor.addEventListener("blur", acelerar(0));

    },

    isOpen: () => !$("#intro").hidden,

    open() {
      const capa = $("#intro");
      if (!capa.hidden) return;
      capa.hidden = false; capa.scrollTop = 0; capa.style.transform = "";
      App.Ruta.poner("");                  // la portada es la dirección "limpia" (sin #)
      App.Engine.start($("#engine-canvas"), (n, nombre) => { $("#engine-n").textContent = n; $("#engine-name").textContent = App.I18n.t("motor." + n, nombre); });
      if (App.Cine) { App.Cine.portada.iniciar(); App.Cine.ruta.refrescar(); }     // cortos de la moto; el video del acceso espera
      App.Motion.ready.then((ok) => { if (ok && !capa.hidden) App.Motion.introEnter(capa); });
    },

    async close() {
      const capa = $("#intro");
      if (capa.hidden) return;
      App.Ruta.poner("acceso");            // al recargar se queda en el acceso, no vuelve a la portada
      alEntrar(App.Motion.on() ? 380 : 0); // el acceso empieza a entrar DEBAJO de la portada mientras esta sube
      await App.Motion.curtain(capa);      // sube como una persiana (si hay animaciones)
      capa.hidden = true; capa.style.transform = "";
      App.Engine.stop();
      if (App.Cine) { App.Cine.portada.detener(); App.Cine.ruta.refrescar(); }     // ahora sí arranca la moto del acceso
    }
  };
})(window.App);
