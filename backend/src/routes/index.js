/* =====================================================================
   routes/index.js — Mapa completo de la API. Cada ruta solo valida quién
   puede entrar y delega el trabajo en un servicio.
   ===================================================================== */
const { Router } = require("express");
const rateLimit = require("express-rate-limit");
const { autenticar, soloRol, requierePermiso, firmar } = require("../middleware/auth");
const { google } = require("../config/env");
const { validar, error } = require("../utils/http");
const { consultar } = require("../db/pool");

const usuarios = require("../services/usuarios");
const curso = require("../services/curso");
const progreso = require("../services/progreso");
const actividades = require("../services/actividades");
const evaluaciones = require("../services/evaluaciones");
const desafios = require("../services/desafios");
const preguntas = require("../services/preguntas");
const videos = require("../services/videos");
const imagenes = require("../services/imagenes");
const medios = require("../services/medios");
const contenido = require("../services/contenido");
const simulador = require("../services/simulador");
const reportes = require("../services/reportes");
const ajustes = require("../services/ajustes");
const tutor = require("../services/tutor");
const guias = require("../services/guias");

const r = Router();
const estudiante = soloRol("estudiante");

// ---- Estado del servidor (sin sesión) ----
r.get("/salud", async (_req, res) => { await consultar("SELECT 1"); res.json({ ok: true, baseDeDatos: "conectada" }); });

// ---- Autenticación ----
/* Las pruebas automáticas (npm test) inician sesión decenas de veces seguidas: ahí se apagan los límites.
   En el servidor real esta variable no existe y los límites siempre funcionan. */
const sinLimites = () => process.env.DER_SIN_LIMITES === "1";
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, skip: sinLimites,
  handler: (_req, res) => res.status(429).json({ error: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." })
});
r.post("/auth/login", limiteLogin, async (req, res) => {
  const u = await usuarios.iniciarSesion(req.body.correo, req.body.clave, req.body.rol);
  res.json({ token: firmar(u), usuario: u });
});
// Entrar con Google: el navegador pide el ID de cliente (público) y manda la credencial que le dio Google.
r.get("/auth/proveedores", (_req, res) => res.json({ google: google.clienteId || null }));
r.post("/auth/google", limiteLogin, async (req, res) => {
  const b = req.body || {};
  const u = await usuarios.conGoogle(b.credencial, google.clienteId, b.tipo ? { tipo: b.tipo, solicitud: b.solicitud, clave: b.clave, pregunta: b.pregunta, respuesta: b.respuesta } : null);
  if (u.pendiente) return res.status(202).json({ pendiente: true, nombre: u.nombre, correo: u.correo });   // docente: espera al administrador
  res.json({ token: firmar(u), usuario: u, nueva: !!u.nueva });
});
r.get("/auth/me", autenticar, (req, res) => res.json({ usuario: req.usuario }));

// Crear cuenta y recuperar contraseña (sin sesión). Límite más estricto: son las rutas que alguien intentaría forzar.
const limiteCuenta = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false, skip: sinLimites,
  handler: (_req, res) => res.status(429).json({ error: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." })
});
r.post("/auth/registro", limiteCuenta, async (req, res) => {
  const u = await usuarios.registrar(req.body || {});
  // Docente: queda como solicitud; no hay sesión hasta que el administrador la apruebe.
  if (u.pendiente) return res.status(202).json({ pendiente: true, nombre: u.nombre, correo: u.correo });
  res.status(201).json({ token: firmar(u), usuario: u });
});
r.post("/auth/recuperar/pregunta", limiteCuenta, async (req, res) => res.json(await usuarios.preguntaDe((req.body || {}).correo)));
r.post("/auth/recuperar", limiteCuenta, async (req, res) => res.json(await usuarios.recuperar(req.body || {})));

// Todo lo demás requiere sesión
r.use(autenticar);

// ---- Mi cuenta (cualquier rol) ----
r.get("/cuenta", async (req, res) => res.json(await usuarios.miCuenta(req.usuario.id)));
r.put("/cuenta", async (req, res) => res.json(await usuarios.actualizarMiCuenta(req.usuario.id, req.body || {})));

// ---- Usuarios (docente y administrador) ----
r.get("/usuarios", requierePermiso("usuarios.gestionar"), async (req, res) => res.json(await usuarios.listar({ rol: req.query.rol })));
r.post("/usuarios", requierePermiso("usuarios.gestionar"), async (req, res) => res.status(201).json(await usuarios.crear(req.body, req.usuario)));
r.patch("/usuarios/:id", requierePermiso("usuarios.gestionar"), async (req, res) =>
  res.json(await usuarios.actualizar(validar.entero(req.params.id, "El usuario"), req.body, req.usuario)));

