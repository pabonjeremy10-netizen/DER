/* =====================================================================
   usuarios.js — Inicio de sesión y gestión de cuentas.
   Las contraseñas se guardan con hash bcrypt; jamás en texto.
   ===================================================================== */
const bcrypt = require("bcryptjs");
const { consultar, uno } = require("../db/pool");
const { error, validar } = require("../utils/http");
const { ROLES, tiene } = require("../config/permisos");

const COSTO = 10;
const HASH_FALSO = bcrypt.hashSync("no-existe", COSTO);   // para que tardar igual aunque el correo no exista

const publico = (u) => ({ id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol, activo: !!u.activo });

const SELECT = `SELECT u.id_usuario AS id, u.nombre, u.correo, u.activo, u.clave, r.nombre AS rol, u.creado_en AS creadoEn, u.ultimo_acceso AS ultimoAcceso,
                       u.estado_cuenta AS estadoCuenta, u.solicitud_nota AS solicitudNota
                  FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol`;
const PENDIENTE = "pendiente";   // docente que pidió su cuenta y espera la aprobación del administrador

/** rolSeleccionado: "estudiante" | "docente" | "admin" (lo que eligió la persona en el formulario).
    También se acepta "staff" (docente o administrador) por compatibilidad con versiones anteriores. */
const ROLES_ACCESO = ["estudiante", "docente", "admin", "staff"];
const rolCoincide = (elegido, real) => (elegido === "staff" ? real !== "estudiante" : elegido === real);
async function iniciarSesion(correo, clave, rolSeleccionado) {
  correo = String(correo || "").trim().toLowerCase();
  if (!correo || !clave) throw error(400, "Escribe tu correo y tu contraseña.");
  if (!ROLES_ACCESO.includes(rolSeleccionado)) throw error(400, "Elige si entras como estudiante, docente o administrador.");
  const u = await uno(`${SELECT} WHERE u.correo = ?`, [correo]);
  const coincide = await bcrypt.compare(String(clave), u ? u.clave : HASH_FALSO);
  if (!u || !coincide) throw error(401, "Correo o contraseña incorrectos.");
  if (u.estadoCuenta === PENDIENTE) throw error(403, "Tu solicitud de cuenta docente todavía está esperando la aprobación del administrador. Cuando la apruebe podrás entrar.");
  if (!u.activo) throw error(403, "Tu cuenta está desactivada. Habla con el administrador.");
  if (!rolCoincide(rolSeleccionado, u.rol)) throw error(403, "Esta cuenta no corresponde al rol seleccionado.");
  await consultar("UPDATE usuarios SET ultimo_acceso = UTC_TIMESTAMP() WHERE id_usuario = ?", [u.id]);
  return publico(u);
}

async function listar({ rol } = {}) {
  // Las solicitudes pendientes no son cuentas todavía: se listan aparte (solicitudes()).
  const filas = rol ? await consultar(`${SELECT} WHERE r.nombre = ? AND u.estado_cuenta IS NULL ORDER BY u.nombre`, [rol])
                    : await consultar(`${SELECT} WHERE u.estado_cuenta IS NULL ORDER BY u.nombre`);
  return filas.map((u) => ({ ...publico(u), creadoEn: u.creadoEn, ultimoAcceso: u.ultimoAcceso }));
}

async function crear(datos, actor) {
  const nombre = validar.texto(datos.nombre, "el nombre", { max: 100 });
  const correo = validar.correo(datos.correo);
  const clave = String(datos.clave || "");
  if (clave.length < 4) throw error(400, "La contraseña temporal debe tener al menos 4 caracteres.");
  const rol = datos.rol || "estudiante";
  if (!ROLES.includes(rol)) throw error(400, "Ese rol no existe.");
  if (rol !== "estudiante" && !tiene(actor.rol, "usuarios.roles")) throw error(403, "Solo un administrador puede crear docentes o administradores.");
  if (await uno("SELECT 1 FROM usuarios WHERE correo = ?", [correo])) throw error(409, "Ya existe un usuario con ese correo.");
  const r = await consultar(
    "INSERT INTO usuarios (nombre, correo, clave, activo, id_rol) VALUES (?, ?, ?, 1, (SELECT id_rol FROM roles WHERE nombre = ?))",
    [nombre, correo, await bcrypt.hash(clave, COSTO), rol]);
  return publico(await uno(`${SELECT} WHERE u.id_usuario = ?`, [r.insertId]));
}

