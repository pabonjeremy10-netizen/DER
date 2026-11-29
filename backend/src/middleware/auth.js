/* =====================================================================
   auth.js — Autenticación (token JWT) y autorización (roles y permisos).
   En cada petición se vuelve a consultar al usuario: si lo desactivan o
   le cambian el rol, el efecto es inmediato.
   ===================================================================== */
const jwt = require("jsonwebtoken");
const { jwt: cfg } = require("../config/env");
const { tiene } = require("../config/permisos");
const { uno } = require("../db/pool");
const { error } = require("../utils/http");

const firmar = (usuario) => jwt.sign({ sub: usuario.id }, cfg.secreto, { expiresIn: cfg.expira });

async function autenticar(req, _res, next) {
  const cab = req.headers.authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) throw error(401, "Inicia sesión para continuar.");
  let datos;
  try { datos = jwt.verify(token, cfg.secreto); } catch { throw error(401, "Tu sesión expiró. Inicia sesión de nuevo."); }
  const u = await uno(
    `SELECT u.id_usuario AS id, u.nombre, u.correo, u.activo, r.nombre AS rol
       FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol WHERE u.id_usuario = ?`, [datos.sub]);
  if (!u || !u.activo) throw error(401, "Tu cuenta no está disponible. Habla con el administrador.");
  req.usuario = { ...u, activo: !!u.activo };
  next();
}

/** Solo los roles indicados (p. ej. soloRol("estudiante")). */
const soloRol = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.usuario.rol)) throw error(403, "No tienes permiso para hacer esto.");
  next();
};

/** Solo quien tenga el permiso indicado (p. ej. requierePermiso("banco.editar")). */
const requierePermiso = (permiso) => (req, _res, next) => {
  if (!tiene(req.usuario.rol, permiso)) throw error(403, "No tienes permiso para hacer esto.");
  next();
};

module.exports = { firmar, autenticar, soloRol, requierePermiso };
