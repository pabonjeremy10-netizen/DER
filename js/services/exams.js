/* =====================================================================
   exams.js — Evaluaciones y banco de preguntas. El servidor arma la
   evaluación, la califica y guarda el intento: al navegador NO llegan las
   respuestas correctas hasta que se entrega la evaluación.
   ===================================================================== */
(function (App) {
  "use strict";

  App.Exams = {
    // La evaluación usa todas las preguntas activas del banco, en su orden: basta con que haya al menos una.
    hasEnough(mod) { const m = App.Course.module(mod); return !!m && m.numPreguntas > 0; },
    count(mod) { const m = App.Course.module(mod); return m ? m.numPreguntas : 0; },

    // Empieza (o retoma) una evaluación: { intento, total, umbral, preguntas:[{ id, tipo, texto, opciones:[{ id, texto }] }] }
    start: (mod) => App.Api.post("/evaluaciones/" + App.Course.dbId(mod) + "/iniciar"),

    // Entrega las respuestas { [idPregunta]: idOpcion }. Devuelve { intento, detalle, cierre }
    submit: (intento, respuestas) => App.Api.post("/evaluaciones/intentos/" + intento + "/finalizar", { respuestas }),

    // ----- Banco de preguntas (docente: consulta; administrador: edita) -----
    // Pregunta: { id, tipo, enunciado, explicacion, opciones:[{ id, texto, correcta }] }
    bankOf: (mod) => App.Api.get("/preguntas?modulo=" + App.Course.dbId(mod)),
    // Nuevo orden del banco (lista de ids). Devuelve el banco ya ordenado.
    reorder: (mod, ids) => App.Api.put("/preguntas-orden", { modulo: App.Course.dbId(mod), ids }),
    // Videos ya subidos al servidor: { maxBytes, videos:[{ url, nombre, bytes }] }
    uploadedVideos: () => App.Api.get("/videos"),
    // Sube un video del computador. onProgress(0..1). Devuelve { url, nombre, bytes }.
    uploadVideo(file, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", App.Config.API_URL + "/videos?nombre=" + encodeURIComponent(file.name));
        const token = App.Api.token();
        if (token) xhr.setRequestHeader("Authorization", "Bearer " + token);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
        xhr.onload = () => {
          let d = null; try { d = JSON.parse(xhr.responseText); } catch (e) { /* sin cuerpo */ }
          if (xhr.status >= 200 && xhr.status < 300 && d) resolve(d);
          else reject(new Error((d && d.error) || (xhr.status === 413 ? "El video es demasiado pesado." : "No se pudo subir el video (" + xhr.status + ").")));
        };
        xhr.onerror = () => reject(new Error("Se perdió la conexión con el servidor durante la subida."));
        xhr.send(file);
      });
    },

    async saveQuestion(q, mod) {
      const err = this.validate(q);
      if (err) return { ok: false, error: err };
      const cuerpo = { modulo: App.Course.dbId(mod), tipo: q.tipo, enunciado: q.enunciado, explicacion: q.explicacion, opciones: q.opciones.map(({ texto, correcta }) => ({ texto, correcta })), video: q.video || null, imagen: q.imagen || null };
      try {
        const guardada = q.id ? await App.Api.put("/preguntas/" + q.id, cuerpo) : await App.Api.post("/preguntas", cuerpo);
        await App.Course.load();     // actualiza el contador de preguntas de cada módulo
        return { ok: true, question: guardada };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    async deleteQuestion(id) { await App.Api.del("/preguntas/" + id); await App.Course.load(); },

    // Revisión rápida antes de enviar (el servidor vuelve a validar todo)
    validate(q) {
      if (!q.enunciado || !q.enunciado.trim()) return "Escribe el enunciado de la pregunta.";
      if (!q.opciones || q.opciones.length < 2) return "Agrega al menos dos opciones.";
      if (q.opciones.some((o) => !o.texto || !o.texto.trim())) return "Todas las opciones deben tener texto.";
      if (q.opciones.filter((o) => o.correcta).length !== 1) return "Marca cuál es la opción correcta.";
      if (!q.explicacion || !q.explicacion.trim()) return "Escribe la retroalimentación que verá el estudiante.";
      return null;
    }
  };
})(window.App);
