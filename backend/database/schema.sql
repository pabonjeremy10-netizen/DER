-- =====================================================================
--  Base de datos: simulador_motos
--  Plataforma educativa de mecánica de motocicletas
--
--  Compatible con MySQL 8 y MariaDB 10.4+ (XAMPP / WAMP / MySQL Workbench).
--  Está construido SOBRE TU DISEÑO ORIGINAL (esquema-original.sql y el MER):
--  mismas tablas, mismos nombres de tablas y columnas.
--  Lo que se agregó va marcado con  -- [AMPLIACIÓN]  para que lo identifiques.
--
--  Reglas de diseño:
--    * Nombres en español; claves primarias id_<tabla>; FKs con el mismo nombre.
--    * Todo es InnoDB + utf8mb4 (acentos y ñ sin problema).
--    * Las contraseñas se guardan con hash bcrypt en usuarios.clave (nunca en texto).
--    * "Evaluación aprobada" y "desafío superado" NO se guardan como banderas:
--      se calculan desde intentos_evaluacion (aprobado=1) e intentos_desafio
--      (completado=1). Así hay una sola fuente de verdad y no se pueden desincronizar.
--    * El historial se conserva: lo importante se desactiva (activo/activa=0), no se borra.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `simulador_motos`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `simulador_motos`;