/* ---------- Recuperación de contraseña con pregunta de seguridad ----------
   La persona elige una pregunta y guarda su respuesta (con hash, como la contraseña).
   Si olvida la contraseña, responde la pregunta y define una nueva sin depender de nadie. */
const PREGUNTAS = ["mascota", "ciudad", "colegio", "comida", "apodo", "moto"];
const CLAVE_MIN = 6;
// "  Bogotá " y "bogota" deben contar como la misma respuesta.
const normalizar = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function validarClave(clave) {
  clave = String(clave || "");
  if (clave.length < CLAVE_MIN) throw error(400, `La contraseña debe tener al menos ${CLAVE_MIN} caracteres.`);
  if (clave.length > 100) throw error(400, "La contraseña es demasiado larga.");
  return clave;
}
async function validarRecuperacion(pregunta, respuesta) {
  if (!PREGUNTAS.includes(pregunta)) throw error(400, "Elige una pregunta de seguridad.");
  const r = normalizar(respuesta);
  if (r.length < 2) throw error(400, "Escribe la respuesta a tu pregunta de seguridad.");
  if (r.length > 100) throw error(400, "La respuesta es demasiado larga.");
  return bcrypt.hash(r, COSTO);
}

/** Registro por cuenta propia.
    · tipo "estudiante" (por defecto): la cuenta queda lista y con la sesión iniciada.
    · tipo "docente": se crea como SOLICITUD (desactivada). Solo entra cuando un administrador la aprueba.
      Nadie puede darse a sí mismo permisos de docente, y el administrador nunca se puede pedir. */
async function registrar(datos) {
  const tipo = datos.tipo === undefined || datos.tipo === "" ? "estudiante" : datos.tipo;
  if (!["estudiante", "docente"].includes(tipo)) throw error(400, "Elige si la cuenta es de estudiante o de docente.");
  const nombre = validar.texto(datos.nombre, "el nombre", { max: 100 });
  const correo = validar.correo(datos.correo);
  const clave = validarClave(datos.clave);
  const respuestaHash = await validarRecuperacion(datos.pregunta, datos.respuesta);
  let nota = null;
  if (tipo === "docente") {
    nota = String(datos.solicitud || "").replace(/\s+/g, " ").trim();
    if (nota.length < 5) throw error(400, "Cuéntale al administrador quién eres: institución, programa o materia que enseñas.");
    if (nota.length > 300) throw error(400, "El mensaje para el administrador es demasiado largo (máximo 300 caracteres).");
  }
  const existe = await uno("SELECT estado_cuenta AS estado FROM usuarios WHERE correo = ?", [correo]);
  if (existe) throw error(409, existe.estado === PENDIENTE
    ? "Ya hay una solicitud de cuenta docente con ese correo esperando la aprobación del administrador."
    : "Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.");
  const r = await consultar(
    `INSERT INTO usuarios (nombre, correo, clave, activo, id_rol, pregunta_seguridad, respuesta_hash, ultimo_acceso, estado_cuenta, solicitud_nota)
     VALUES (?, ?, ?, ?, (SELECT id_rol FROM roles WHERE nombre = ?), ?, ?, IF(?, UTC_TIMESTAMP(), NULL), ?, ?)`,
    [nombre, correo, await bcrypt.hash(clave, COSTO), tipo === "estudiante", tipo, datos.pregunta, respuestaHash,
      tipo === "estudiante", tipo === "docente" ? PENDIENTE : null, nota]);
  if (tipo === "docente") return { pendiente: true, nombre, correo };
  return publico(await uno(`${SELECT} WHERE u.id_usuario = ?`, [r.insertId]));
}

