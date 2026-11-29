# Backend — API REST + base de datos

Servidor **Node.js + Express** con base de datos **MySQL / MariaDB**. Sirve la API en `/api` y también publica el frontend (así todo funciona desde `http://localhost:3000`, sin problemas de CORS).

## 1. Requisitos

- **Node.js 18 o superior** (`node -v` para comprobarlo).
- **MySQL 8 o MariaDB 10.4+** encendido. La forma más simple en Windows: instalar **XAMPP** y pulsar *Start* en MySQL. También sirve MySQL Server + Workbench.

## 2. Puesta en marcha

```bash
cd backend
npm install
cp .env.example .env        # Windows (cmd): copy .env.example .env
```

Abre `.env` y revisa:

| Variable | Qué es | Valor típico |
|---|---|---|
| `DB_USUARIO` / `DB_CLAVE` | Usuario y contraseña de MySQL | XAMPP: `root` y vacío |
| `DB_NOMBRE` | Nombre de la base | `simulador_motos` |
| `ADMIN_NOMBRE` / `ADMIN_CORREO` / `ADMIN_CLAVE` | Primera cuenta de administrador (se crea en una base vacía) | tus datos; clave de 8+ caracteres |
| `JWT_SECRETO` | Frase secreta que firma las sesiones | cámbiala por una larga |
| `CORS_ORIGENES` | Páginas autorizadas a llamar la API | ya trae Live Server (5500) y `file://` |

```bash
npm run db:setup     # crea la base y las tablas, carga el curso y crea tu administrador (ADMIN_* del .env)
npm start            # servidor en http://localhost:3000
```

`npm run dev` hace lo mismo pero se reinicia solo al guardar cambios.

### Comandos

| Comando | Qué hace |
|---|---|
| `npm run db:setup` | Crea la base y las tablas si faltan y carga los datos **solo si está vacía**. Seguro de repetir. |
| `npm run db:reset` | **Borra la base completa** (usuarios y progreso) y la vuelve a crear limpia con tu administrador. |
| `npm start` / `npm run dev` | Enciende el servidor. |
| `npm test` | 18 pruebas automáticas (usan bases aparte: `simulador_motos_test…`; nunca tocan la tuya). |

### ¿Prefieres crear las tablas con MySQL Workbench / phpMyAdmin?
Abre `database/schema.sql` y ejecútalo completo: crea la base `simulador_motos` y todas las tablas. Después ejecuta `npm run db:setup` para cargar el contenido (si las tablas ya existen, solo agrega los datos).

## 3. Cómo se conecta el frontend con el backend

En lugar de `localStorage`, cada pantalla pide los datos al servidor con `fetch`. Todo pasa por un único archivo, `js/core/api.js`, que agrega el token de sesión y traduce los errores a mensajes claros. Ejemplo equivalente al de tu guía, así se pide la lista de cursos en este proyecto:

```js
// js/services/course.js
async load() {
  data = await App.Api.get("/curso");     // GET http://localhost:3000/api/curso  (con el token)
  ...
}
```

La dirección del servidor se define en un solo lugar: `API_URL` en `js/core/config.js`. Si abres la plataforma desde `http://localhost:3000` usa la misma dirección; si la abres desde Live Server o con doble clic, apunta a `http://localhost:3000/api`. Para publicarla, define `window.APP_API_URL` antes de cargar `config.js`.

**Cómo agregar una función nueva** (ejemplo: listar los desafíos):
1. `src/services/desafios.js` → escribe la función con su consulta SQL.
2. `src/routes/index.js` → agrega `r.get("/desafios", estudiante, async (req, res) => res.json(await desafios.listar()))`.
3. `js/services/…` → agrega `listar: () => App.Api.get("/desafios")` y úsala desde la vista con `await`.

## 4. Estructura del backend

```
backend/
├─ .env.example            Plantilla de configuración (copia a .env, que NO se sube a Git)
├─ database/
│  ├─ schema.sql           Tablas (tu diseño + ampliaciones marcadas)
│  ├─ datos/curso.json     Módulos, lecciones, actividades y preguntas iniciales
│  ├─ DISENO.md            Explicación del modelo y diagrama
│  ├─ MER simulador de motos.pdf / esquema-original.sql   Tu diseño original
├─ scripts/db-setup.js     Crea y llena la base (setup / reset)
├─ src/
│  ├─ server.js            Arranque
│  ├─ app.js               Express: seguridad, CORS, API y frontend estático
│  ├─ config/              env.js (lee .env), permisos.js (qué puede hacer cada rol)
│  ├─ db/pool.js           Conexión a MySQL, consultas y transacciones
│  ├─ middleware/          auth.js (token, roles, permisos), errores.js
│  ├─ routes/index.js      Mapa de la API: quién puede llamar a qué
│  ├─ services/            Reglas de negocio y consultas SQL (progreso, evaluaciones, desafíos, …)
│  └─ utils/http.js        Errores controlados y validaciones
└─ tests/                  Pruebas automáticas
```

Regla del proyecto: las **rutas** solo comprueban permisos; las **reglas** (desbloqueos, calificación, verificación de desafíos) viven en `services/`, en un solo lugar.

## 5. La API

