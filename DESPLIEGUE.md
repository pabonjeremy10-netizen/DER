# Publicar DER en internet (GitHub + Render + TiDB Cloud)

Son tres piezas:

| Pieza | Qué hace | Costo |
|---|---|---|
| **GitHub** | Guarda el código | Gratis |
| **Render** | Ejecuta el servidor Node y entrega la página (`https://tu-nombre.onrender.com`) | Gratis |
| **TiDB Cloud** | La base de datos MySQL en la nube (reemplaza a XAMPP) | Gratis |

Tiempo aproximado: 40 minutos la primera vez.

---

## 1. Subir el código a GitHub

1. Crea una cuenta en https://github.com e instala **GitHub Desktop** (https://desktop.github.com).
2. En GitHub Desktop: **File → Add local repository** y elige la carpeta del proyecto (la que tiene `index.html` y la carpeta `backend`). Si dice que no es un repositorio, pulsa **create a repository**.
3. Revisa la lista de archivos de la izquierda: **no debe aparecer `backend/.env` ni `node_modules`** (el archivo `.gitignore` ya los excluye). Si aparece `.env`, detente: tiene tus claves.
4. Escribe un mensaje como «Primera versión» y pulsa **Commit to main**.
5. Pulsa **Publish repository**. Puede ser privado (deja marcado *Keep this code private*).

> El archivo de la página se debe llamar `index.html`. GitHub no acepta archivos de más de 100 MB.

## 2. Crear la base de datos en TiDB Cloud

1. Crea una cuenta en https://tidbcloud.com (no pide tarjeta).
2. Crea una instancia **Starter** compatible con **MySQL**. Elige la región más cercana (por ejemplo, una de Estados Unidos).
3. Cuando esté lista, pulsa **Connect**. Anota:
   - **Host** (algo como `gateway01.us-east-1.prod.aws.tidbcloud.com`)
   - **Port**: `4000`
   - **User** (algo como `2xYz.root`)
   - **Password**: pulsa *Generate password* y cópiala en un lugar seguro (solo se muestra una vez).

## 3. Cargar la base de datos desde tu PC (una sola vez)

1. En `backend`, haz una copia de tu `.env` y llámala `.env.local` (para volver a XAMPP después).
2. Abre `.env` y cambia solo esto:
   ```
   DB_HOST=el host de TiDB
   DB_PUERTO=4000
   DB_USUARIO=el usuario de TiDB
   DB_CLAVE=la contraseña de TiDB
   DB_NOMBRE=simulador_motos
   DB_SSL=true
   ```
   Deja `ADMIN_NOMBRE`, `ADMIN_CORREO` y `ADMIN_CLAVE` con los datos del administrador que usarás en internet.
3. En la terminal, dentro de `backend`:
   ```
   npm run db:setup
   ```
   Debe terminar con «Curso y desafíos cargados. Administrador creado…» y «Listo.». La base en la nube ya tiene las tablas, el curso, los desafíos y el administrador.
4. Para volver a trabajar con XAMPP: borra `.env` y cambia el nombre de `.env.local` a `.env`.

## 4. Publicar el servidor en Render

1. Crea una cuenta en https://render.com **con tu cuenta de GitHub**.
2. **New → Web Service** y elige el repositorio de DER.
3. Llena así:
   - **Name:** por ejemplo `der-motos` (será `https://der-motos.onrender.com`)
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
4. En **Environment Variables** agrega (botón *Add Environment Variable*):

   | Variable | Valor |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DB_HOST` | host de TiDB |
   | `DB_PUERTO` | `4000` |
   | `DB_USUARIO` | usuario de TiDB |
   | `DB_CLAVE` | contraseña de TiDB |
   | `DB_NOMBRE` | `simulador_motos` |
   | `DB_SSL` | `true` |
   | `JWT_SECRETO` | una frase larga y aleatoria (mínimo 32 caracteres; no la de ejemplo) |
   | `JWT_EXPIRA` | `8h` |
   | `GEMINI_API_KEY` | tu clave de Gemini |
   | `CORS_ORIGENES` | `https://der-motos.onrender.com` (tu dirección) |

   No hace falta `PUERTO`: Render asigna el puerto solo.
5. Pulsa **Deploy Web Service** y espera a que diga **Live** (unos minutos).
6. Prueba:
   - `https://der-motos.onrender.com/api/salud` debe responder.
   - `https://der-motos.onrender.com` abre DER. Entra como administrador.

## 5. Actualizar después de hacer cambios

1. Cambia los archivos en tu PC (o copia los de una versión nueva) y pruébalos con XAMPP.
2. En GitHub Desktop: escribe qué cambiaste, **Commit to main** y **Push origin**.
3. Render ve el cambio en GitHub y **vuelve a publicar solo** en unos minutos. Los datos de la base **no se pierden**: viven en TiDB, aparte del código.
4. Si una versión nueva dice en `ACTUALIZAR.md` que hay cambios en la base de datos, repite el paso 3 (con el `.env` apuntando a TiDB) y ejecuta `npm run db:setup`: agrega lo que falte sin borrar nada.

## Lo que hay que saber del plan gratis

- **Render se duerme** si pasan 15 minutos sin visitas; la primera visita después tarda cerca de un minuto. Antes de una clase o sustentación, abre la página unos minutos antes.
- **Las imágenes y videos que sube el docente se guardan en la base de datos** (desde la versión 28), así no se pierden cuando Render reinicia el servidor. Hay un tope de 2 GB en total y 100 MB por video para no llenar la base gratuita de TiDB (5 GB). Para videos largos usa enlaces de YouTube (pueden ser «No listados») o de Google Drive.
- **Nunca subas el `.env` a GitHub.** Las claves van solo en las variables de Render.
- `npm run db:reset` borra toda la base: no lo uses contra TiDB salvo que quieras empezar de cero.


## Entrar con Google (opcional, v25)

1. Entra a https://console.cloud.google.com con tu cuenta de Google y crea un proyecto (por ejemplo «DER»).
2. Menú **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo **Externo**, nombre «DER», tu correo de soporte. Guarda. En **Público**, pulsa **Publicar app** (si la dejas en «Prueba», solo entran los correos que agregues como usuarios de prueba).
3. **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth** → tipo **Aplicación web**.
   - En **Orígenes autorizados de JavaScript** agrega: `https://der-motos.onrender.com` y, para probar en tu PC, `http://localhost:3000`.
   - No hace falta «URI de redireccionamiento».
4. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`).
5. En Render → tu servicio → **Environment** agrega `GOOGLE_CLIENT_ID` con ese valor y guarda (se vuelve a publicar solo). En tu PC, ponlo en `backend\.env`.

Listo: aparece «Registrarse con Google» en **Crear cuenta** y «Continuar con Google» en **Iniciar sesión**.
- **Primero hay que registrarse.** Con Google, la persona llena solo contraseña y pregunta de seguridad; el nombre y el correo los pone Google.
- Después entra como quiera: con Google o con su correo y contraseña. Quien se registró a mano también puede entrar con Google si es el mismo correo.
- Docente: además escribe su institución y materia; queda como **solicitud** hasta que el administrador la apruebe.
- Si alguien sin cuenta pulsa «Continuar con Google», le sale que primero debe crearla.

**¿Y Facebook?** Facebook exige una app en developers.facebook.com, política de privacidad publicada y una revisión de Meta para pedir el correo a personas que no son del equipo. Se puede agregar después de forma parecida.