/* ---------- Solicitudes de cuenta docente (solo el administrador) ---------- */
async function solicitudes() {
  const filas = await consultar(`${SELECT} WHERE u.estado_cuenta = ? ORDER BY u.creado_en`, [PENDIENTE]);
  return filas.map((u) => ({ id: u.id, nombre: u.nombre, correo: u.correo, nota: u.solicitudNota || "", creadoEn: u.creadoEn }));
}
async function solicitudPendiente(id) {
  const u = await uno(`${SELECT} WHERE u.id_usuario = ?`, [id]);
  if (!u || u.estadoCuenta !== PENDIENTE) throw error(404, "Esa solicitud ya no existe (quizá otro administrador ya la revisó).");
  return u;
}
/** Aprobar: la cuenta queda activa como docente. */
async function aprobarSolicitud(id) {
  await solicitudPendiente(id);
  await consultar("UPDATE usuarios SET activo = 1, estado_cuenta = NULL WHERE id_usuario = ? AND estado_cuenta = ?", [id, PENDIENTE]);
  return publico(await uno(`${SELECT} WHERE u.id_usuario = ?`, [id]));
}
/** Rechazar: la solicitud se borra (nunca fue una cuenta en uso) y el correo queda libre otra vez. */
async function rechazarSolicitud(id) {
  const u = await solicitudPendiente(id);
  await consultar("DELETE FROM usuarios WHERE id_usuario = ? AND estado_cuenta = ?", [id, PENDIENTE]);
  return { ok: true, correo: u.correo };
}

const SIN_RECUPERACION = "No encontramos una cuenta con recuperación activada para ese correo. Pide a tu docente que te asigne una contraseña nueva.";

/** Paso 1 de la recuperación: devuelve qué pregunta debe responder esa cuenta. */
async function preguntaDe(correo) {
  correo = validar.correo(correo);
  const u = await uno("SELECT pregunta_seguridad AS pregunta, activo FROM usuarios WHERE correo = ?", [correo]);
  if (!u || !u.activo || !u.pregunta) throw error(404, SIN_RECUPERACION);
  return { pregunta: u.pregunta };
}

/** Paso 2: si la respuesta coincide, guarda la contraseña nueva. */
async function recuperar(datos) {
  const correo = validar.correo(datos.correo);
  const clave = validarClave(datos.claveNueva);
  const u = await uno("SELECT id_usuario AS id, activo, pregunta_seguridad AS pregunta, respuesta_hash AS hash FROM usuarios WHERE correo = ?", [correo]);
  const coincide = await bcrypt.compare(normalizar(datos.respuesta), u && u.hash ? u.hash : HASH_FALSO);
  if (!u || !u.activo || !u.pregunta) throw error(404, SIN_RECUPERACION);
  if (!coincide) throw error(401, "La respuesta no coincide. Inténtalo de nuevo.");
  await consultar("UPDATE usuarios SET clave = ? WHERE id_usuario = ?", [await bcrypt.hash(clave, COSTO), u.id]);
  return { ok: true };
}

/** Mi cuenta: qué pregunta de seguridad tengo configurada (o null). */
async function miCuenta(idUsuario) {
  const u = await uno("SELECT pregunta_seguridad AS pregunta FROM usuarios WHERE id_usuario = ?", [idUsuario]);
  return { pregunta: (u && u.pregunta) || null };
}

/** Mi cuenta: cambiar mi contraseña y/o mi pregunta de seguridad. Siempre pide la contraseña actual. */
async function actualizarMiCuenta(idUsuario, datos) {
  const u = await uno("SELECT clave FROM usuarios WHERE id_usuario = ?", [idUsuario]);
  if (!u || !(await bcrypt.compare(String(datos.claveActual || ""), u.clave))) throw error(400, "La contraseña actual no es correcta.");
  const cambios = [], valores = [];
  if (datos.claveNueva) { cambios.push("clave = ?"); valores.push(await bcrypt.hash(validarClave(datos.claveNueva), COSTO)); }
  if (datos.pregunta || datos.respuesta) {
    const hash = await validarRecuperacion(datos.pregunta, datos.respuesta);
    cambios.push("pregunta_seguridad = ?", "respuesta_hash = ?"); valores.push(datos.pregunta, hash);
  }
  if (!cambios.length) throw error(400, "No hay cambios para guardar.");
  await consultar(`UPDATE usuarios SET ${cambios.join(", ")} WHERE id_usuario = ?`, [...valores, idUsuario]);
  return miCuenta(idUsuario);
}

