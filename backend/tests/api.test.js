/* =====================================================================
   api.test.js — Pruebas de integración (usan una base APARTE: simulador_motos_test).
   Ejecutar:  npm test      (necesita MySQL encendido y el .env configurado)
   ===================================================================== */
process.env.DB_NOMBRE = "simulador_motos_test";   // nunca toca tu base real
process.env.DER_SIN_LIMITES = "1";                 // muchas sesiones seguidas: sin límite de intentos

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { configurar } = require("../scripts/db-setup");
const { crearApp } = require("../src/app");
const { pool, consultar } = require("../src/db/pool");
const { verificarRegistro } = require("../src/services/desafios");

let servidor, base;
const api = async (metodo, ruta, cuerpo, token) => {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: cuerpo && !["GET", "HEAD"].includes(metodo) ? JSON.stringify(cuerpo) : undefined
  });
  return { estado: res.status, datos: await res.json().catch(() => null) };
};
const entrar = async (correo, clave, rol) => (await api("POST", "/api/auth/login", { correo, clave, rol })).datos.token;

before(async () => {
  await configurar({ reset: true, silencioso: true, demo: true });
  servidor = crearApp().listen(0);
  base = "http://127.0.0.1:" + servidor.address().port;
});
after(async () => { servidor.close(); await pool.end(); });

/* ---------- helpers que leen la verdad directo de la base (como haría un administrador) ---------- */
const idsDe = async (tabla, col, modulo) => (await consultar(`SELECT ${col} AS id FROM ${tabla} WHERE id_modulo = ? ORDER BY ${col}`, [modulo])).map((r) => r.id);
async function estudiarModulo(token, modulo) {
  for (const id of await idsDe("lecciones", "id_leccion", modulo)) assert.equal((await api("POST", `/api/lecciones/${id}/completar`, null, token)).estado, 200);
  for (const id of await idsDe("actividades", "id_actividad", modulo)) {
    const items = await consultar("SELECT id_item AS id, respuesta FROM actividad_items WHERE id_actividad = ?", [id]);
    const r = await api("POST", `/api/actividades/${id}/comprobar`, { respuestas: Object.fromEntries(items.map((i) => [i.id, i.respuesta])) }, token);
    assert.equal(r.datos.completada, true);
  }
}
async function rendirEvaluacion(token, modulo, { acertar }) {
  const ini = await api("POST", `/api/evaluaciones/${modulo}/iniciar`, null, token);
  assert.equal(ini.estado, 200, JSON.stringify(ini.datos));
  const respuestas = {};
  for (const p of ini.datos.preguntas) {
    const ops = await consultar("SELECT id_opcion AS id, es_correcta AS c FROM opciones_respuesta WHERE id_pregunta = ?", [p.id]);
    respuestas[p.id] = (acertar ? ops.find((o) => o.c) : ops.find((o) => !o.c)).id;
  }
  return api("POST", `/api/evaluaciones/intentos/${ini.datos.intento}/finalizar`, { respuestas }, token);
}
const registroValido = [
  { t: 3, tipo: "intento-arranque" }, { t: 4, tipo: "paso:p1" }, { t: 9, tipo: "seleccion:ok", pieza: "Motor_Bujia" }, { t: 9, tipo: "paso:p2" },
  { t: 14, tipo: "instalar", pieza: "Motor_Bujia" }, { t: 14, tipo: "paso:p3" }, { t: 20, tipo: "paso:p4" }
];

/* ====================================================================== */
test("salud, login y roles", async () => {
  assert.equal((await api("GET", "/api/salud")).datos.baseDeDatos, "conectada");
  assert.equal((await api("POST", "/api/auth/login", { correo: "estudiante@demo.com", clave: "mala", rol: "estudiante" })).estado, 401);
  assert.equal((await api("POST", "/api/auth/login", { correo: "nadie@demo.com", clave: "1234", rol: "estudiante" })).estado, 401);
  assert.equal((await api("POST", "/api/auth/login", { correo: "estudiante@demo.com", clave: "1234", rol: "staff" })).estado, 403);
  assert.equal((await api("POST", "/api/auth/login", { correo: "admin@demo.com", clave: "admin123", rol: "estudiante" })).estado, 403);
  assert.equal((await api("POST", "/api/auth/login", { correo: "ana@demo.com", clave: "1234", rol: "estudiante" })).estado, 403, "cuenta desactivada");
  const ok = await api("POST", "/api/auth/login", { correo: "Estudiante@Demo.com", clave: "1234", rol: "estudiante" });
  assert.equal(ok.estado, 200);
  assert.equal(ok.datos.usuario.clave, undefined, "no se devuelve la clave");
  const hash = (await consultar("SELECT clave FROM usuarios WHERE correo = 'estudiante@demo.com'"))[0].clave;
  assert.match(hash, /^\$2[aby]\$/, "la clave está guardada con bcrypt");
  assert.equal((await api("GET", "/api/auth/me")).estado, 401, "sin token no entra");
  assert.equal((await api("GET", "/api/auth/me", null, "token.falso.xx")).estado, 401);
  assert.equal((await api("GET", "/api/auth/me", null, ok.datos.token)).datos.usuario.correo, "estudiante@demo.com");
});

test("el curso no filtra respuestas correctas", async () => {
  const t = await entrar("estudiante@demo.com", "1234", "estudiante");
  const c = await api("GET", "/api/curso", null, t);
  assert.equal(c.estado, 200);
  assert.equal(c.datos.modulos.length, 3);
  assert.equal(c.datos.umbral, 70);
  assert.equal(c.datos.modulos[0].lecciones.length, 10);
  assert.equal(c.datos.modulos[0].numPreguntas, 10);
  assert.ok(!/"(respuesta|correcta|es_correcta)"\s*:/.test(JSON.stringify(c.datos)), "ninguna respuesta correcta viaja al navegador");
  assert.ok(c.datos.modulos[0].actividades[0].opciones.length > 0);
});

