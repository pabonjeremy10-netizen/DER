/* =====================================================================
   frontend.test.js — Prueba de punta a punta: la plataforma REAL (index.html + js/)
   hablando con el backend y la base de datos de prueba (simulador_motos_test_ui).
   ===================================================================== */
process.env.DB_NOMBRE = "simulador_motos_test_ui";
process.env.DER_SIN_LIMITES = "1";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const { configurar } = require("../scripts/db-setup");
const { crearApp } = require("../src/app");
const { pool, consultar } = require("../src/db/pool");

const RAIZ = path.join(__dirname, "..", "..");
let servidor, w, App;
const $ = (s) => w.document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(cond, msg, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { if (await cond()) return; } catch { /* aún no */ } await sleep(25); }
  throw new Error("Tiempo agotado esperando: " + msg + "\n--- aviso ---\n" + ((w.document.getElementById("toast") || {}).textContent || "(ninguno)") + "\n--- prog-body ---\n" + ((($("#prog-body") || {}).innerHTML) || "").slice(0, 300) + "\n--- tab-progreso hidden: " + (($("#tab-progreso") || {}).hidden) + "\n--- pantalla ---\n" + (($("#st-main") || {}).textContent || "").replace(/\s+/g, " ").slice(0, 400));
}
const click = (sel) => { const e = $(sel); assert.ok(e, "no existe " + sel); e.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); };
const texto = () => $("#st-main").textContent.replace(/\s+/g, " ");

before(async () => {
  await configurar({ reset: true, silencioso: true, demo: true });
  servidor = crearApp().listen(0);
  const base = "http://127.0.0.1:" + servidor.address().port;
  const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
  const dom = new JSDOM(html, {
    runScripts: "outside-only", url: base + "/", pretendToBeVisual: true,
    beforeParse(win) {
      win.APP_API_URL = base + "/api";
      win.fetch = (u, o) => fetch(u, o);
      win.scrollTo = () => {}; win.HTMLElement.prototype.scrollIntoView = () => {};
      win.confirm = () => true;
    }
  });
  w = dom.window; App = null;
  for (const m of html.matchAll(/<script src="([^"]+)"/g)) w.eval(fs.readFileSync(path.join(RAIZ, m[1]), "utf8"));
  App = w.App;
  await hasta(() => !w.document.body.classList.contains("cargando"), "fin de la carga inicial");
});
after(async () => { servidor.close(); w.close(); await pool.end(); });

const correctaDe = async (idPregunta) => (await consultar("SELECT id_opcion id FROM opciones_respuesta WHERE id_pregunta = ? AND es_correcta = 1", [idPregunta]))[0].id;

test("sin sesión se ve el login; credenciales malas muestran el mensaje del servidor", async () => {
  assert.ok($('[data-view="login"]').classList.contains("active"));
  $("#correo").value = "estudiante@demo.com"; $("#clave").value = "mala";
  $("#login-form").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
  await hasta(() => $("#login-error").textContent.includes("incorrectos"), "mensaje de error");
});

