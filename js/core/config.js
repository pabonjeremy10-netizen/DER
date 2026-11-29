/* =====================================================================
   config.js — Configuración global. Aquí nace el espacio de nombres App,
   al que se enganchan todas las demás capas.
   ===================================================================== */
window.App = window.App || {};
App.Views = {};

App.Config = Object.freeze({
  // Ruta del simulador 3D (relativa a index.html). Cámbiala si mueves la carpeta.
  SIMULATOR_URL: "simulador/simulador.html",

  // Dirección de la API (backend). Si abres la plataforma desde el propio backend
  // (http://localhost:3000) usa la misma dirección; si la abres desde otro lugar
  // (Live Server, doble clic) apunta a localhost:3000. Para publicar el sitio, define
  //   <script>window.APP_API_URL = "https://tu-dominio.com/api";</script>
  // antes de cargar este archivo.
  // Publicado en internet (Render) o abierto desde el backend: la API está en el mismo sitio ("/api").
  API_URL: window.APP_API_URL || (/^https?:$/.test(location.protocol) && location.port !== "5500" ? "/api" : "http://localhost:3000/api"),

  KEYS: Object.freeze({ token: "motos3d.token" }),   // lo único que se guarda en el navegador (solo en esta pestaña)
  EXAM_SIZE: 10                                       // preguntas por evaluación (solo para mostrar en pantalla)
});