test("progresión: nada se salta, todo se valida en el servidor", async () => {
  const t = await entrar("estudiante@demo.com", "1234", "estudiante");
  const mods = await idsDe("modulos", "id_modulo", undefined).catch(() => null);
  const m = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden")).map((x) => x.id);

  let p = (await api("GET", "/api/progreso/mio", null, t)).datos;
  assert.deepEqual(p.modulos.map((x) => x.codigo), ["disponible", "bloqueado", "bloqueado"]);

  // No se puede evaluar sin estudiar, ni abrir el desafío sin aprobar
  assert.equal((await api("POST", `/api/evaluaciones/${m[0]}/iniciar`, null, t)).estado, 403);
  assert.equal((await api("POST", "/api/desafios/desafio-1/iniciar", null, t)).estado, 403);
  // Módulo 2 bloqueado: ni lecciones, ni actividades, ni evaluación
  const lec2 = (await idsDe("lecciones", "id_leccion", m[1]))[0];
  assert.equal((await api("POST", `/api/lecciones/${lec2}/completar`, null, t)).estado, 403);
  assert.equal((await api("POST", `/api/evaluaciones/${m[1]}/iniciar`, null, t)).estado, 403);

  // Actividad con respuestas malas no cuenta
  const act = (await idsDe("actividades", "id_actividad", m[0]))[0];
  const items = await consultar("SELECT id_item AS id FROM actividad_items WHERE id_actividad = ?", [act]);
  const mal = await api("POST", `/api/actividades/${act}/comprobar`, { respuestas: Object.fromEntries(items.map((i) => [i.id, "x"])) }, t);
  assert.equal(mal.datos.completada, false);
  assert.equal((await api("POST", `/api/actividades/${act}/comprobar`, null, t)).estado, 400);

  await estudiarModulo(t, m[0]);
  p = (await api("GET", "/api/progreso/mio", null, t)).datos;
  assert.equal(p.modulos[0].codigo, "evaluacion");
  assert.equal(p.modulos[0].lecciones.hechas, 10);

  // La evaluación NO revela las respuestas al iniciarse
  const ini = await api("POST", `/api/evaluaciones/${m[0]}/iniciar`, null, t);
  assert.equal(ini.datos.total, 10);
  assert.ok(!/"(correcta|es_correcta|explicacion)"\s*:/.test(JSON.stringify(ini.datos)), "no hay pistas de la respuesta");
  const otra = await api("POST", `/api/evaluaciones/${m[0]}/iniciar`, null, t);
  assert.equal(otra.datos.intento, ini.datos.intento, "si recarga, retoma el mismo intento");

  // Opción de otra pregunta → rechazada
  const pregA = ini.datos.preguntas[0].id, opcB = ini.datos.preguntas[1].opciones[0].id;
  assert.equal((await api("POST", `/api/evaluaciones/intentos/${ini.datos.intento}/finalizar`, { respuestas: { [pregA]: opcB } }, t)).estado, 400);

  // Con preguntas sin responder → no se puede enviar
  const vacia = await api("POST", `/api/evaluaciones/intentos/${ini.datos.intento}/finalizar`, { respuestas: { [pregA]: ini.datos.preguntas[0].opciones[0].id } }, t);
  assert.equal(vacia.estado, 400);
  assert.match(vacia.datos.error, /Responde todas/);

  // Todo mal → no aprueba, desafío sigue cerrado
  const fallo = await rendirEvaluacion(t, m[0], { acertar: false });
  assert.equal(fallo.estado, 200);
  assert.equal(fallo.datos.intento.aprobado, false);
  assert.equal(fallo.datos.intento.porcentaje, 0);
  assert.equal(fallo.datos.detalle.length, 10);
  assert.ok(fallo.datos.detalle.every((d) => d.correcta && d.explicacion), "tras calificar sí hay retroalimentación");
  assert.equal((await api("POST", `/api/evaluaciones/intentos/${ini.datos.intento}/finalizar`, { respuestas: {} }, t)).estado, 409, "no se envía dos veces");
  assert.equal((await api("POST", "/api/desafios/desafio-1/iniciar", null, t)).estado, 403);

  // Segundo intento acertando → aprueba
  const bien = await rendirEvaluacion(t, m[0], { acertar: true });
  assert.equal(bien.datos.intento.porcentaje, 100);
  assert.equal(bien.datos.intento.aprobado, true);
  p = (await api("GET", "/api/progreso/mio", null, t)).datos;
  assert.equal(p.modulos[0].codigo, "desafio");
  assert.equal(p.modulos[0].intentos, 2);
  assert.equal(p.modulos[1].codigo, "bloqueado", "aprobar la evaluación no basta para abrir el módulo 2");
  assert.equal(p.intentos.length, 2);
});

