/* =====================================================================
   app.js — Arranque y enrutador. Decide qué vista se muestra según la
   sesión y el rol, descarga los datos del servidor y conecta las vistas.
   ===================================================================== */
(function (App) {
  "use strict";

  const { $, $$ } = App.Utils;

  // Dirección de la pantalla pública (#acceso, #registro, #recuperar). Así, al
  // recargar, la página se queda donde estaba en vez de volver a la portada.
  App.Ruta = {
    poner(nombre) {
      const destino = location.pathname + location.search + (nombre ? "#" + nombre : "");
      if (destino !== location.pathname + location.search + location.hash) history.replaceState(null, "", destino);
    },
    actual: () => (location.hash || "").replace(/^#/, "")
  };

  function show(view) {
    let nueva = null;
    $$(".view").forEach((v) => {
      const activa = v.dataset.view === view;
      if (activa && !v.classList.contains("active")) nueva = v;
      v.classList.toggle("active", activa);
    });
    if (nueva) App.Motion.view(nueva);
    window.scrollTo(0, 0);
    if (App.TutorUI) App.TutorUI.vista(view, App.Auth.current());   // el tutor solo aparece donde corresponde
    if (App.Cine) App.Cine.ruta.activa(view === "login");          // el video de la moto solo corre en el acceso
  }

  // Descarga del servidor lo que necesita cada rol para pintar sus pantallas.
  async function cargarDatos(user) {
    await App.Course.load();
    if (App.Auth.isStaff(user)) return;          // el personal descarga cada pestaña cuando la abre
    await App.Progress.loadMine();
  }

  // Navega a una vista respetando la sesión y el rol (RBAC centralizado).
  // opts: datos para la vista destino (p. ej. { modo: "desafio", id } o { screen: "module", mod })
  async function go(view, opts) {
    const user = App.Auth.current();
    if (!user) return show("login");
    if (!App.Auth.canAccess(user, view)) { view = App.Auth.homeFor(user); opts = null; }
    if (view === "simulator" && (await App.Views.Simulator.open(user, opts)) === false) { view = App.Auth.homeFor(user); opts = null; }
    if (view === "student") await App.Views.Student.render(user, opts);
    if (view === "admin") await App.Views.Admin.render(user);
    show(view);
  }

  async function home(nav) {
    const user = App.Auth.current();
    await go(user ? App.Auth.homeFor(user) : "login", nav);
  }

  function logout(mensaje) {
    if (App.TutorUI) App.TutorUI.reset();
    if (App.Views.Student.soltar) App.Views.Student.soltar();   // si había evaluación, se retoma al volver a entrar
    App.Views.Simulator.unload();
    App.Auth.logout();
    App.Course.clear();
    App.Views.Login.reset();
    if (typeof mensaje === "string") App.Views.Login.setError(mensaje);
    App.Ruta.poner("acceso");
    show("login");
  }

  // Sin sesión: si la dirección dice dónde estaba (#acceso, #registro…), se queda ahí; si no, portada.
  function pantallaPublica() {
    show("login");
    const r = App.Ruta.actual();
    if (r === "acceso" || r === "registro" || r === "recuperar") {
      if (r !== "acceso") App.Views.Login.panel(r, true);
      App.Views.Login.enter();
    } else App.Views.Intro.open();
  }

  async function boot() {
    if (App.Logo) App.Logo.mount();                           // logo de DER (moto + letras) en todas las barras
    App.I18n.init();                                          // guarda el español del HTML antes de que nada lo cambie
    App.Prefs.init();
    App.Views.Account.init();
    App.Views.Login.init(async (user) => { await cargarDatos(user); await home(); }, () => App.Views.Intro.open());
    App.Views.Intro.init((espera) => App.Views.Login.enter(espera));      // al cerrar la portada, entra el acceso
    App.Views.Student.init();
    App.Views.Admin.init();
    App.Views.Builder.init();
    App.Views.Simulator.init(async () => {
      const nav = await App.Views.Simulator.takeReturn();   // si venía de un desafío, vuelve a su módulo
      App.Views.Simulator.close();
      await home(nav);
    });

    $$("[data-logout]").forEach((b) => b.addEventListener("click", () => logout()));
    $$("[data-open-simulator]").forEach((b) => b.addEventListener("click", () => go("simulator")));
    App.Api.onSesionVencida((mensaje) => logout(mensaje));    // el servidor dijo "sesión inválida"

    try {
      const user = await App.Auth.restore();                  // si ya hay sesión en esta pestaña, el servidor la confirma
      if (user) { await cargarDatos(user); await home(); }
      else pantallaPublica();                                  // sin sesión: portada, o el acceso si ya estaba ahí
    } catch (e) {
      show("login");
      App.Views.Login.setError(e.message);                    // normalmente: no hay conexión con el servidor
    } finally {
      document.body.classList.remove("cargando");
    }
  }

  App.Router = { go, home, logout };
  boot();
})(window.App);