/** Editar una cuenta (nombre, correo, rol, contraseña nueva y/o estado).
    El docente solo puede editar estudiantes; el administrador, a cualquiera.
    Si solo llega { activo }, se comporta como activar/desactivar. */
async function actualizar(id, datos, actor) {
  datos = datos || {};
  const edita = ["nombre", "correo", "rol", "clave"].some((k) => datos[k] !== undefined && datos[k] !== "");
  if (!edita) return cambiarActivo(id, datos.activo, actor);

  const u = await uno(`${SELECT} WHERE u.id_usuario = ?`, [id]);
  if (!u) throw error(404, "No existe ese usuario.");
  const admin = tiene(actor.rol, "usuarios.roles");
  if (u.rol !== "estudiante" && !admin) throw error(403, "Solo un administrador puede cambiar esta cuenta.");

  const cambios = [], valores = [];
  if (datos.nombre !== undefined && datos.nombre !== "") { cambios.push("nombre = ?"); valores.push(validar.texto(datos.nombre, "el nombre", { max: 100 })); }
  if (datos.correo !== undefined && datos.correo !== "") {
    const correo = validar.correo(datos.correo);
    if (correo !== u.correo) {
      if (await uno("SELECT 1 FROM usuarios WHERE correo = ? AND id_usuario <> ?", [correo, id])) throw error(409, "Ya existe un usuario con ese correo.");
      cambios.push("correo = ?"); valores.push(correo);
    }
  }
  if (datos.rol !== undefined && datos.rol !== "" && datos.rol !== u.rol) {
    if (!ROLES.includes(datos.rol)) throw error(400, "Ese rol no existe.");
    if (!admin) throw error(403, "Solo un administrador puede cambiar el rol de una cuenta.");
    if (u.id === actor.id) throw error(400, "No puedes cambiar tu propio rol.");
    cambios.push("id_rol = (SELECT id_rol FROM roles WHERE nombre = ?)"); valores.push(datos.rol);
  }
  if (datos.clave !== undefined && datos.clave !== "") {
    const clave = String(datos.clave);
    if (clave.length < 4) throw error(400, "La contraseña temporal debe tener al menos 4 caracteres.");
    cambios.push("clave = ?"); valores.push(await bcrypt.hash(clave, COSTO));
  }
  if (typeof datos.activo === "boolean" && datos.activo !== !!u.activo) {
    if (u.id === actor.id) throw error(400, "No puedes desactivar tu propia cuenta.");
    cambios.push("activo = ?"); valores.push(datos.activo);
  }
  if (cambios.length) await consultar(`UPDATE usuarios SET ${cambios.join(", ")} WHERE id_usuario = ?`, [...valores, id]);
  return publico(await uno(`${SELECT} WHERE u.id_usuario = ?`, [id]));
}

/** Activa o desactiva una cuenta (baja lógica: el historial se conserva). */
async function cambiarActivo(id, activo, actor) {
  if (typeof activo !== "boolean") throw error(400, "Indica si la cuenta queda activa o desactivada.");
  const u = await uno(`${SELECT} WHERE u.id_usuario = ?`, [id]);
  if (!u) throw error(404, "No existe ese usuario.");
  if (u.id === actor.id) throw error(400, "No puedes desactivar tu propia cuenta.");
  if (u.rol !== "estudiante" && !tiene(actor.rol, "usuarios.roles")) throw error(403, "Solo un administrador puede cambiar esta cuenta.");
  await consultar("UPDATE usuarios SET activo = ? WHERE id_usuario = ?", [activo, id]);
  return publico({ ...u, activo });
}

/* ---------- Entrar con Google ----------
   El navegador recibe de Google un "ID token" firmado; aquí se le pregunta a Google si es válido
   (tokeninfo) y si fue emitido para NUESTRA aplicación. Si el correo ya tiene cuenta, entra con ella;
   si no, se crea una cuenta de estudiante con una contraseña al azar (puede ponerse una después con
   «Recuperar contraseña» o desde «Mi cuenta»). */