-- ---------------------------------------------------------------------
-- 1. USUARIOS Y ROLES
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roles` (
  `id_rol`  INT          NOT NULL AUTO_INCREMENT,
  `nombre`  VARCHAR(30)  NOT NULL,                 -- estudiante | docente | admin
  PRIMARY KEY (`id_rol`),
  UNIQUE KEY `uq_roles_nombre` (`nombre`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `usuarios` (
  `id_usuario`    INT           NOT NULL AUTO_INCREMENT,
  `nombre`        VARCHAR(100)  NOT NULL,
  `correo`        VARCHAR(100)  NOT NULL,
  `clave`         VARCHAR(255)  NOT NULL,          -- hash bcrypt
  `activo`        BOOLEAN       NOT NULL DEFAULT TRUE,
  `id_rol`        INT           NOT NULL,
  `creado_en`     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,   -- [AMPLIACIÓN]
  `ultimo_acceso` DATETIME      NULL,                                 -- [AMPLIACIÓN]
  `pregunta_seguridad` VARCHAR(40)  NULL,          -- [AMPLIACIÓN] clave de la pregunta para recuperar la contraseña
  `respuesta_hash`     VARCHAR(255) NULL,          -- [AMPLIACIÓN] hash bcrypt de la respuesta (nunca en texto)
  `estado_cuenta`      VARCHAR(20)  NULL,          -- [AMPLIACIÓN] 'pendiente' = docente que pidió cuenta y espera aprobación del administrador
  `solicitud_nota`     VARCHAR(300) NULL,          -- [AMPLIACIÓN] institución o motivo que escribió el docente al pedir la cuenta
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uq_usuarios_correo` (`correo`),
  CONSTRAINT `fk_usuarios_rol` FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. CONTENIDO DEL CURSO
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `modulos` (
  `id_modulo`   INT           NOT NULL AUTO_INCREMENT,
  `nombre`      VARCHAR(100)  NOT NULL,
  `descripcion` TEXT          NULL,                -- objetivo del módulo
  `nivel`       VARCHAR(30)   NULL,                -- basico | intermedio | avanzado
  `orden`       INT           NOT NULL DEFAULT 0,  -- el orden define el desbloqueo
  `activo`      BOOLEAN       NOT NULL DEFAULT TRUE,  -- publicado (FALSE = borrador: los estudiantes no lo ven)
  PRIMARY KEY (`id_modulo`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `lecciones` (
  `id_leccion`  INT           NOT NULL AUTO_INCREMENT,
  `id_modulo`   INT           NOT NULL,
  `titulo`      VARCHAR(150)  NOT NULL,
  `contenido`   TEXT          NULL,                -- párrafos separados por una línea en blanco
  `ideas_clave` TEXT          NULL,                -- [AMPLIACIÓN] arreglo JSON de ideas clave
  `videos`      TEXT          NULL,                -- [AMPLIACIÓN] arreglo JSON [{titulo, url}] de videos de la lección
  `imagenes`    TEXT          NULL,                -- [AMPLIACIÓN] arreglo JSON [{titulo, url}] de imágenes de la lección
  `orden`       INT           NOT NULL DEFAULT 0,
  PRIMARY KEY (`id_leccion`),
  KEY `ix_lecciones_modulo` (`id_modulo`, `orden`),
  CONSTRAINT `fk_lecciones_modulo` FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `actividades` (
  `id_actividad` INT           NOT NULL AUTO_INCREMENT,
  `id_modulo`    INT           NOT NULL,
  `titulo`       VARCHAR(150)  NOT NULL,
  `descripcion`  TEXT          NULL,               -- instrucciones para el estudiante
  `tipo`         VARCHAR(50)   NULL,               -- relacionar | ordenar
  `orden`        INT           NOT NULL DEFAULT 0, -- [AMPLIACIÓN]
  `video_url`    VARCHAR(500)  NULL,               -- [AMPLIACIÓN] video opcional sobre el que trata la actividad
  `imagen_url`   VARCHAR(500)  NULL,               -- [AMPLIACIÓN] imagen opcional de la actividad
  PRIMARY KEY (`id_actividad`),
  KEY `ix_actividades_modulo` (`id_modulo`, `orden`),
  CONSTRAINT `fk_actividades_modulo` FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- [AMPLIACIÓN] Ítems de cada actividad.
--   relacionar: termino = lo que se muestra, respuesta = a qué se relaciona.
--   ordenar:    termino = el paso,           respuesta = su posición correcta ('1','2',...).
CREATE TABLE IF NOT EXISTS `actividad_items` (
  `id_item`      INT           NOT NULL AUTO_INCREMENT,
  `id_actividad` INT           NOT NULL,
  `orden`        INT           NOT NULL DEFAULT 0,
  `termino`      TEXT          NOT NULL,
  `respuesta`    VARCHAR(255)  NOT NULL,
  PRIMARY KEY (`id_item`),
  KEY `ix_items_actividad` (`id_actividad`),
  CONSTRAINT `fk_items_actividad` FOREIGN KEY (`id_actividad`) REFERENCES `actividades` (`id_actividad`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. EVALUACIONES (una por módulo) Y BANCO DE PREGUNTAS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `evaluaciones` (
  `id_evaluacion`         INT           NOT NULL AUTO_INCREMENT,
  `id_modulo`             INT           NOT NULL,
  `titulo`                VARCHAR(150)  NOT NULL,
  `descripcion`           TEXT          NULL,
  `cantidad_preguntas`    INT           NOT NULL DEFAULT 10,
  `porcentaje_aprobacion` DECIMAL(5,2)  NOT NULL DEFAULT 70.00,   -- regla inicial 70 %, configurable
  `activo`                BOOLEAN       NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id_evaluacion`),
  UNIQUE KEY `uq_evaluaciones_modulo` (`id_modulo`),
  CONSTRAINT `fk_evaluaciones_modulo` FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `preguntas` (
  `id_pregunta`   INT          NOT NULL AUTO_INCREMENT,
  `id_evaluacion` INT          NOT NULL,
  `enunciado`     TEXT         NOT NULL,
  `explicacion`   TEXT         NULL,                -- retroalimentación que ve el estudiante
  `orden`         INT          NOT NULL DEFAULT 1,
  `tipo`          VARCHAR(20)  NOT NULL DEFAULT 'opcion',  -- [AMPLIACIÓN] opcion | vf | situacion
  `activa`        BOOLEAN      NOT NULL DEFAULT TRUE,      -- [AMPLIACIÓN] baja lógica: conserva el historial
  `video_url`     VARCHAR(500) NULL,                       -- [AMPLIACIÓN] video opcional que acompaña la pregunta
  `imagen_url`    VARCHAR(500) NULL,                       -- [AMPLIACIÓN] imagen opcional que acompaña la pregunta
  PRIMARY KEY (`id_pregunta`),
  KEY `ix_preguntas_evaluacion` (`id_evaluacion`, `activa`),
  CONSTRAINT `fk_preguntas_evaluacion` FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones` (`id_evaluacion`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `opciones_respuesta` (
  `id_opcion`    INT      NOT NULL AUTO_INCREMENT,
  `id_pregunta`  INT      NOT NULL,
  `texto_opcion` TEXT     NOT NULL,
  `es_correcta`  BOOLEAN  NOT NULL DEFAULT FALSE,   -- exactamente una por pregunta (lo valida el servicio)
  PRIMARY KEY (`id_opcion`),
  KEY `ix_opciones_pregunta` (`id_pregunta`),
  CONSTRAINT `fk_opciones_pregunta` FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas` (`id_pregunta`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. INTENTOS DE EVALUACIÓN Y RESPUESTAS DEL ESTUDIANTE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `intentos_evaluacion` (
  `id_intento`          INT           NOT NULL AUTO_INCREMENT,
  `id_usuario`          INT           NOT NULL,
  `id_evaluacion`       INT           NOT NULL,
  `fecha_inicio`        DATETIME      NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin`           DATETIME      NULL,                -- NULL = intento en curso
  `puntaje`             DECIMAL(5,2)  NULL,                -- preguntas correctas
  `porcentaje`          DECIMAL(5,2)  NULL,
  `aprobado`            BOOLEAN       NOT NULL DEFAULT FALSE,
  `duracion_segundos`   INT           NULL,
  `total_preguntas`     INT           NULL,                -- [AMPLIACIÓN]
  `porcentaje_requerido` DECIMAL(5,2) NULL,                -- [AMPLIACIÓN] umbral vigente al calificar
  PRIMARY KEY (`id_intento`),
  KEY `ix_intentos_usuario` (`id_usuario`, `id_evaluacion`),
  CONSTRAINT `fk_intentos_eval_usuario` FOREIGN KEY (`id_usuario`)    REFERENCES `usuarios` (`id_usuario`)       ON DELETE CASCADE,
  CONSTRAINT `fk_intentos_eval_eval`    FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones` (`id_evaluacion`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Al iniciar el intento se crea una fila por cada pregunta sorteada (id_opcion NULL).
CREATE TABLE IF NOT EXISTS `respuestas_estudiante` (
  `id_respuesta` INT      NOT NULL AUTO_INCREMENT,
  `id_intento`   INT      NOT NULL,
  `id_pregunta`  INT      NOT NULL,
  `id_opcion`    INT      NULL,                              -- [AMPLIACIÓN] NULL = sin responder
  `orden`        INT      NOT NULL DEFAULT 0,                -- [AMPLIACIÓN] posición en el intento
  `es_correcta`  BOOLEAN  NULL,                              -- [AMPLIACIÓN] se llena al calificar
  PRIMARY KEY (`id_respuesta`),
  UNIQUE KEY `uq_respuestas_intento_pregunta` (`id_intento`, `id_pregunta`),
  CONSTRAINT `fk_resp_intento`  FOREIGN KEY (`id_intento`)  REFERENCES `intentos_evaluacion` (`id_intento`)  ON DELETE CASCADE,
  CONSTRAINT `fk_resp_pregunta` FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas` (`id_pregunta`)           ON DELETE CASCADE,
  CONSTRAINT `fk_resp_opcion`   FOREIGN KEY (`id_opcion`)   REFERENCES `opciones_respuesta` (`id_opcion`)    ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. DESAFÍOS PRÁCTICOS DEL SIMULADOR 3D
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `desafios` (
  `id_desafio`   INT           NOT NULL AUTO_INCREMENT,
  `id_modulo`    INT           NOT NULL,
  `titulo`       VARCHAR(150)  NOT NULL,
  `descripcion`  TEXT          NULL,                -- la situación que presenta la moto
  `instrucciones` TEXT         NULL,                -- el objetivo del estudiante
  `activo`       BOOLEAN       NOT NULL DEFAULT TRUE,
  `codigo`       VARCHAR(40)   NOT NULL,            -- [AMPLIACIÓN] 'desafio-1': enlaza con simulador/desafios/*.js
  `nivel`        VARCHAR(30)   NULL,                -- [AMPLIACIÓN]
  `piezas_iniciales` TEXT      NULL,                -- [AMPLIACIÓN] arreglo JSON: piezas fuera al empezar
  `duracion_minima_segundos` INT NOT NULL DEFAULT 0,-- [AMPLIACIÓN] tiempo mínimo creíble para resolverlo
  PRIMARY KEY (`id_desafio`),
  UNIQUE KEY `uq_desafios_modulo` (`id_modulo`),
  UNIQUE KEY `uq_desafios_codigo` (`codigo`),
  CONSTRAINT `fk_desafios_modulo` FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Reglas de cada desafío, usadas por el servidor para verificar el resultado.
--   accion_esperada: intento-arranque | seleccionar | instalar | retirar | estado
--   pieza_objetivo:  nombre de la pieza del modelo 3D (varias separadas por coma)
CREATE TABLE IF NOT EXISTS `pasos_desafio` (
  `id_paso`           INT           NOT NULL AUTO_INCREMENT,
  `id_desafio`        INT           NOT NULL,
  `titulo`            VARCHAR(150)  NOT NULL,
  `instruccion`       TEXT          NOT NULL,
  `orden`             INT           NOT NULL,
  `pieza_objetivo`    VARCHAR(100)  NULL,
  `accion_esperada`   VARCHAR(100)  NULL,
  `pista`             TEXT          NULL,            -- arreglo JSON de pistas
  `retroalimentacion` TEXT          NULL,            -- mensaje al cumplir el paso
  `codigo`            VARCHAR(20)   NOT NULL,        -- [AMPLIACIÓN] 'p1','p2'... (el simulador registra "paso:p1")
  `condicion`         VARCHAR(40)   NULL,            -- [AMPLIACIÓN] estado a comprobar (arranca, avanza, estable...)
  `segundos_minimos`  INT           NOT NULL DEFAULT 0, -- [AMPLIACIÓN] tiempo mínimo del paso (p. ej. 15 s estable)
  PRIMARY KEY (`id_paso`),
  UNIQUE KEY `uq_pasos_desafio_orden` (`id_desafio`, `orden`),
  CONSTRAINT `fk_pasos_desafio` FOREIGN KEY (`id_desafio`) REFERENCES `desafios` (`id_desafio`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Un intento se abre al entrar al desafío (el servidor mide el tiempo) y se cierra
-- cuando el servidor verifica el resultado.
CREATE TABLE IF NOT EXISTS `intentos_desafio` (
  `id_intento_desafio` INT          NOT NULL AUTO_INCREMENT,
  `id_usuario`         INT          NOT NULL,
  `id_desafio`         INT          NOT NULL,
  `fecha_inicio`       DATETIME     NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin`          DATETIME     NULL,
  `completado`         BOOLEAN      NOT NULL DEFAULT FALSE,
  `duracion_segundos`  INT          NULL,
  `errores`            INT          NOT NULL DEFAULT 0,
  `pistas_utilizadas`  INT          NOT NULL DEFAULT 0,
  `token`              CHAR(36)     NULL,           -- [AMPLIACIÓN] identifica la sesión de juego
  PRIMARY KEY (`id_intento_desafio`),
  UNIQUE KEY `uq_intentos_desafio_token` (`token`),
  KEY `ix_intentos_desafio_usuario` (`id_usuario`, `id_desafio`),
  CONSTRAINT `fk_intdes_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE,
  CONSTRAINT `fk_intdes_desafio` FOREIGN KEY (`id_desafio`) REFERENCES `desafios` (`id_desafio`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `acciones_desafio` (
  `id_accion`          INT           NOT NULL AUTO_INCREMENT,
  `id_intento_desafio` INT           NOT NULL,
  `id_paso`            INT           NULL,
  `tipo_accion`        VARCHAR(100)  NOT NULL,      -- seleccion:ok, instalar, retirar, pista, error:orden, paso:p3 ...
  `pieza`              VARCHAR(100)  NULL,
  `detalle`            TEXT          NULL,
  `correcta`           BOOLEAN       NOT NULL DEFAULT FALSE,
  `fecha_accion`       DATETIME      NULL DEFAULT CURRENT_TIMESTAMP,
  `orden`              INT           NOT NULL DEFAULT 0,  -- [AMPLIACIÓN] posición en el registro
  `segundo`            INT           NOT NULL DEFAULT 0,  -- [AMPLIACIÓN] segundos desde el inicio del desafío
  PRIMARY KEY (`id_accion`),
  KEY `ix_acciones_intento` (`id_intento_desafio`, `orden`),
  CONSTRAINT `fk_acciones_intento` FOREIGN KEY (`id_intento_desafio`) REFERENCES `intentos_desafio` (`id_intento_desafio`) ON DELETE CASCADE,
  CONSTRAINT `fk_acciones_paso`    FOREIGN KEY (`id_paso`)            REFERENCES `pasos_desafio` (`id_paso`)               ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. PROGRESO DEL ESTUDIANTE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `progreso_modulo` (
  `id_progreso`      INT          NOT NULL AUTO_INCREMENT,
  `id_usuario`       INT          NOT NULL,
  `id_modulo`        INT          NOT NULL,
  `estado`           VARCHAR(20)  NOT NULL DEFAULT 'En progreso',   -- En progreso | Completado
  `fecha_inicio`     DATETIME     NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_completado` DATETIME     NULL,
  PRIMARY KEY (`id_progreso`),
  UNIQUE KEY `uq_progreso_modulo` (`id_usuario`, `id_modulo`),
  CONSTRAINT `fk_progmod_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE,
  CONSTRAINT `fk_progmod_modulo`  FOREIGN KEY (`id_modulo`)  REFERENCES `modulos` (`id_modulo`)   ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `progreso_leccion` (
  `id_progreso_leccion` INT       NOT NULL AUTO_INCREMENT,
  `id_usuario`          INT       NOT NULL,
  `id_leccion`          INT       NOT NULL,
  `completado`          BOOLEAN   NOT NULL DEFAULT FALSE,
  `fecha_completado`    DATETIME  NULL,
  PRIMARY KEY (`id_progreso_leccion`),
  UNIQUE KEY `uq_progreso_leccion` (`id_usuario`, `id_leccion`),
  CONSTRAINT `fk_proglec_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE,
  CONSTRAINT `fk_proglec_leccion` FOREIGN KEY (`id_leccion`) REFERENCES `lecciones` (`id_leccion`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `progreso_actividad` (
  `id_progreso_actividad` INT       NOT NULL AUTO_INCREMENT,
  `id_usuario`            INT       NOT NULL,
  `id_actividad`          INT       NOT NULL,
  `completado`            BOOLEAN   NOT NULL DEFAULT FALSE,
  `fecha_completado`      DATETIME  NULL,
  PRIMARY KEY (`id_progreso_actividad`),
  UNIQUE KEY `uq_progreso_actividad` (`id_usuario`, `id_actividad`),
  CONSTRAINT `fk_progact_usuario`   FOREIGN KEY (`id_usuario`)   REFERENCES `usuarios` (`id_usuario`)     ON DELETE CASCADE,
  CONSTRAINT `fk_progact_actividad` FOREIGN KEY (`id_actividad`) REFERENCES `actividades` (`id_actividad`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. [AMPLIACIÓN] HISTORIAL DEL SIMULADOR (práctica libre y desafíos)
--    La duración la calcula el servidor (fecha_fin - fecha_inicio).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sesiones_simulador` (
  `id_sesion`         INT          NOT NULL AUTO_INCREMENT,
  `id_usuario`        INT          NOT NULL,
  `modo`              VARCHAR(20)  NOT NULL DEFAULT 'practica',   -- practica | desafio
  `fecha_inicio`      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin`         DATETIME     NULL,
  `duracion_segundos` INT          NULL,
  PRIMARY KEY (`id_sesion`),
  KEY `ix_sesiones_usuario` (`id_usuario`, `fecha_inicio`),
  CONSTRAINT `fk_sesiones_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. [AMPLIACIÓN] TUTOR CON INTELIGENCIA ARTIFICIAL (Gemini)
--    ajustes_generales: encender/apagar el tutor y el límite diario por estudiante.
--    tutor_consultas: las preguntas que hacen los estudiantes (para el límite diario
--    y para que el docente vea las dudas más frecuentes) con su respuesta: el estudiante
--    las repasa en «Historial».
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ajustes_generales` (
  `clave`  VARCHAR(50)  NOT NULL,                  -- p. ej. tutor_activo, tutor_limite_diario
  `valor`  VARCHAR(200) NOT NULL,
  PRIMARY KEY (`clave`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `tutor_consultas` (
  `id_consulta`  INT           NOT NULL AUTO_INCREMENT,
  `id_usuario`   INT           NOT NULL,
  `id_modulo`    INT           NULL,                 -- dónde estaba el estudiante al preguntar
  `id_leccion`   INT           NULL,
  `pregunta`     VARCHAR(600)  NOT NULL,
  `respuesta`    TEXT          NULL,                 -- para el historial del estudiante
  `creado_en`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_consulta`),
  KEY `ix_tutor_usuario_fecha` (`id_usuario`, `creado_en`),
  CONSTRAINT `fk_tutor_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. [AMPLIACIÓN] GUÍAS DE MECÁNICA editables por el docente
--    Texto completo, enlaces a más información, video e imagen de apoyo.
--    Si está vacía, el servidor la llena con las 9 guías básicas la primera vez.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `guias` (
  `id_guia`         INT           NOT NULL AUTO_INCREMENT,
  `titulo`          VARCHAR(120)  NOT NULL,
  `resumen`         VARCHAR(300)  NOT NULL,          -- la frase corta que se ve en la lista
  `contenido`       TEXT          NULL,              -- explicación completa (la escribe el docente)
  `enlaces`         TEXT          NULL,              -- JSON: [{ "titulo": "...", "url": "https://..." }]
  `video_url`       VARCHAR(500)  NULL,
  `imagen_url`      VARCHAR(500)  NULL,
  `orden`           INT           NOT NULL DEFAULT 0,
  `actualizado_por` INT           NULL,
  `actualizado_en`  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_guia`),
  KEY `ix_guias_orden` (`orden`),
  CONSTRAINT `fk_guias_usuario` FOREIGN KEY (`actualizado_por`) REFERENCES `usuarios` (`id_usuario`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. [AMPLIACIÓN] IMÁGENES Y VIDEOS SUBIDOS POR EL DOCENTE
--    Se guardan en la base (no en el disco del servidor) para que no se
--    pierdan cuando Render reinicia. Cada archivo se parte en trozos de
--    256 KB (medios_partes). Su dirección sigue siendo
--    assets/imagenes/<nombre> o assets/videos/<nombre>.
--    El servidor también crea estas tablas solo si no existen.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `medios` (
  `id_medio`   INT          NOT NULL AUTO_INCREMENT,
  `tipo`       VARCHAR(10)  NOT NULL,                -- imagen | video
  `nombre`     VARCHAR(120) NOT NULL,                -- p. ej. bujia-ngk-3fa9c1.jpg
  `mime`       VARCHAR(40)  NOT NULL,                -- image/jpeg, video/mp4…
  `bytes`      BIGINT       NOT NULL DEFAULT 0,
  `partes`     INT          NOT NULL DEFAULT 0,
  `tam_parte`  INT          NOT NULL,
  `completo`   BOOLEAN      NOT NULL DEFAULT FALSE,  -- FALSE mientras se sube
  `id_usuario` INT          NULL,                    -- quién lo subió
  `creado_en`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_medio`),
  UNIQUE KEY `uq_medios_nombre` (`tipo`, `nombre`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `medios_partes` (
  `id_medio` INT        NOT NULL,
  `n`        INT        NOT NULL,                    -- 0, 1, 2… en orden
  `datos`    MEDIUMBLOB NOT NULL,
  PRIMARY KEY (`id_medio`, `n`)
) ENGINE=InnoDB;