test("desafío: el servidor verifica el registro y mide el tiempo", async () => {
  const t = await entrar("estudiante@demo.com", "1234", "estudiante");
  const otro = await entrar("carlos@demo.com", "1234", "estudiante");
  const { datos } = await api("POST", "/api/desafios/desafio-1/iniciar", null, t);
  const url = `/api/desafios/sesiones/${datos.sesion}/resultado`;

  assert.equal((await api("POST", url, { acciones: registroValido }, t)).estado, 422, "demasiado rápido");
  assert.equal((await api("POST", url, { acciones: registroValido }, otro)).estado, 404, "otra persona no puede usar la sesión");
  assert.equal((await api("POST", "/api/desafios/sesiones/no-existe/resultado", { acciones: registroValido }, t)).estado, 404);
  await consultar("UPDATE intentos_desafio SET fecha_inicio = DATE_SUB(fecha_inicio, INTERVAL 90 SECOND) WHERE token = ?", [datos.sesion]);

  const sinUltimo = registroValido.filter((a) => a.tipo !== "paso:p4");
  assert.equal((await api("POST", url, { acciones: sinUltimo }, t)).estado, 422, "faltan pasos");
  assert.equal((await api("POST", url, { acciones: registroValido.filter((a) => a.tipo !== "seleccion:ok") }, t)).estado, 422, "falta seleccionar la pieza");
  assert.equal((await api("POST", url, { acciones: registroValido.map((a) => (a.tipo === "seleccion:ok" ? { ...a, pieza: "Otra_Pieza" } : a)) }, t)).estado, 422, "pieza equivocada");
  assert.equal((await api("POST", url, { acciones: registroValido.map((a) => ({ ...a, t: a.t + 1000 })) }, t)).estado, 422, "tiempo mayor al real");
  assert.equal((await api("POST", url, { acciones: [{ tipo: 5 }] }, t)).estado, 422, "formato inválido");
  assert.equal((await api("POST", url, {}, t)).estado, 422);

  const conErrores = [{ t: 2, tipo: "error:retirar", pieza: "X" }, { t: 6, tipo: "pista" }, { t: 7, tipo: "pista" }, ...registroValido];
  const ok = await api("POST", url, { acciones: conErrores, errores: 0, pistas: 0 }, t);   // lo que diga el cliente no importa
  assert.equal(ok.estado, 200, JSON.stringify(ok.datos));
  assert.equal(ok.datos.errores, 1);
  assert.equal(ok.datos.pistas, 2);
  assert.equal(ok.datos.completado, true);
  const sig = (await consultar("SELECT id_modulo FROM modulos ORDER BY orden"))[1].id_modulo;
  assert.equal(ok.datos.siguiente, sig);
  assert.equal((await api("POST", url, { acciones: registroValido }, t)).estado, 409, "no se registra dos veces");

  const p = (await api("GET", "/api/progreso/mio", null, t)).datos;
  assert.deepEqual(p.modulos.map((x) => x.codigo), ["completado", "disponible", "bloqueado"]);
  assert.equal(p.desafios.length, 1);
  assert.equal((await consultar("SELECT COUNT(*) n FROM acciones_desafio WHERE id_intento_desafio = (SELECT id_intento_desafio FROM intentos_desafio WHERE token = ?)", [datos.sesion]))[0].n, conErrores.length);
  assert.equal((await consultar("SELECT estado FROM progreso_modulo pm JOIN usuarios u USING(id_usuario) WHERE u.correo = 'estudiante@demo.com' AND pm.id_modulo = (SELECT id_modulo FROM modulos ORDER BY orden LIMIT 1)"))[0].estado, "Completado");
  // El módulo 2 ya está abierto
  const lec = (await idsDe("lecciones", "id_leccion", sig))[0];
  assert.equal((await api("POST", `/api/lecciones/${lec}/completar`, null, t)).estado, 200);
});

test("verificarRegistro: reglas de tiempo del paso de estabilidad", () => {
  const pasos = [
    { codigo: "p1", accion_esperada: "estado", pieza_objetivo: null, segundos_minimos: 0 },
    { codigo: "p2", accion_esperada: "estado", pieza_objetivo: null, segundos_minimos: 15 }
  ];
  const log = (t2) => [{ t: 5, tipo: "paso:p1" }, { t: t2, tipo: "paso:p2" }];
  assert.match(verificarRegistro(pasos, log(10), 100, 0), /más rápido de lo posible/);
  assert.equal(verificarRegistro(pasos, log(20), 100, 0), null);
  assert.match(verificarRegistro(pasos, log(20), 100, 500), /más rápido de lo posible/);
});

test("permisos por rol", async () => {
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  const modulo = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[0].id;

  for (const [m, r] of [["GET", "/api/usuarios"], ["GET", "/api/progreso/estudiantes"], ["GET", "/api/reportes/uso"], ["GET", `/api/preguntas?modulo=${modulo}`], ["PUT", "/api/ajustes/umbral"]])
    assert.equal((await api(m, r, {}, est)).estado, 403, `estudiante no puede ${m} ${r}`);
  for (const [m, r] of [["GET", "/api/progreso/mio"], ["POST", `/api/evaluaciones/${modulo}/iniciar`], ["POST", "/api/simulador/sesiones"]])
    assert.equal((await api(m, r, {}, doc)).estado, 403, `docente no usa ${m} ${r}`);

  assert.equal((await api("GET", "/api/usuarios?rol=estudiante", null, doc)).datos.length, 3);
  assert.equal((await api("GET", `/api/preguntas?modulo=${modulo}`, null, doc)).datos.length, 10);
  assert.equal((await api("PUT", "/api/ajustes/umbral", { valor: 70 }, doc)).estado, 200, "el docente también maneja los ajustes del curso");
  assert.equal((await api("POST", "/api/preguntas", { modulo }, doc)).estado, 400, "el docente sí edita el banco (aquí falla solo la validación)");

  const prog = await api("GET", "/api/progreso/estudiantes", null, doc);
  assert.equal(prog.datos.estudiantes.length, 3);
  assert.ok(prog.datos.estudiantes.find((e) => e.correo === "carlos@demo.com").modulos[0].codigo === "completado");

  // Umbral: valida el rango, lo cambia el administrador y se refleja en el curso
  assert.equal((await api("PUT", "/api/ajustes/umbral", { valor: 0 }, adm)).estado, 400);
  assert.equal((await api("PUT", "/api/ajustes/umbral", { valor: 80 }, adm)).datos.umbral, 80);
  assert.equal((await api("GET", "/api/curso", null, est)).datos.umbral, 80);
  await api("PUT", "/api/ajustes/umbral", { valor: 70 }, adm);
});