async function conGoogle(credencial, clienteId, registro = null) {
  /* registro = null: viene de «Iniciar sesión» (solo entra si la cuenta ya existe).
     registro = { tipo, clave, pregunta, respuesta, solicitud }: viene de «Crear cuenta». Se pide también una contraseña
     para que después pueda entrar de las dos formas: con Google o con correo y contraseña. */
  registro = registro && registro.tipo ? registro : null;
  const tipo = registro && registro.tipo === "docente" ? "docente" : "estudiante";
  let nota = null;
  if (tipo === "docente") {                                          // el docente con Google también pasa por el administrador
    nota = String(registro.solicitud || "").replace(/\s+/g, " ").trim();
    if (nota.length < 5) throw error(400, "Cuéntale al administrador quién eres: institución, programa o materia que enseñas.");
    if (nota.length > 300) throw error(400, "El mensaje para el administrador es demasiado largo (máximo 300 caracteres).");
  }
  if (!clienteId) throw error(503, "El ingreso con Google no está configurado en este servidor.");
  credencial = String(credencial || "");
  if (credencial.length < 20 || credencial.length > 5000) throw error(400, "No llegó la respuesta de Google. Vuelve a intentarlo.");
  let datos;
  try {
    const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credencial), { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error("token");
    datos = await r.json();
  } catch (e) { throw error(401, "Google no confirmó tu identidad. Vuelve a intentarlo."); }
  const emisorOk = ["accounts.google.com", "https://accounts.google.com"].includes(datos.iss);
  const vigente = Number(datos.exp) * 1000 > Date.now();
  const verificado = datos.email_verified === true || datos.email_verified === "true";
  if (datos.aud !== clienteId || !emisorOk || !vigente) throw error(401, "El ingreso con Google no es válido para esta plataforma.");
  if (!datos.email || !verificado) throw error(401, "Tu correo de Google no está verificado.");
  const correo = String(datos.email).trim().toLowerCase();
  let u = await uno(`${SELECT} WHERE u.correo = ?`, [correo]);
  if (!u && !registro) throw error(404, "Ese correo de Google todavía no tiene cuenta en DER. Primero créala en «Crear cuenta».");
  if (!u) {
    const claveHash = await bcrypt.hash(validarClave(registro.clave), COSTO);
    const respuestaHash = await validarRecuperacion(registro.pregunta, registro.respuesta);
    const nombre = String(datos.name || correo.split("@")[0]).replace(/\s+/g, " ").trim().slice(0, 100) || "Estudiante";
    if (tipo === "docente") {                                        // queda como solicitud: no entra hasta que el administrador apruebe
      await consultar(
        `INSERT INTO usuarios (nombre, correo, clave, activo, id_rol, pregunta_seguridad, respuesta_hash, estado_cuenta, solicitud_nota) VALUES (?, ?, ?, 0, (SELECT id_rol FROM roles WHERE nombre = 'docente'), ?, ?, ?, ?)`,
        [nombre, correo, claveHash, registro.pregunta, respuestaHash, PENDIENTE, nota]);
      return { pendiente: true, nombre, correo };
    }
    const r = await consultar(
      `INSERT INTO usuarios (nombre, correo, clave, activo, id_rol, pregunta_seguridad, respuesta_hash, ultimo_acceso) VALUES (?, ?, ?, 1, (SELECT id_rol FROM roles WHERE nombre = 'estudiante'), ?, ?, UTC_TIMESTAMP())`,
      [nombre, correo, claveHash, registro.pregunta, respuestaHash]);
    u = await uno(`${SELECT} WHERE u.id_usuario = ?`, [r.insertId]);
    return { ...publico(u), nueva: true };
  }
  if (u.estadoCuenta === PENDIENTE) throw error(403, "Tu solicitud de cuenta docente todavía está esperando la aprobación del administrador.");
  if (!u.activo) throw error(403, "Tu cuenta está desactivada. Habla con el administrador.");
  await consultar("UPDATE usuarios SET ultimo_acceso = UTC_TIMESTAMP() WHERE id_usuario = ?", [u.id]);
  return publico(u);
}

module.exports = { conGoogle, iniciarSesion, listar, crear, cambiarActivo, actualizar, registrar, preguntaDe, recuperar, miCuenta, actualizarMiCuenta, PREGUNTAS,
  solicitudes, aprobarSolicitud, rechazarSolicitud };