Todas las respuestas son JSON. Los errores tienen la forma `{ "error": "mensaje" }`. Salvo `login` y `salud`, se envía la cabecera `Authorization: Bearer <token>`.

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /api/salud` | cualquiera | Comprueba el servidor y la base de datos |
| `POST /api/auth/login` | cualquiera | `{correo, clave, rol: "estudiante"\|"docente"\|"admin"}` → `{token, usuario}` |
| `GET /api/auth/me` | con sesión | Usuario actual |
| `GET /api/curso` | con sesión | Módulos, lecciones y actividades (sin respuestas correctas) |
| `GET /api/progreso/mio` | estudiante | Estado de cada módulo, intentos y desafíos |
| `POST /api/lecciones/:id/completar` | estudiante | Marca una lección (si el módulo está abierto) |
| `POST /api/actividades/:id/comprobar` | estudiante | `{respuestas}` → `{marcas, completada}` |
| `POST /api/evaluaciones/:módulo/iniciar` | estudiante | Sortea 10 preguntas y abre el intento |
| `POST /api/evaluaciones/intentos/:id/finalizar` | estudiante | `{respuestas}` → calificación, retroalimentación |
| `POST /api/desafios/:código/iniciar` | estudiante | Abre una sesión de desafío → `{sesion}` |
| `POST /api/desafios/sesiones/:token/resultado` | estudiante | `{acciones}` → el servidor verifica y registra |
| `POST /api/simulador/sesiones` · `PATCH …/:id/fin` · `GET …/mias` | estudiante | Historial de práctica |
| `GET /api/progreso/estudiantes` | docente, admin | Progreso de todos los estudiantes |
| `GET /api/reportes/uso` | docente, admin | Uso del simulador por estudiante |
| `POST /api/auth/registro` | cualquiera | `{nombre, correo, clave, pregunta, respuesta}` → crea un **estudiante** y devuelve `{token, usuario}` |
| `POST /api/auth/recuperar/pregunta` · `POST /api/auth/recuperar` | cualquiera | Paso 1: `{correo}` → `{pregunta}`. Paso 2: `{correo, respuesta, claveNueva}` |
| `GET /api/cuenta` · `PUT /api/cuenta` | con sesión | Mi cuenta: pregunta de seguridad; cambiar contraseña y/o pregunta (`claveActual` obligatoria) |
| `GET /api/usuarios` · `POST /api/usuarios` · `PATCH /api/usuarios/:id` | docente, admin | Listar, crear, **editar** (`nombre`, `correo`, `clave`, `rol`) y activar/desactivar. El docente solo estudiantes; el rol solo lo cambia el admin |
| `GET /api/preguntas?modulo=` | docente, admin | Banco de preguntas, en el orden de la evaluación (cada pregunta puede traer `video`, opcional) |
| `GET /api/contenido/:modulo` | docente, admin | Contenido completo de un módulo para editarlo (incluye respuestas de actividades) |
| `POST /api/modulos` · `PUT /api/modulos/:id` · `PUT /api/modulos/:id/publicar` · `DELETE /api/modulos/:id` | docente, admin | Crear (en borrador), editar, publicar/ocultar y eliminar (solo borradores sin uso) |
| `POST /api/modulos/:id/lecciones` · `PUT`/`DELETE /api/lecciones/:id` · `PUT /api/modulos/:id/lecciones-orden` | docente, admin | Lecciones: `{titulo, contenido, claves[], videos[{titulo,url}]}` |
| `POST /api/modulos/:id/actividades` · `PUT`/`DELETE /api/actividades/:id` · `PUT /api/modulos/:id/actividades-orden` | docente, admin | Actividades: `{tipo, titulo, instrucciones, video, items[{termino, respuesta}]}` |
| `PUT /api/preguntas-orden` | docente, admin | `{modulo, ids}` → nuevo orden del banco (todas las preguntas activas del módulo) |
| `GET /api/videos` · `POST /api/videos?nombre=` | docente, admin | Videos subidos / subir un video (el cuerpo es el archivo, `Content-Type: video/...`) |
| `POST` · `PUT /:id` · `DELETE /:id` en `/api/preguntas` | docente, admin | Crear, editar y dar de baja preguntas |
| `PUT /api/ajustes/umbral` | admin | Porcentaje mínimo para aprobar |

## 6. Problemas frecuentes

| Mensaje | Qué hacer |
|---|---|
| `ECONNREFUSED … 3306` | MySQL está apagado. Enciéndelo (XAMPP → Start). |
| `ER_ACCESS_DENIED_ERROR` | `DB_USUARIO` o `DB_CLAVE` incorrectos en `.env`. |
| `EADDRINUSE … 3000` | Ya hay un servidor en ese puerto. Ciérralo o cambia `PUERTO` en `.env`. |
| «No se pudo conectar con el servidor» en la página | El backend no está encendido (`npm start`) o `API_URL` apunta a otra dirección. |
| La página carga pero el login falla con CORS | Abre `http://localhost:3000`, o agrega tu dirección a `CORS_ORIGENES` en `.env` y reinicia. |
| Quiero empezar de cero | `npm run db:reset` |
| Cambié una pregunta/lección en `curso.json` y no se ve | `db:setup` no sobrescribe datos: usa `npm run db:reset` (borra el progreso) o edítala desde el panel. |