test("usuarios: alta, duplicados, desactivación", async () => {
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  assert.equal((await api("POST", "/api/usuarios", { nombre: "", correo: "x@y.co", clave: "1234" }, doc)).estado, 400);
  assert.equal((await api("POST", "/api/usuarios", { nombre: "Nuevo", correo: "malo", clave: "1234" }, doc)).estado, 400);
  assert.equal((await api("POST", "/api/usuarios", { nombre: "Nuevo", correo: "nuevo@demo.com", clave: "12" }, doc)).estado, 400);
  const n = await api("POST", "/api/usuarios", { nombre: "Nuevo Alumno", correo: "nuevo@demo.com", clave: "abcd" }, doc);
  assert.equal(n.estado, 201);
  assert.equal(n.datos.rol, "estudiante");
  assert.equal((await api("POST", "/api/usuarios", { nombre: "Otro", correo: "NUEVO@demo.com", clave: "abcd" }, doc)).estado, 409);
  assert.equal((await api("POST", "/api/usuarios", { nombre: "Doc", correo: "d2@demo.com", clave: "abcd", rol: "docente" }, doc)).estado, 403, "docente no crea docentes");
  assert.equal((await api("POST", "/api/usuarios", { nombre: "Doc", correo: "d2@demo.com", clave: "abcd", rol: "docente" }, adm)).estado, 201);

  assert.ok(await entrar("nuevo@demo.com", "abcd", "estudiante"));
  assert.equal((await api("PATCH", `/api/usuarios/${n.datos.id}`, { activo: false }, doc)).datos.activo, false);
  assert.equal((await api("POST", "/api/auth/login", { correo: "nuevo@demo.com", clave: "abcd", rol: "estudiante" })).estado, 403);
  const adminId = (await consultar("SELECT id_usuario id FROM usuarios WHERE correo = 'admin@demo.com'"))[0].id;
  assert.equal((await api("PATCH", `/api/usuarios/${adminId}`, { activo: false }, adm)).estado, 400, "no puede desactivarse a sí mismo");
  assert.equal((await api("PATCH", `/api/usuarios/${adminId}`, { activo: false }, doc)).estado, 403, "docente no toca al administrador");
  assert.equal((await api("PATCH", `/api/usuarios/${n.datos.id}`, { activo: true }, doc)).datos.activo, true);
  // Un token de una cuenta desactivada deja de servir de inmediato
  const tn = await entrar("nuevo@demo.com", "abcd", "estudiante");
  await api("PATCH", `/api/usuarios/${n.datos.id}`, { activo: false }, doc);
  assert.equal((await api("GET", "/api/curso", null, tn)).estado, 401);
});

test("banco de preguntas: validación, versiones y baja lógica", async () => {
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  const modulo = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[1].id;   // módulo 2
  const nueva = (extra = {}) => ({ modulo, tipo: "opcion", enunciado: "¿Prueba?", explicacion: "Porque sí.", opciones: [{ texto: "A", correcta: true }, { texto: "B" }], ...extra });

  assert.equal((await api("POST", "/api/preguntas", nueva({ enunciado: "" }), adm)).estado, 400);
  assert.equal((await api("POST", "/api/preguntas", nueva({ opciones: [{ texto: "A", correcta: true }] }), adm)).estado, 400);
  assert.equal((await api("POST", "/api/preguntas", nueva({ opciones: [{ texto: "A" }, { texto: "B" }] }), adm)).estado, 400, "sin correcta");
  assert.equal((await api("POST", "/api/preguntas", nueva({ opciones: [{ texto: "A", correcta: true }, { texto: "B", correcta: true }] }), adm)).estado, 400, "dos correctas");
  assert.equal((await api("POST", "/api/preguntas", nueva({ tipo: "otro" }), adm)).estado, 400);

  const c = await api("POST", "/api/preguntas", nueva(), adm);
  assert.equal(c.estado, 201);
  assert.equal((await api("GET", `/api/preguntas?modulo=${modulo}`, null, adm)).datos.length, 11);
  const e = await api("PUT", `/api/preguntas/${c.datos.id}`, nueva({ enunciado: "¿Prueba editada?" }), adm);
  assert.equal(e.datos.id, c.datos.id, "sin respuestas previas se edita en el sitio");

  const vf = await api("POST", "/api/preguntas", nueva({ tipo: "vf", opciones: [{ texto: "lo que sea", correcta: true }, { texto: "otro" }] }), adm);
  assert.deepEqual(vf.datos.opciones.map((o) => o.texto), ["Verdadero", "Falso"]);

  // Una pregunta ya respondida se versiona: la vieja queda inactiva y conserva su historial
  const resp = (await consultar("SELECT DISTINCT id_pregunta id FROM respuestas_estudiante WHERE id_opcion IS NOT NULL LIMIT 1"))[0].id;
  const modResp = (await consultar("SELECT e.id_modulo m FROM preguntas p JOIN evaluaciones e USING(id_evaluacion) WHERE p.id_pregunta = ?", [resp]))[0].m;
  const vieja = (await api("GET", `/api/preguntas?modulo=${modResp}`, null, adm)).datos.find((p) => p.id === resp);
  const v = await api("PUT", `/api/preguntas/${resp}`, { ...nueva({ modulo: modResp }), enunciado: "Versión nueva" }, adm);
  assert.notEqual(v.datos.id, resp);
  assert.equal((await consultar("SELECT activa FROM preguntas WHERE id_pregunta = ?", [resp]))[0].activa, 0);
  assert.equal((await consultar("SELECT enunciado FROM preguntas WHERE id_pregunta = ?", [resp]))[0].enunciado, vieja.enunciado, "el texto viejo se conserva");
  assert.ok((await consultar("SELECT COUNT(*) n FROM respuestas_estudiante WHERE id_pregunta = ? AND id_opcion IS NOT NULL", [resp]))[0].n > 0, "el historial sigue ahí");

  assert.equal((await api("DELETE", `/api/preguntas/${c.datos.id}`, null, adm)).estado, 200);
  assert.equal((await api("DELETE", `/api/preguntas/${c.datos.id}`, null, adm)).estado, 404);
  assert.equal((await consultar("SELECT COUNT(*) n FROM preguntas WHERE id_pregunta = ?", [c.datos.id]))[0].n, 1, "se desactivó, no se borró");
});