test("estudiante: inicia sesión y recorre lecciones, actividades y evaluación", async () => {
  $("#correo").value = "estudiante@demo.com"; $("#clave").value = "1234"; $("input[name=rol][value=estudiante]").checked = true;
  $("#login-form").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
  await hasta(() => $('[data-view="student"]').classList.contains("active") && /Módulo 1/.test(texto()), "panel del estudiante");
  assert.match(texto(), /Laura/);
  assert.ok(w.sessionStorage.getItem("motos3d.token"), "se guardó el token de sesión");
  assert.equal(w.localStorage.length, 0, "no se guarda nada del curso en el navegador");
  assert.match(texto(), /Bloqueado/);

  click('[data-a="open-module"][data-mod="1"]');
  await hasta(() => /Lo que te falta/.test(texto()), "pantalla del módulo");
  assert.equal($('[data-a="start-exam"]'), null, "la evaluación aún no está disponible");

  click('[data-a="open-lesson"][data-idx="0"]');
  for (let i = 1; i <= 10; i++) {
    await hasta(() => new RegExp(`Lección ${i} de 10`).test(texto()), "lección " + i);
    click('[data-a="lesson-next"]');
  }
  await hasta(() => /Terminaste las lecciones/.test(texto()), "fin de lecciones");
  assert.equal(App.Progress.status(App.Auth.current().id, 1).lDone, 10);
  assert.equal((await consultar("SELECT COUNT(*) n FROM progreso_leccion WHERE completado = 1 AND id_usuario = ?", [App.Auth.current().id]))[0].n, 10, "quedó guardado en la base de datos");

  // Actividad: primero mal, luego bien
  for (const a of App.Course.activitiesOf(1)) {
    click(`[data-a="open-activity"][data-act="${a.id}"]`);
    await hasta(() => $("[data-a=check-activity]"), "actividad abierta");
    click('[data-a="check-activity"]');
    await hasta(() => /por corregir/.test(texto()), "actividad vacía rechazada");
    const items = await consultar("SELECT id_item id, respuesta FROM actividad_items WHERE id_actividad = ?", [a.id]);
    w.document.querySelectorAll("#st-main select[data-i]").forEach((s) => { s.value = items.find((i) => String(i.id) === s.dataset.i).respuesta; });
    click('[data-a="check-activity"]');
    await hasta(() => /Actividad completada/.test(texto()), "actividad completada");
    click('[data-a="back-module"]');
    await hasta(() => /Lo que te falta/.test(texto()), "de vuelta al módulo");
  }
  assert.equal(App.Progress.status(App.Auth.current().id, 1).codigo, "evaluacion");

  // Evaluación: no se puede avanzar sin responder ni salir; se entrega toda mal (no aprueba) y luego bien
  click('[data-a="start-exam"]');
  await hasta(() => /Instrucciones/.test(texto()), "instrucciones");
  click('[data-a="exam-begin"]');
  await hasta(() => /Pregunta 1 de 10/.test(texto()), "primera pregunta");
  assert.equal($('[data-a="exam-finish"]'), null, "Finalizar solo aparece en la última pregunta");
  assert.ok($('[data-a="exam-next"]').disabled, "sin respuesta no se puede avanzar");
  assert.ok($('[data-a="exam-goto"][data-i="9"]').disabled, "no se salta a preguntas sin responder");
  assert.ok(w.document.body.classList.contains("examen-activo"), "durante la evaluación se ocultan menú, cuenta y cerrar sesión");
  await App.Views.Student.go("guides");
  assert.ok(/Pregunta 1 de 10/.test(texto()), "no puede irse a otra sección");
  for (let i = 0; i < 10; i++) {
    await hasta(() => new RegExp(`Pregunta ${i + 1} de 10`).test(texto()), "pregunta " + (i + 1));
    const radios = [...w.document.querySelectorAll("input[name=opt]")];
    const ok = await correctaDe(Number(radios[0].dataset.q));
    const r = radios.find((x) => Number(x.value) !== ok);
    r.checked = true; r.dispatchEvent(new w.Event("change", { bubbles: true }));
    // La respuesta se registra un instante después (la plataforma la procesa en segundo plano)
    await hasta(() => { const b = $('[data-a="exam-next"]') || $('[data-a="exam-finish"]'); return b && !b.disabled; }, "se habilita el botón tras responder");
    if (i < 9) click('[data-a="exam-next"]');
  }
  click('[data-a="exam-finish"]');
  await hasta(() => /Respondiste todas/.test(texto()), "confirmación");
  click('[data-a="exam-send"]');
  await hasta(() => /No aprobado/.test(texto()), "resultado reprobado");
  assert.ok(!w.document.body.classList.contains("examen-activo"), "al enviar vuelve el menú");
  assert.match(texto(), /0 %/);
  assert.ok(/Respuesta correcta/.test(texto()), "tras calificar sí se muestran las respuestas correctas");

  click('[data-a="start-exam"]');
  await hasta(() => /Instrucciones/.test(texto()), "nuevo intento");
  click('[data-a="exam-begin"]');
  for (let i = 0; i < 10; i++) {
    await hasta(() => new RegExp(`Pregunta ${i + 1} de 10`).test(texto()), "pregunta " + (i + 1));
    const radios = [...w.document.querySelectorAll("input[name=opt]")];
    const ok = await correctaDe(Number(radios[0].dataset.q));
    const r = radios.find((x) => Number(x.value) === ok);
    r.checked = true; r.dispatchEvent(new w.Event("change", { bubbles: true }));
    await hasta(() => $("input[name=opt]:checked"), "respuesta marcada");
    if (i < 9) click('[data-a="exam-next"]');
  }
  click('[data-a="exam-finish"]');
  await hasta(() => /Respondiste todas/.test(texto()), "confirmación completa");
  click('[data-a="exam-send"]');
  await hasta(() => /100 %/.test(texto()) && /Aprobado/.test(texto()), "resultado aprobado");
  assert.ok($('[data-a="start-challenge"]'), "se desbloqueó el desafío");
  const st = App.Progress.status(App.Auth.current().id, 1);
  assert.equal(st.codigo, "desafio");
  assert.equal(st.intentos, 2);
});

