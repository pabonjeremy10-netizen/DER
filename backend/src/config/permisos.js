/* =====================================================================
   permisos.js — Qué puede hacer cada rol (control de acceso por roles).
   El administrador puede todo; el docente gestiona el curso completo (contenido, banco, ajustes y estudiantes). Solo el administrador crea docentes y administradores.
   ===================================================================== */
const PERMISOS = {
  admin: ["progreso.ver", "reportes.ver", "banco.ver", "banco.editar", "contenido.editar", "ajustes.editar", "usuarios.gestionar", "usuarios.roles"],
  docente: ["progreso.ver", "reportes.ver", "banco.ver", "banco.editar", "contenido.editar", "ajustes.editar", "usuarios.gestionar"],
  estudiante: []
};

const ROLES = ["estudiante", "docente", "admin"];
const tiene = (rol, permiso) => (PERMISOS[rol] || []).includes(permiso);

module.exports = { PERMISOS, ROLES, tiene };