test("evaluación: usa TODAS las preguntas del banco, en su orden, y se actualiza si el banco cambia", async () => {
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const t = await entrar("carlos@demo.com", "1234", "estudiante");
  const mods = await consultar("SELECT id_modulo id FROM modulos ORDER BY orden");
  assert.equal((await api("POST", `/api/evaluaciones/${mods[2].id}/iniciar`, null, t)).estado, 403, "módulo 3 sigue bloqueado para Carlos");
  const m2 = mods[1].id;
  await estudiarModulo(t, m2);
  const nueva = { modulo: m2, tipo: "opcion", enunciado: "¿Pregunta número 11?", explicacion: "Porque sí.", opciones: [{ texto: "A", correcta: true }, { texto: "B" }] };

  // 1) intento abierto con las 10 preguntas iniciales
  const lista = (await api("GET", `/api/preguntas?modulo=${m2}`, null, doc)).datos;
  const a = await api("POST", `/api/evaluaciones/${m2}/iniciar`, null, t);
  assert.equal(a.datos.total, lista.length);
  assert.deepEqual(a.datos.preguntas.map((p) => p.id), lista.map((p) => p.id), "mismo orden que el banco");

  // 2) el docente agrega la 11: el intento abierto se rehace con 11, la nueva al final
  const c = await api("POST", "/api/preguntas", nueva, doc);
  assert.equal(c.estado, 201);
  const b = await api("POST", `/api/evaluaciones/${m2}/iniciar`, null, t);
  assert.equal(b.datos.total, lista.length + 1, "la pregunta nueva entra en la evaluación");
  assert.equal(b.datos.preguntas[b.datos.preguntas.length - 1].id, c.datos.id, "y queda de última");
  assert.notEqual(b.datos.intento, a.datos.intento, "el intento viejo se descartó");
  assert.equal((await consultar("SELECT COUNT(*) n FROM intentos_evaluacion WHERE id_intento = ?", [a.datos.intento]))[0].n, 0);

  // 3) el docente la sube al primer lugar
  const ids = [c.datos.id, ...lista.map((p) => p.id)];
  assert.equal((await api("PUT", "/api/preguntas-orden", { modulo: m2, ids: ids.slice(1) }, doc)).estado, 409, "lista incompleta");
  assert.equal((await api("PUT", "/api/preguntas-orden", { modulo: m2, ids }, t)).estado, 403, "el estudiante no ordena");
  const o = await api("PUT", "/api/preguntas-orden", { modulo: m2, ids }, doc);
  assert.equal(o.estado, 200);
  assert.deepEqual(o.datos.map((p) => p.id), ids);
  const d = await api("POST", `/api/evaluaciones/${m2}/iniciar`, null, t);
  assert.deepEqual(d.datos.preguntas.map((p) => p.id), ids, "la evaluación respeta el nuevo orden");

  // 4) sin preguntas no hay evaluación
  for (const id of ids) await api("DELETE", `/api/preguntas/${id}`, null, adm);
  assert.equal((await api("POST", `/api/evaluaciones/${m2}/iniciar`, null, t)).estado, 409);
});

test("historial del simulador", async () => {
  const t = await entrar("estudiante@demo.com", "1234", "estudiante");
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  assert.equal((await api("POST", "/api/simulador/sesiones", { modo: "raro" }, t)).estado, 400);
  const s = await api("POST", "/api/simulador/sesiones", { modo: "practica" }, t);
  assert.equal(s.estado, 201);
  assert.equal((await api("PATCH", `/api/simulador/sesiones/${s.datos.id}/fin`, null, t)).estado, 200);
  assert.equal((await api("PATCH", `/api/simulador/sesiones/${s.datos.id}/fin`, null, t)).estado, 200, "terminar dos veces no falla");
  assert.equal((await api("PATCH", "/api/simulador/sesiones/99999/fin", null, t)).estado, 404);
  const mias = (await api("GET", "/api/simulador/sesiones/mias", null, t)).datos;
  assert.equal(mias.length, 4);   // 3 de demostración + la nueva
  assert.ok(mias[0].duracionSeg >= 0);
  const uso = (await api("GET", "/api/reportes/uso", null, adm)).datos;
  assert.equal(uso.find((u) => u.correo === "estudiante@demo.com").cantidad, 4);
});