// Solicitudes de cuenta docente: solo el administrador las ve, aprueba o rechaza.
r.get("/solicitudes-docente", requierePermiso("usuarios.roles"), async (_req, res) => res.json({ solicitudes: await usuarios.solicitudes() }));
r.post("/solicitudes-docente/:id/aprobar", requierePermiso("usuarios.roles"), async (req, res) =>
  res.json(await usuarios.aprobarSolicitud(validar.entero(req.params.id, "La solicitud"))));
r.delete("/solicitudes-docente/:id", requierePermiso("usuarios.roles"), async (req, res) =>
  res.json(await usuarios.rechazarSolicitud(validar.entero(req.params.id, "La solicitud"))));

// ---- Tutor con IA (Gemini). La clave vive en el servidor; aquí se aplican las reglas. ----
const limiteTutor = rateLimit({
  windowMs: 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, skip: sinLimites,
  keyGenerator: (req) => "u" + req.usuario.id,              // por persona, no por computador
  handler: (_req, res) => res.status(429).json({ error: "Vas muy rápido: espera un momento antes de la siguiente pregunta." })
});
r.get("/tutor/estado", async (req, res) => res.json(await tutor.estado(req.usuario)));
r.post("/tutor/preguntar", limiteTutor, async (req, res) => res.json(await tutor.preguntar(req.usuario, req.body || {})));
r.get("/tutor/historial", async (req, res) => res.json(await tutor.historial(req.usuario, req.query || {})));
r.get("/tutor/dudas", requierePermiso("progreso.ver"), async (_req, res) => res.json(await tutor.dudas()));
r.put("/ajustes/tutor", requierePermiso("ajustes.editar"), async (req, res) => res.json(await tutor.guardarAjustes(req.body || {})));
r.post("/ajustes/tutor/diagnostico", requierePermiso("ajustes.editar"), async (_req, res) => res.json(await tutor.diagnostico()));
r.put("/ajustes/tutor/clave", soloRol("admin"), async (req, res) => res.json(await tutor.guardarClave(req.body || {})));
r.delete("/ajustes/tutor/clave", soloRol("admin"), async (_req, res) => res.json(await tutor.quitarClave()));

// ---- Curso y progreso ----
r.get("/curso", async (req, res) => res.json(await curso.obtener(req.usuario.rol !== "estudiante")));
r.get("/progreso/mio", estudiante, async (req, res) => res.json(await progreso.estadoUsuario(req.usuario.id)));
r.get("/progreso/estudiantes", requierePermiso("progreso.ver"), async (_req, res) => res.json({ estudiantes: await progreso.resumenEstudiantes() }));

r.post("/lecciones/:id/completar", estudiante, async (req, res) =>
  res.json(await progreso.completarLeccion(req.usuario.id, validar.entero(req.params.id, "La lección"))));
r.post("/actividades/:id/comprobar", estudiante, async (req, res) =>
  res.json(await actividades.comprobar(req.usuario.id, validar.entero(req.params.id, "La actividad"), req.body.respuestas)));

// ---- Evaluaciones ----
r.post("/evaluaciones/:idModulo/iniciar", estudiante, async (req, res) =>
  res.json(await evaluaciones.iniciar(req.usuario.id, validar.entero(req.params.idModulo, "El módulo"))));
r.post("/evaluaciones/intentos/:id/finalizar", estudiante, async (req, res) =>
  res.json(await evaluaciones.finalizar(req.usuario.id, validar.entero(req.params.id, "El intento"), req.body.respuestas)));

// ---- Desafíos prácticos ----
r.post("/desafios/:codigo/iniciar", estudiante, async (req, res) => res.json(await desafios.iniciar(req.usuario.id, String(req.params.codigo))));
r.post("/desafios/sesiones/:token/resultado", estudiante, async (req, res) =>
  res.json(await desafios.registrarResultado(req.usuario.id, String(req.params.token), req.body.acciones)));

// ---- Historial del simulador ----
r.post("/simulador/sesiones", estudiante, async (req, res) => res.status(201).json(await simulador.iniciar(req.usuario.id, req.body.modo)));
r.patch("/simulador/sesiones/:id/fin", estudiante, async (req, res) => { await simulador.finalizar(req.usuario.id, validar.entero(req.params.id, "La sesión")); res.json({ ok: true }); });
r.get("/simulador/sesiones/mias", estudiante, async (req, res) => res.json(await simulador.mias(req.usuario.id)));

// ---- Reportes ----
r.get("/reportes/uso", requierePermiso("reportes.ver"), async (_req, res) => res.json(await reportes.uso()));

// ---- Banco de preguntas ----
r.get("/preguntas", requierePermiso("banco.ver"), async (req, res) => res.json(await preguntas.listar(validar.entero(req.query.modulo, "El módulo"))));
r.post("/preguntas", requierePermiso("banco.editar"), async (req, res) =>
  res.status(201).json(await preguntas.crear(validar.entero(req.body.modulo, "El módulo"), req.body)));
