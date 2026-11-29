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