test("rutas inexistentes y entradas raras responden con JSON ordenado", async () => {
  const adm = await entrar("admin@demo.com", "admin123", "staff");
  assert.equal((await api("GET", "/api/no-existe", null, adm)).estado, 404);
  const mal = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{no es json" });
  assert.equal(mal.status, 400);
  assert.equal((await api("POST", "/api/auth/login", { correo: { $ne: "" }, clave: { $ne: "" }, rol: "staff" })).estado, 401, "inyección con objetos no entra");
  assert.equal((await fetch(base + "/backend/.env")).status, 404);
  assert.equal((await fetch(base + "/")).status, 200);
});

/* Los archivos subidos en las pruebas se borran de la base al terminar. */
async function quitarMedio(url) {
  const nombre = String(url).split("/").pop();
  for (const f of await consultar("SELECT id_medio FROM medios WHERE nombre = ?", [nombre])) {
    await consultar("DELETE FROM medios_partes WHERE id_medio = ?", [f.id_medio]);
    await consultar("DELETE FROM medios WHERE id_medio = ?", [f.id_medio]);
  }
}

test("videos: video opcional en las preguntas y subida de archivos", async () => {
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const yt = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const modulo = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[2].id;
  const pq = { modulo, tipo: "opcion", enunciado: "¿Con video?", explicacion: "Sí.", opciones: [{ texto: "A", correcta: true }, { texto: "B" }] };
  assert.equal((await api("POST", "/api/preguntas", { ...pq, video: "javascript:alert(1)" }, doc)).estado, 400);
  const c = await api("POST", "/api/preguntas", { ...pq, video: yt }, doc);
  assert.equal(c.estado, 201);
  assert.equal(c.datos.video, yt);
  const e = await api("PUT", "/api/preguntas/" + c.datos.id, { ...pq, video: "" }, doc);
  assert.equal(e.datos.video, null, "el video es opcional y se puede quitar");

  // subida: el cuerpo es el archivo; se revisa la firma del formato
  const subir = (cuerpo, nombre, token) => fetch(`${base}/api/videos?nombre=${encodeURIComponent(nombre)}`, {
    method: "POST", body: cuerpo, headers: { "Content-Type": "video/mp4", ...(token ? { Authorization: "Bearer " + token } : {}) } });
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(2000, 7)]);
  assert.equal((await subir(mp4, "clase.mp4", est)).status, 403, "el estudiante no sube videos");
  assert.equal((await subir(Buffer.from("hola, no soy un video"), "falso.mp4", doc)).status, 400, "se rechaza un archivo que no es video");
  assert.equal((await subir(mp4, "virus.exe", doc)).status, 400, "solo extensiones de video");
  const ok = await subir(mp4, "Clase 3: Motor (final).MP4", doc);
  assert.equal(ok.status, 201);
  const sub = await ok.json();
  assert.match(sub.url, /^assets\/videos\/clase-3-motor-final-[0-9a-f]{6}\.mp4$/);
  const publicado = await fetch(`${base}/${sub.url}`);
  assert.equal(publicado.status, 200, "el video queda publicado");
  assert.ok(Buffer.from(await publicado.arrayBuffer()).equals(mp4), "se guarda en la base de datos y vuelve idéntico");
  const tramo = await fetch(`${base}/${sub.url}`, { headers: { Range: "bytes=4-11" } });
  assert.equal(tramo.status, 206, "el video se puede adelantar");
  assert.equal(Buffer.from(await tramo.arrayBuffer()).toString("latin1"), "ftypisom");
  const lista = await api("GET", "/api/videos", null, doc);
  assert.ok(lista.datos.videos.some((v) => v.url === sub.url));
  assert.ok(lista.datos.espacio.total > 0, "informa el espacio para archivos");
  const conLocal = await api("POST", "/api/preguntas", { ...pq, video: sub.url }, doc);
  assert.equal(conLocal.datos.video, sub.url);
  await quitarMedio(sub.url);
});

test("imágenes: subida desde el computador e imagen en preguntas, actividades y lecciones", async () => {
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const subir = (cuerpo, nombre, token) => fetch(`${base}/api/imagenes?nombre=${encodeURIComponent(nombre)}`, {
    method: "POST", body: cuerpo, headers: { "Content-Type": "image/png", ...(token ? { Authorization: "Bearer " + token } : {}) } });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500, 3)]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 1)]);
  assert.equal((await subir(png, "pieza.png", est)).status, 403, "el estudiante no sube imágenes");
  assert.equal((await subir(Buffer.from("<svg onload=alert(1)>"), "falsa.png", doc)).status, 400, "se rechaza lo que no es imagen");
  assert.equal((await subir(png, "virus.exe", doc)).status, 400, "solo extensiones de imagen");
  const ok = await subir(png, "Bujía nueva (NGK).PNG", doc);
  assert.equal(ok.status, 201);
  const sub = await ok.json();
  assert.match(sub.url, /^assets\/imagenes\/bujia-nueva-ngk-[0-9a-f]{6}\.png$/);
  const publicada = await fetch(`${base}/${sub.url}`);
  assert.equal(publicada.status, 200, "la imagen queda publicada");
  assert.ok(Buffer.from(await publicada.arrayBuffer()).equals(png), "se guarda en la base de datos y vuelve idéntica");
  const real = await (await subir(jpg, "foto.png", doc)).json();
  assert.match(real.url, /\.jpg$/, "se guarda con la extensión de su formato real");
  const lista = await api("GET", "/api/imagenes", null, doc);
  assert.ok(lista.datos.imagenes.some((v) => v.url === sub.url));

  const modulo = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[2].id;
  const pq = { modulo, tipo: "opcion", enunciado: "¿Con imagen?", explicacion: "Sí.", opciones: [{ texto: "A", correcta: true }, { texto: "B" }] };
  assert.equal((await api("POST", "/api/preguntas", { ...pq, imagen: "javascript:alert(1)" }, doc)).estado, 400);
  const q = await api("POST", "/api/preguntas", { ...pq, imagen: sub.url }, doc);
  assert.equal(q.estado, 201); assert.equal(q.datos.imagen, sub.url);
  assert.equal((await api("PUT", "/api/preguntas/" + q.datos.id, { ...pq, imagen: "" }, doc)).datos.imagen, null, "la imagen es opcional");

  const m1 = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[0].id;
  const c = await api("GET", `/api/contenido/${m1}`, null, doc);
  const l = c.datos.lecciones[0], a = c.datos.actividades[0];
  const el = await api("PUT", `/api/lecciones/${l.id}`, { titulo: l.titulo, contenido: l.contenido, claves: l.claves, videos: l.videos, imagenes: [{ titulo: "Bujía", url: sub.url }, { url: real.url }] }, doc);
  assert.equal(el.estado, 200);
  const ea = await api("PUT", `/api/actividades/${a.id}`, { tipo: a.tipo, titulo: a.titulo, instrucciones: a.instrucciones, items: a.items, imagen: sub.url }, doc);
  assert.equal(ea.estado, 200);
  const curso = await api("GET", "/api/curso", null, est);
  const mod = curso.datos.modulos.find((m) => m.id === m1);
  assert.equal(mod.lecciones.find((x) => x.id === l.id).imagenes.length, 2, "el estudiante ve las imágenes de la lección");
  assert.equal(mod.actividades.find((x) => x.id === a.id).imagen, sub.url);
  await api("PUT", `/api/lecciones/${l.id}`, { titulo: l.titulo, contenido: l.contenido, claves: l.claves, videos: l.videos, imagenes: [] }, doc);
  await api("PUT", `/api/actividades/${a.id}`, { tipo: a.tipo, titulo: a.titulo, instrucciones: a.instrucciones, items: a.items, imagen: "" }, doc);
  for (const u of [sub.url, real.url]) await quitarMedio(u);
});

