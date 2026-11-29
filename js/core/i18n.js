/* =====================================================================
   i18n.js — Idioma de la interfaz (español / inglés).
   El español es el texto que ya está en el HTML y en el código; aquí vive
   solo la traducción al inglés.
     HTML:  <p data-i18n="clave">Texto en español</p>
            data-i18n-html (permite etiquetas), data-i18n-ph (placeholder), data-i18n-aria (aria-label)
     JS:    App.I18n.t("clave", "Texto en español")
   Alcance: portada, acceso, registro, recuperación, mi cuenta, barras y pestañas.
   El contenido del curso (lecciones y preguntas) está en la base de datos, en español.
   ===================================================================== */
(function (App) {
  "use strict";

  const EN = {
    // portada
    "intro.eyebrow": "Motorcycle mechanics in 3D",
    "intro.titulo": "Disassemble. Examine. Repair.",
    "intro.lead": "Learn motorcycle mechanics by fixing real faults in a 3D workshop.",
    "login.lema": "Before you throttle up, <em>understand your machine.</em>",
    "intro.metodo": "Learn like in the workshop", "der.d": "Disassemble", "der.dd": "Explore the bike part by part in the simulator.",
    "der.e": "Examine", "der.ed": "Look inside: what each part does and why it fails.",
    "der.r": "Repair", "der.rd": "Diagnose the fault and fix it in the virtual workshop.", "cine.credito": "Video: Pulsar NS200 · Grupo UMA",
    "comun.entrar": "Sign in",
    "intro.como": "How it works",
    "intro.pasos": "Four steps per module",
    "paso.1": "Study", "paso.1d": "Short lessons with the key ideas of each system.",
    "paso.2": "Practice", "paso.2d": "Activities to match and order what you learned.",
    "paso.3": "Test yourself", "paso.3d": "Questions with feedback. If you don't pass, review and retry.",
    "paso.4": "Repair", "paso.4d": "Diagnose and fix a fault in the 3D simulator.",
    "intro.curso": "The course", "intro.modulos": "Three modules",
    "intro.motorEyebrow": "First lesson", "intro.motorTitulo": "Four strokes, <em>one explosion</em>",
    "intro.motorTexto": "Intake, compression, power and exhaust: this is how the engine turns fuel into motion. Hover over the engine to rev it.",
    "cine.pausar": "Pause video", "cine.reproducir": "Play video",
    "hud.marcha": "Gear", "hud.inclinacion": "Lean",
    "nivel.basico": "Basic level", "nivel.intermedio": "Intermediate level", "nivel.avanzado": "Advanced level",
    "mod.1": "Fundamentals", "mod.2": "Mechanical systems", "mod.3": "Diagnosis and analysis",
    "motor.pista": "Hover to rev the engine", "motor.tiempo": "STROKE ",
    "motor.1": "Intake", "motor.2": "Compression", "motor.3": "Power", "motor.4": "Exhaust",
    // acceso
    "login.inicio": "← Home", "login.titulo": "Sign in",
    "rol.estudiante": "Student", "rol.docente": "Teacher", "rol.admin": "Administrator",
    "campo.correo": "Email", "campo.clave": "Password", "campo.nombre": "Full name",
    "login.boton": "Enter", "login.verificando": "Checking…", "login.adelante": "Let's go!",
    "login.ver": "Show", "login.ocultar": "Hide",
    "login.olvide": "Forgot your password?", "login.crear": "Create account", "login.volver": "← Back to sign in",
    "reg.titulo": "Create account", "reg.nota": "Your account is created as a student.",
    "reg.clave": "Password (6 or more characters)", "reg.pregunta": "Security question", "reg.respuesta": "Your answer",
    "reg.ayuda": "You will use it if you forget your password.", "reg.boton": "Create my account", "reg.creando": "Creating…",
    "reg.notaEst": "Your account is ready right away and you sign in immediately.",
    "reg.notaDoc": "Teacher accounts are reviewed by the administrator before they are activated. You can sign in once your request is approved.",
    "reg.solicitud": "Who are you? Institution and subject you teach", "reg.botonDoc": "Send request", "reg.enviando": "Sending…",
    "error.solicitud": "Tell the administrator who you are: institution and subject you teach.",
    "sol.titulo": "Request sent", "sol.texto1": "Your teacher account was registered for", "sol.texto2": "The administrator must approve it. Once approved, sign in with your email and password choosing “Teacher”.", "sol.boton": "Got it",
    "rec.titulo": "Recover password", "rec.paso1": "Enter the email of your account.", "rec.continuar": "Continue",
    "rec.nueva": "New password (6 or more characters)", "rec.guardar": "Save new password", "rec.guardando": "Saving…",
    "rec.listo": "Password updated. You can sign in now.",
    "preg.mascota": "What was the name of your first pet?", "preg.ciudad": "In which city were you born?",
    "preg.colegio": "What was your first school?", "preg.comida": "What is your favorite food?",
    "preg.apodo": "What was your childhood nickname?", "preg.moto": "What was the first motorcycle you rode?",
    "preg.elige": "Choose a question…",
    // barras y pestañas
    "barra.estudiante": "Student", "barra.admin": "Administration", "barra.docente": "Teacher",
    "nav.curso": "My course", "nav.historial": "History", "nav.guias": "Guides",
    "comun.salir": "Sign out", "comun.cuenta": "My account", "comun.guardar": "Save", "comun.cancelar": "Cancel", "comun.editar": "Edit",
    "tab.usuarios": "User management", "tab.progreso": "Academic progress", "tab.preguntas": "Question bank",
    "tab.reportes": "Usage reports", "tab.contenido": "Course modules", "tab.guias": "Guides", "tab.ajustes": "Settings", "tab.simulador": "Simulator",
    "sim.volver": "← Back to menu",
    // mi cuenta y edición
    "cuenta.actual": "Current password", "cuenta.nueva": "New password (leave empty to keep it)",
    "cuenta.respuesta": "Answer (leave empty to keep it)", "cuenta.guardado": "Your account was updated.",
    "cuenta.sinpregunta": "You have no security question yet: add one so you can recover your password by yourself.",
    "editar.titulo": "Edit user", "editar.clave": "New temporary password (optional)", "editar.rol": "Role", "editar.guardado": "User updated: ",
    "pref.tema": "Switch between light and dark mode", "pref.idioma": "Cambiar a español",
    "error.campos": "Fill in all the fields.", "error.correo": "The email is not valid."
  };

  const originales = new WeakMap();   // texto en español de cada elemento (se toma del HTML la primera vez)
  let idioma = document.documentElement.lang === "en" ? "en" : "es";
  const oyentes = [];

  const t = (clave, es) => (idioma === "en" && EN[clave]) || es;

  function guardarOriginal(el) {
    if (!originales.has(el)) originales.set(el, {
      html: el.dataset.partido ? null : el.innerHTML, ph: el.getAttribute("placeholder"), aria: el.getAttribute("aria-label")
    });
    return originales.get(el);
  }

  function aplicar(raiz) {
    (raiz || document).querySelectorAll("[data-i18n],[data-i18n-html],[data-i18n-ph],[data-i18n-aria]").forEach((el) => {
      const o = guardarOriginal(el), d = el.dataset;
      const clave = d.i18n || d.i18nHtml;
      if (clave && o.html !== null) {
        const en = idioma === "en" ? EN[clave] : null;
        if (!en) el.innerHTML = o.html;                       // español: el texto original del HTML
        else if (d.i18nHtml !== undefined) el.innerHTML = en;
        else el.textContent = en;
        if (d.letras !== undefined && App.Motion) { delete el.dataset.partido; App.Motion.letters(el); }   // vuelve a partir el título en letras
      }
      if (d.i18nPh) el.setAttribute("placeholder", t(d.i18nPh, o.ph || ""));
      if (d.i18nAria) el.setAttribute("aria-label", t(d.i18nAria, o.aria || ""));
    });
  }

  App.I18n = {
    t, apply: aplicar,
    lang: () => idioma,
    onChange: (fn) => oyentes.push(fn),
    /** Toma el español del HTML antes de que algo lo modifique. Llamar una vez al iniciar. */
    init() { document.querySelectorAll("[data-i18n],[data-i18n-html],[data-i18n-ph],[data-i18n-aria]").forEach(guardarOriginal); if (idioma === "en") aplicar(); },
    set(nuevo) {
      idioma = nuevo === "en" ? "en" : "es";
      document.documentElement.lang = idioma;
      try { localStorage.setItem("taller.idioma", idioma); } catch (e) { /* sin almacenamiento */ }
      aplicar();
      oyentes.forEach((fn) => { try { fn(idioma); } catch (e) { /* un oyente no debe romper el cambio */ } });
    }
  };
})(window.App);