test("desafío: el servidor rechaza un resultado instantáneo y acepta uno coherente", async () => {
  const uid = App.Auth.current().id;
  const log = [
    { t: 3, tipo: "intento-arranque" }, { t: 4, tipo: "paso:p1" }, { t: 9, tipo: "seleccion:ok", pieza: "Motor_Bujia" }, { t: 9, tipo: "paso:p2" },
    { t: 14, tipo: "instalar", pieza: "Motor_Bujia" }, { t: 14, tipo: "paso:p3" }, { t: 20, tipo: "paso:p4" }
  ];
  click('[data-a="start-challenge"]');
  await hasta(() => $('[data-view="simulator"]').classList.contains("active"), "se abrió el simulador");
  assert.match($("#sim-frame").getAttribute("src"), /modo=desafio&id=desafio-1/);
  assert.equal((await consultar("SELECT COUNT(*) n FROM intentos_desafio WHERE id_usuario = ? AND completado = 0", [uid]))[0].n, 1, "el servidor abrió una sesión de desafío");

  const enviar = (acciones) => w.dispatchEvent(new w.MessageEvent("message", { data: { tipo: "desafio-resultado", acciones, errores: 0, pistas: 0 }, source: $("#sim-frame").contentWindow }));
  enviar(log);                                                         // demasiado rápido: lo rechaza
  await sleep(300);
  assert.equal((await consultar("SELECT COUNT(*) n FROM intentos_desafio WHERE id_usuario = ? AND completado = 1", [uid]))[0].n, 0);

  await consultar("UPDATE intentos_desafio SET fecha_inicio = DATE_SUB(fecha_inicio, INTERVAL 120 SECOND) WHERE id_usuario = ? AND completado = 0", [uid]);
  enviar(log);                                                         // ahora el tiempo es creíble
  await hasta(async () => (await consultar("SELECT COUNT(*) n FROM intentos_desafio WHERE id_usuario = ? AND completado = 1", [uid]))[0].n === 1, "resultado aceptado");
  w.dispatchEvent(new w.MessageEvent("message", { data: { tipo: "desafio-salir" }, source: $("#sim-frame").contentWindow }));
  await hasta(() => $('[data-view="student"]').classList.contains("active") && /Desafío superado/.test(texto()), "vuelve al módulo con el aviso");
  assert.match(texto(), /Completaste el Módulo 1: ya está disponible el Módulo 2/);

  click('[data-a="home"]'); // por si estuviera en otra pantalla
  const home = App.Views.Student; await home.go("home");
  assert.equal(App.Progress.status(uid, 2).codigo, "disponible");
  assert.equal(App.Progress.status(uid, 1).codigo, "completado");
  assert.match(texto(), /Completado y aprobado/);
});

test("historial del estudiante muestra evaluaciones, desafíos y sesiones", async () => {
  await App.Views.Student.go("history");
  assert.match(texto(), /Evaluaciones presentadas/);
  assert.match(texto(), /Desafíos superados/);
  assert.match(texto(), /Sesiones en el simulador/);
});