test("contenido: el docente edita lecciones, actividades y módulos (borrador → publicado)", async () => {
  const doc = await entrar("docente@demo.com", "docente123", "staff");
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const yt = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const m1 = (await consultar("SELECT id_modulo AS id FROM modulos ORDER BY orden"))[0].id;

  // permisos: el estudiante no edita; el docente sí, y también los ajustes
  assert.equal((await api("GET", `/api/contenido/${m1}`, null, est)).estado, 403);
  const c = await api("GET", `/api/contenido/${m1}`, null, doc);
  assert.equal(c.estado, 200);
  assert.ok(c.datos.actividades[0].items[0].respuesta, "el docente ve las respuestas para poder editarlas");
  assert.equal((await api("PUT", "/api/ajustes/umbral", { valor: 70 }, doc)).estado, 200, "el docente cambia los ajustes");

  // lección: editar texto, ideas y videos
  const l = c.datos.lecciones[0];
  assert.equal((await api("PUT", `/api/lecciones/${l.id}`, { titulo: l.titulo, contenido: "", claves: [] }, doc)).estado, 400);
  const e = await api("PUT", `/api/lecciones/${l.id}`, { titulo: l.titulo, contenido: l.contenido + "\n\nPárrafo nuevo.", claves: ["Idea"], videos: [{ titulo: "Motor", url: yt }, { url: "assets/videos/a.mp4" }] }, doc);
  assert.equal(e.estado, 200);
  const curso = (await api("GET", "/api/curso", null, est)).datos;
  const vista = curso.modulos[0].lecciones.find((x) => x.id === l.id);
  assert.equal(vista.videos.length, 2);
  assert.ok(vista.texto.includes("Párrafo nuevo."));

  // actividad de ordenar con video: el orden escrito es el correcto
  assert.equal((await api("POST", `/api/modulos/${m1}/actividades`, { tipo: "relacionar", titulo: "x", items: [{ termino: "a", respuesta: "b" }] }, doc)).estado, 400);
  const a = await api("POST", `/api/modulos/${m1}/actividades`, { tipo: "ordenar", titulo: "Pasos", video: yt, items: [{ termino: "Uno" }, { termino: "Dos" }, { termino: "Tres" }] }, doc);
  assert.equal(a.estado, 201);
  const items = await consultar("SELECT termino, respuesta FROM actividad_items WHERE id_actividad = ? ORDER BY respuesta", [a.datos.id]);
  assert.deepEqual(items.map((i) => i.termino), ["Uno", "Dos", "Tres"]);
  assert.equal((await api("DELETE", `/api/actividades/${a.datos.id}`, null, doc)).estado, 200);

  // módulo nuevo: borrador invisible para el estudiante hasta publicarlo
  const n = await api("POST", "/api/modulos", { nombre: "Motos automáticas", descripcion: "CVT", nivel: "intermedio" }, doc);
  assert.equal(n.estado, 201);
  const idN = n.datos.modulo.id;
  assert.equal(n.datos.modulo.publicado, false);
  assert.ok(!(await api("GET", "/api/curso", null, est)).datos.modulos.some((m) => m.id === idN), "el estudiante no ve el borrador");
  assert.ok((await api("GET", "/api/curso", null, doc)).datos.modulos.some((m) => m.id === idN), "el docente sí");
  assert.equal((await api("PUT", `/api/modulos/${idN}/publicar`, { publicado: true }, doc)).estado, 400, "vacío no se publica");
  await api("POST", `/api/modulos/${idN}/lecciones`, { titulo: "CVT", contenido: "La transmisión CVT..." }, doc);
  await api("POST", "/api/preguntas", { modulo: idN, tipo: "vf", enunciado: "¿La CVT tiene cambios fijos?", explicacion: "No.", opciones: [{ texto: "Verdadero" }, { texto: "Falso", correcta: true }] }, doc);
  const p = await api("PUT", `/api/modulos/${idN}/publicar`, { publicado: true }, doc);
  assert.equal(p.estado, 200);
  assert.ok((await api("GET", "/api/curso", null, est)).datos.modulos.some((m) => m.id === idN && m.tieneDesafio === false), "publicado y sin desafío");
  assert.equal((await api("DELETE", `/api/modulos/${idN}`, null, doc)).estado, 409, "publicado no se elimina");
  await api("PUT", `/api/modulos/${idN}/publicar`, { publicado: false }, doc);
  assert.equal((await api("DELETE", `/api/modulos/${idN}`, null, doc)).estado, 200);
});

