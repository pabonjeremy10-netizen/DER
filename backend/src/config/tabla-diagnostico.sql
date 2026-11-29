CREATE TABLE IF NOT EXISTS `intentos_diagnostico` (
  `id_intento_diagnostico` INT          NOT NULL AUTO_INCREMENT,
  `id_usuario`             INT          NOT NULL,
  `caso`                   VARCHAR(40)  NOT NULL,          -- id del caso en simulador/casos/casos.js
  `falla`                  VARCHAR(40)  NOT NULL,          -- falla elegida al azar por el servidor
  `token`                  CHAR(36)     NOT NULL,
  `fecha_inicio`           DATETIME     NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin`              DATETIME     NULL,
  `completado`             BOOLEAN      NOT NULL DEFAULT FALSE,
  `duracion_segundos`      INT          NULL,
  `puntos`                 INT          NULL,                -- 0 a 100 según la rúbrica
  `nota`                   DECIMAL(2,1) NULL,                -- 0,0 a 5,0
  `aprobado`               BOOLEAN      NULL,
  `detalle`                TEXT         NULL,                -- rúbrica calificada (JSON)
  `acciones`               MEDIUMTEXT   NULL,                -- registro de acciones (JSON)
  PRIMARY KEY (`id_intento_diagnostico`),
  UNIQUE KEY `uq_intentos_diagnostico_token` (`token`),
  KEY `ix_intentos_diagnostico_usuario` (`id_usuario`, `caso`),
  CONSTRAINT `fk_intdiag_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB;
