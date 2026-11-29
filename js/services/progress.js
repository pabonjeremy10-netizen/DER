/* =====================================================================
   progress.js — Progreso del estudiante. El SERVIDOR calcula los estados
   y las reglas de desbloqueo; aquí solo se descargan y se consultan
   (en memoria) para que las pantallas puedan leerlos sin esperar.
   Un módulo se completa con evaluación aprobada Y desafío superado
   (si el módulo no tiene desafío en el simulador, basta la evaluación).
   ===================================================================== */
(function (App) {
  "use strict";

  const LABELS = {
    bloqueado: "Bloqueado", disponible: "Disponible", progreso: "En progreso",
    evaluacion: "Evaluación pendiente", desafio: "Desafío práctico pendiente", completado: "Completado y aprobado"
  };

  const cache = {};        // userId -> { modulos: { [n]: estado }, intentos: [], desafios: [] }
  let estudiantes = [];    // lista de estudiantes con progreso (solo docente/administrador)

  /* Convierte lo que envía el servidor a la forma que usan las pantallas (módulos por número de orden). */
  function adaptar(m) {
    const n = App.Course.ordenDe(m.modulo);
    const umbral = App.Course.umbral();
    const pendientes = [];
    if (!m.bloqueado) {
      if (m.lecciones.hechas < m.lecciones.total) pendientes.push(`Completar las lecciones (${m.lecciones.hechas}/${m.lecciones.total})`);
      if (m.actividades.hechas < m.actividades.total) pendientes.push(`Realizar las actividades (${m.actividades.hechas}/${m.actividades.total})`);
      if (!m.evalAprobada) pendientes.push(`Aprobar la evaluación con ${umbral} % o más`);
      if (m.tieneDesafio !== false && !m.desafioAprobado) pendientes.push("Superar el desafío práctico en el simulador");
    }
    return {
      mod: n, codigo: m.codigo, etiqueta: LABELS[m.codigo], locked: m.bloqueado, pct: m.pct,
      lessons: m.lecciones.total, lDone: m.lecciones.hechas, acts: m.actividades.total, aDone: m.actividades.hechas,
      study: m.estudioCompleto, evalOk: m.evalAprobada, desafioOk: m.desafioAprobado, conDesafio: m.tieneDesafio !== false, best: m.mejor, intentos: m.intentos,
      pendientes, completadoEn: m.completadoEn,
      record: { lecciones: m.lecciones.ids, actividades: m.actividades.ids }
    };
  }

  function guardar(userId, datos) {
    const modulos = {};
    datos.modulos.forEach((m) => { const e = adaptar(m); modulos[e.mod] = e; });
    cache[userId] = {
      modulos,
      intentos: datos.intentos.map((i) => ({ ...i, modulo: App.Course.ordenDe(i.modulo) })),
      desafios: datos.desafios.map((d) => ({ ...d, modulo: App.Course.ordenDe(d.modulo) }))
    };
  }

  const vacio = (mod) => ({
    mod, codigo: mod > 1 ? "bloqueado" : "disponible", etiqueta: mod > 1 ? LABELS.bloqueado : LABELS.disponible, locked: mod > 1, pct: 0,
    lessons: 0, lDone: 0, acts: 0, aDone: 0, study: false, evalOk: false, desafioOk: false, best: null, intentos: 0,
    pendientes: [], completadoEn: null, record: { lecciones: [], actividades: [] }
  });

  App.Progress = {
    LABELS,

    // ----- Descargas desde el servidor -----
    async loadMine() { const u = App.Auth.current(); guardar(u.id, await App.Api.get("/progreso/mio")); },
    async loadAll() {
      const r = await App.Api.get("/progreso/estudiantes");
      estudiantes = r.estudiantes.map(({ id, nombre, correo, activo }) => ({ id, nombre, correo, activo }));
      r.estudiantes.forEach((e) => guardar(e.id, e));
    },
    students: () => estudiantes,
    umbral: () => App.Course.umbral(),

    // ----- Consultas (en memoria) -----
    status: (userId, mod) => (cache[userId] && cache[userId].modulos[mod]) || vacio(mod),
    isComplete: (userId, mod) => { const s = App.Progress.status(userId, mod); return s.evalOk && s.desafioOk; },
    isLocked: (userId, mod) => App.Progress.status(userId, mod).locked,
    lessonDone: (userId, mod, id) => App.Progress.status(userId, mod).record.lecciones.includes(id),
    activityDone: (userId, mod, id) => App.Progress.status(userId, mod).record.actividades.includes(id),
    attemptsOf: (userId, mod) => ((cache[userId] || { intentos: [] }).intentos).filter((x) => !mod || x.modulo === mod),
    challengesOf: (userId, mod) => ((cache[userId] || { desafios: [] }).desafios).filter((x) => !mod || x.modulo === mod),
    overall(userId) {
      const sts = App.Course.modules().map((m) => App.Progress.status(userId, m.id));
      return sts.length ? Math.round(sts.reduce((n, s) => n + s.pct, 0) / sts.length) : 0;
    },
    nextModule(userId) {
      return App.Course.modules().find((m) => { const s = App.Progress.status(userId, m.id); return !s.locked && s.codigo !== "completado"; }) || null;
    },

    // Solo para mostrar/ocultar botones: el servidor vuelve a comprobar estas reglas.
    canExam(userId, mod) {
      const s = App.Progress.status(userId, mod);
      if (s.locked) return { ok: false, motivo: "Completa primero el módulo anterior." };
      if (!s.study) return { ok: false, motivo: "Completa todas las lecciones y actividades para habilitar la evaluación." };
      return { ok: true };
    },
    canChallenge(userId, mod) {
      const s = App.Progress.status(userId, mod);
      if (s.locked) return { ok: false, motivo: "Completa primero el módulo anterior." };
      if (!s.evalOk) return { ok: false, motivo: "Aprueba la evaluación para desbloquear el desafío práctico." };
      return { ok: true };
    },

    // ----- Acciones (el servidor valida y guarda; luego se refresca el progreso) -----
    async completeLesson(userId, mod, lessonId) {
      await App.Api.post("/lecciones/" + lessonId + "/completar");
      await this.loadMine();
    },

    // Devuelve { ok, completado, siguiente } o { ok:false, error }. `siguiente` es el número del módulo que se abrió.
    async recordChallenge(token, acciones) {
      try {
        const r = await App.Challenges.send(token, acciones);
        await this.loadMine();
        return { ok: true, completado: r.completado, siguiente: r.siguiente ? App.Course.ordenDe(r.siguiente) : null };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    async setUmbral(v) {
      try {
        const r = await App.Api.put("/ajustes/umbral", { valor: Number(v) });
        App.Course.setUmbralLocal(r.umbral);
        return { ok: true };
      } catch (e) { return { ok: false, error: e.message }; }
    }
  };
})(window.App);