test("crear cuenta: el estudiante entra de una vez; el docente queda como solicitud que aprueba el administrador", async () => {
  const base = { clave: "secreta1", pregunta: "mascota", respuesta: "Toby" };
  const est = await api("POST", "/api/auth/registro", { ...base, nombre: "Nuevo Estudiante", correo: "nuevo.est@demo.com" });
  assert.equal(est.estado, 201); assert.ok(est.datos.token); assert.equal(est.datos.usuario.rol, "estudiante");
  assert.equal((await api("POST", "/api/auth/registro", { ...base, nombre: "X", correo: "x@demo.com", tipo: "admin" })).estado, 400, "nadie se crea administrador");
  assert.equal((await api("POST", "/api/auth/registro", { ...base, nombre: "Profe Sin Nota", correo: "p0@demo.com", tipo: "docente" })).estado, 400, "el docente debe decir quién es");

  const sol = await api("POST", "/api/auth/registro", { ...base, nombre: "Profe Nueva", correo: "profe.nueva@demo.com", tipo: "docente", solicitud: "Docente de mecánica, SENA Aguachica" });
  assert.equal(sol.estado, 202); assert.equal(sol.datos.pendiente, true); assert.equal(sol.datos.token, undefined, "sin sesión hasta que lo aprueben");
  assert.equal((await api("POST", "/api/auth/registro", { ...base, nombre: "Otra", correo: "profe.nueva@demo.com", tipo: "docente", solicitud: "Otra vez" })).estado, 409);
  const intento = await api("POST", "/api/auth/login", { correo: "profe.nueva@demo.com", clave: "secreta1", rol: "docente" });
  assert.equal(intento.estado, 403); assert.match(intento.datos.error, /aprobación del administrador/);

  const adm = await entrar("admin@demo.com", "admin123", "staff");
  const doc = await entrar("docente@demo.com", "docente123", "docente");
  assert.equal((await api("GET", "/api/solicitudes-docente", null, doc)).estado, 403, "el docente no aprueba docentes");
  const lista = (await api("GET", "/api/solicitudes-docente", null, adm)).datos.solicitudes;
  const s = lista.find((x) => x.correo === "profe.nueva@demo.com");
  assert.ok(s && /SENA/.test(s.nota));
  assert.ok(!(await api("GET", "/api/usuarios", null, adm)).datos.some((u) => u.correo === "profe.nueva@demo.com"), "la solicitud no aparece como cuenta");
  assert.equal((await api("POST", `/api/solicitudes-docente/${s.id}/aprobar`, null, adm)).datos.rol, "docente");
  assert.equal((await api("POST", "/api/auth/login", { correo: "profe.nueva@demo.com", clave: "secreta1", rol: "docente" })).estado, 200, "aprobada: ya entra");
  assert.equal((await api("POST", `/api/solicitudes-docente/${s.id}/aprobar`, null, adm)).estado, 404, "no se aprueba dos veces");

  // Rechazar: la solicitud se borra y el correo queda libre
  const sol2 = await api("POST", "/api/auth/registro", { ...base, nombre: "Profe Falso", correo: "falso@demo.com", tipo: "docente", solicitud: "Quiero ser docente" });
  assert.equal(sol2.estado, 202);
  const id2 = (await api("GET", "/api/solicitudes-docente", null, adm)).datos.solicitudes.find((x) => x.correo === "falso@demo.com").id;
  assert.equal((await api("DELETE", `/api/solicitudes-docente/${id2}`, null, adm)).estado, 200);
  assert.equal((await api("POST", "/api/auth/registro", { ...base, nombre: "Ahora Estudiante", correo: "falso@demo.com" })).estado, 201, "el correo quedó libre");
});

test("tutor IA: reglas del servidor antes de llamar a Gemini", async () => {
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const doc = await entrar("docente@demo.com", "docente123", "docente");
  const e = (await api("GET", "/api/tutor/estado", null, est)).datos;
  assert.equal(typeof e.configurado, "boolean"); assert.equal(e.activo, true); assert.ok(e.restantes >= 0);
  assert.equal((await api("POST", "/api/tutor/preguntar", { mensaje: "" }, est)).estado, 400);
  assert.equal((await api("POST", "/api/tutor/preguntar", { mensaje: "x".repeat(601) }, est)).estado, 400);
  if (!e.configurado) assert.equal((await api("POST", "/api/tutor/preguntar", { mensaje: "¿Qué hace la bujía?" }, est)).estado, 503, "sin clave: no configurado");
  assert.equal((await api("PUT", "/api/ajustes/tutor", { activo: false, limite: 10 }, est)).estado, 403, "el estudiante no cambia ajustes");
  assert.equal((await api("PUT", "/api/ajustes/tutor", { activo: true, limite: 0 }, doc)).estado, 400);
  const g = (await api("PUT", "/api/ajustes/tutor", { activo: true, limite: 12 }, doc)).datos;
  assert.equal(g.limite, 12);
  assert.equal((await api("GET", "/api/tutor/estado", null, est)).datos.limite, 12);
  assert.equal((await api("GET", "/api/tutor/dudas", null, est)).estado, 403);
  assert.ok(Array.isArray((await api("GET", "/api/tutor/dudas", null, doc)).datos.recientes));
  await api("PUT", "/api/ajustes/tutor", { activo: true, limite: 30 }, doc);
});

test("guías: todos las leen; el docente agrega texto, enlaces, video e imagen", async () => {
  const est = await entrar("estudiante@demo.com", "1234", "estudiante");
  const doc = await entrar("docente@demo.com", "docente123", "docente");
  const lista = (await api("GET", "/api/guias", null, est)).datos.guias;
  assert.ok(lista.length >= 9, "arranca con las guías básicas");
  const motor = lista[0];
  const cambio = { titulo: motor.titulo, resumen: motor.resumen, contenido: "El motor de 4 tiempos:\n\n- Admisión\n- Compresión",
    enlaces: [{ titulo: "Manual del fabricante", url: "https://ejemplo.com/manual.pdf" }], video: "https://www.youtube.com/watch?v=abc123", imagen: "" };
  assert.equal((await api("PUT", `/api/guias/${motor.id}`, cambio, est)).estado, 403, "el estudiante no edita");
  assert.equal((await api("PUT", `/api/guias/${motor.id}`, { ...cambio, enlaces: [{ url: "javascript:alert(1)" }] }, doc)).estado, 400);
  const g = (await api("PUT", `/api/guias/${motor.id}`, cambio, doc)).datos;
  assert.equal(g.enlaces[0].url, "https://ejemplo.com/manual.pdf");
  assert.match(g.contenido, /Compresión/);
  const nueva = await api("POST", "/api/guias", { titulo: "Lubricación", resumen: "El aceite reduce la fricción." }, doc);
  assert.equal(nueva.estado, 201);
  const ids = (await api("GET", "/api/guias", null, doc)).datos.guias.map((x) => x.id);
  const orden = (await api("PUT", "/api/guias-orden", { ids: [nueva.datos.id, ...ids.filter((i) => i !== nueva.datos.id)] }, doc)).datos.guias;
  assert.equal(orden[0].titulo, "Lubricación");
  assert.equal((await api("DELETE", `/api/guias/${nueva.datos.id}`, null, doc)).estado, 200);
  assert.equal((await api("GET", "/api/guias", null, est)).datos.guias.length, lista.length);
});