r.put("/preguntas/:id", requierePermiso("banco.editar"), async (req, res) =>
  res.json(await preguntas.actualizar(validar.entero(req.params.id, "La pregunta"), req.body)));
r.delete("/preguntas/:id", requierePermiso("banco.editar"), async (req, res) => { await preguntas.eliminar(validar.entero(req.params.id, "La pregunta")); res.json({ ok: true }); });
r.put("/preguntas-orden", requierePermiso("banco.editar"), async (req, res) =>
  res.json(await preguntas.ordenar(validar.entero((req.body || {}).modulo, "El módulo"), (req.body || {}).ids)));

// ---- Contenido del curso: módulos, lecciones y actividades (docente y administrador) ----
const editarContenido = requierePermiso("contenido.editar");
const idDe = (req, nombre) => validar.entero(req.params.id, nombre);
// ---- Guías de mecánica (todos las leen; el docente las edita) ----
r.get("/guias", async (_req, res) => res.json({ guias: await guias.listar() }));
r.post("/guias", editarContenido, async (req, res) => res.status(201).json(await guias.crear(req.body, req.usuario.id)));
r.put("/guias-orden", editarContenido, async (req, res) => res.json({ guias: await guias.ordenar((req.body || {}).ids) }));
r.put("/guias/:id", editarContenido, async (req, res) => res.json(await guias.actualizar(validar.entero(req.params.id, "La guía"), req.body, req.usuario.id)));
r.delete("/guias/:id", editarContenido, async (req, res) => res.json(await guias.eliminar(validar.entero(req.params.id, "La guía"))));

r.get("/contenido/:id", editarContenido, async (req, res) => res.json(await contenido.obtenerModulo(idDe(req, "El módulo"))));
r.post("/modulos", editarContenido, async (req, res) => res.status(201).json(await contenido.crearModulo(req.body)));
r.put("/modulos/:id", editarContenido, async (req, res) => res.json(await contenido.actualizarModulo(idDe(req, "El módulo"), req.body)));
r.put("/modulos/:id/publicar", editarContenido, async (req, res) => res.json(await contenido.publicarModulo(idDe(req, "El módulo"), !!(req.body || {}).publicado)));
r.delete("/modulos/:id", editarContenido, async (req, res) => res.json(await contenido.eliminarModulo(idDe(req, "El módulo"))));
r.post("/modulos/:id/lecciones", editarContenido, async (req, res) => res.status(201).json(await contenido.crearLeccion(idDe(req, "El módulo"), req.body)));
r.put("/modulos/:id/lecciones-orden", editarContenido, async (req, res) => res.json(await contenido.ordenarLecciones(idDe(req, "El módulo"), (req.body || {}).ids)));
r.post("/modulos/:id/actividades", editarContenido, async (req, res) => res.status(201).json(await contenido.crearActividad(idDe(req, "El módulo"), req.body)));
r.put("/modulos/:id/actividades-orden", editarContenido, async (req, res) => res.json(await contenido.ordenarActividades(idDe(req, "El módulo"), (req.body || {}).ids)));
r.put("/lecciones/:id", editarContenido, async (req, res) => res.json(await contenido.actualizarLeccion(idDe(req, "La lección"), req.body)));
r.delete("/lecciones/:id", editarContenido, async (req, res) => res.json(await contenido.eliminarLeccion(idDe(req, "La lección"))));
r.put("/actividades/:id", editarContenido, async (req, res) => res.json(await contenido.actualizarActividad(idDe(req, "La actividad"), req.body)));
r.delete("/actividades/:id", editarContenido, async (req, res) => res.json(await contenido.eliminarActividad(idDe(req, "La actividad"))));

// ---- Videos subidos desde el computador (docente y administrador) ----
// El cuerpo es el archivo tal cual (Content-Type: video/...); el nombre original va en ?nombre=
r.get("/videos", requierePermiso("contenido.editar"), async (_req, res) => res.json({ maxBytes: videos.MAX_BYTES, videos: await videos.listar(), espacio: await medios.espacio() }));
r.post("/videos", requierePermiso("contenido.editar"), async (req, res) => res.status(201).json(await videos.guardar(req, req.query.nombre)));
// Imágenes: igual que los videos (el cuerpo es el archivo; el nombre va en ?nombre=)
r.get("/imagenes", requierePermiso("contenido.editar"), async (_req, res) => res.json({ maxBytes: imagenes.MAX_BYTES, imagenes: await imagenes.listar(), espacio: await medios.espacio() }));
r.post("/imagenes", requierePermiso("contenido.editar"), async (req, res) => res.status(201).json(await imagenes.guardar(req, req.query.nombre)));

// ---- Ajustes ----
r.put("/ajustes/umbral", requierePermiso("ajustes.editar"), async (req, res) => res.json({ umbral: await ajustes.fijarUmbral(req.body.valor) }));

r.use((req, _res, next) => next(error(404, `No existe la ruta ${req.method} /api${req.path}`)));

module.exports = r;