test("docente/administrador: progreso, módulos del curso, usuarios y ajustes", async () => {
  App.Router.logout();
  await hasta(() => $('[data-view="login"]').classList.contains("active"), "volvió al login");
  assert.equal(w.sessionStorage.getItem("motos3d.token"), null);

  const r = await App.Auth.login("admin@demo.com", "admin123", "staff"); assert.ok(r.ok);
  await App.Course.load();   // lo que hace el formulario de acceso real
  await App.Router.go("admin");
  await hasta(() => $('[data-view="admin"]').classList.contains("active") && $("#users-body").textContent.includes("Carlos"), "pestaña de usuarios");

  click('[data-tab="progreso"]');
  // La tabla muestra el estado corto («Aprobado») y el texto completo va en el título de la celda
  await hasta(() => /title="Completado y aprobado"/.test($("#prog-body").innerHTML) && /Aprobado/.test($("#prog-body").textContent), "tabla de progreso");
  assert.match($("#prog-body").textContent, /Laura/);
  click("[data-detail]");
  await hasta(() => /Detalle de/.test($("#prog-detail").textContent), "detalle");

  // Módulos del curso: agregar una pregunta a la evaluación desde el panel lateral
  const preguntas = () => w.document.querySelectorAll("#b-sec-pregunta .b-item").length;
  click('[data-tab="contenido"]');
  await hasta(() => preguntas() === 10 && w.document.querySelectorAll("#b-sec-leccion .b-item").length === 10, "módulo 1 con 10 lecciones y 10 preguntas");
  click('[data-b="nuevo"][data-kind="pregunta"]');
  await hasta(() => !$("#drawer").hidden, "panel lateral abierto");
  $('[data-f="enunciado"]').value = "¿Pregunta creada desde el panel?"; $('[data-f="explicacion"]').value = "Porque se probó el panel.";
  const ops = w.document.querySelectorAll("#drawer-body [data-op]"); ops[0].value = "Sí"; ops[1].value = "No";
  click("#drawer-save");
  await hasta(() => preguntas() === 11 && $("#drawer").hidden, "pregunta agregada (11)");
  assert.equal(App.Course.module(1).numPreguntas, 11, "el contador del módulo se actualizó");
  // editar sin enunciado: error visible
  click('[data-b="abrir"][data-kind="pregunta"]');
  await hasta(() => !$("#drawer").hidden, "editor abierto");
  $('[data-f="enunciado"]').value = ""; click("#drawer-save");
  await hasta(() => /enunciado/.test($("#drawer-msg").textContent), "error de validación");
  click("[data-dclose]");
  await hasta(() => $("#drawer").hidden, "editor cerrado");
  const borrar = w.document.querySelectorAll('[data-b="borrar"][data-kind="pregunta"]');
  borrar[borrar.length - 1].click();
  await hasta(() => !$("#confirm").hidden, "confirmación de borrado");
  click("#confirm-yes");
  await hasta(() => preguntas() === 10, "pregunta eliminada");

  // Usuarios: alta y duplicado
  click('[data-tab="usuarios"]');
  await hasta(() => $("#n-nombre"), "formulario de alta");
  $("#n-nombre").value = "Pedro Nuevo"; $("#n-correo").value = "pedro@demo.com"; $("#n-clave").value = "abcd";
  $("#add-form").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
  await hasta(() => $("#users-body").textContent.includes("Pedro Nuevo"), "estudiante agregado");
  $("#add-form").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));   // campos vacíos tras reset
  await hasta(() => /Completa nombre/.test($("#add-msg").textContent), "validación de formulario vacío");
  $("#n-nombre").value = "Otro"; $("#n-correo").value = "pedro@demo.com"; $("#n-clave").value = "abcd";
  $("#add-form").dispatchEvent(new w.Event("submit", { cancelable: true, bubbles: true }));
  await hasta(() => /Ya existe/.test($("#add-msg").textContent), "correo duplicado rechazado");

  // Ajustes y reportes
  click('[data-tab="ajustes"]');
  await hasta(() => $("#set-umbral").value === "70", "umbral actual");
  $("#set-umbral").value = "85"; click("#set-save");
  await hasta(() => /85 %/.test($("#set-msg").textContent), "umbral guardado");
  assert.equal((await consultar("SELECT DISTINCT porcentaje_aprobacion p FROM evaluaciones"))[0].p, 85);
  click('[data-tab="reportes"]');
  await hasta(() => /Laura/.test($("#report-body").textContent), "reporte de uso");

  // El docente maneja el curso completo (módulos y ajustes) sin depender del administrador
  App.Router.logout();
  assert.ok((await App.Auth.login("docente@demo.com", "docente123", "staff")).ok);
  await App.Course.load();
  await App.Router.go("admin");
  assert.equal($('[data-tab="ajustes"]').hidden, false);
  assert.equal($('[data-tab="contenido"]').hidden, false);
  click('[data-tab="contenido"]');
  await hasta(() => w.document.querySelectorAll('#b-main [data-b="abrir"]').length >= 20, "módulo editable para el docente");
  click('[data-tab="usuarios"]');
  await hasta(() => $("#n-rol-box").hidden === true, "el docente no elige rol: solo agrega estudiantes");
});

test("si el servidor rechaza el token, la plataforma vuelve al login", async () => {
  App.Router.logout();
  assert.ok((await App.Auth.login("estudiante@demo.com", "1234", "estudiante")).ok);
  w.sessionStorage.setItem("motos3d.token", JSON.stringify("token.invalido.xxx"));
  await App.Api.get("/curso").catch(() => {});
  await hasta(() => $('[data-view="login"]').classList.contains("active") && /sesión/i.test($("#login-error").textContent), "regresó al login con mensaje");
});
