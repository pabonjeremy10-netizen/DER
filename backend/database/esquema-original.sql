CREATE TABLE `roles` (
  `id_rol` int PRIMARY KEY AUTO_INCREMENT,
  `nombre` varchar(30) NOT NULL UNIQUE
);

CREATE TABLE `usuarios` (
  `id_usuario` int PRIMARY KEY AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `correo` varchar(100) NOT NULL UNIQUE,
  `clave` varchar(255) NOT NULL,
  `activo` boolean NOT NULL DEFAULT true,
  `id_rol` int NOT NULL
);

CREATE TABLE `modulos` (
  `id_modulo` int PRIMARY KEY AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `descripcion` text,
  `nivel` varchar(30),
  `orden` int DEFAULT 0,
  `activo` boolean NOT NULL DEFAULT true
);

CREATE TABLE `lecciones` (
  `id_leccion` int PRIMARY KEY AUTO_INCREMENT,
  `id_modulo` int NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `contenido` text,
  `orden` int DEFAULT 0
);

CREATE TABLE `actividades` (
  `id_actividad` int PRIMARY KEY AUTO_INCREMENT,
  `id_modulo` int NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `descripcion` text,
  `tipo` varchar(50)
);

CREATE TABLE `progreso_modulo` (
  `id_progreso` int PRIMARY KEY AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `id_modulo` int NOT NULL,
  `estado` varchar(20) NOT NULL DEFAULT 'En progreso',
  `fecha_inicio` datetime DEFAULT CURRENT_TIMESTAMP,
  `fecha_completado` datetime
);

CREATE TABLE `progreso_leccion` (
  `id_progreso_leccion` int PRIMARY KEY AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `id_leccion` int NOT NULL,
  `completado` boolean NOT NULL DEFAULT false,
  `fecha_completado` datetime
);

CREATE TABLE `progreso_actividad` (
  `id_progreso_actividad` int PRIMARY KEY AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `id_actividad` int NOT NULL,
  `completado` boolean NOT NULL DEFAULT false,
  `fecha_completado` datetime
);

CREATE TABLE `evaluaciones` (
  `id_evaluacion` int PRIMARY KEY AUTO_INCREMENT,
  `id_modulo` int UNIQUE NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `descripcion` text,
  `cantidad_preguntas` int NOT NULL DEFAULT 10,
  `porcentaje_aprobacion` decimal(5,2) NOT NULL DEFAULT 60.00,
  `activo` boolean NOT NULL DEFAULT true
);

CREATE TABLE `preguntas` (
  `id_pregunta` int PRIMARY KEY AUTO_INCREMENT,
  `id_evaluacion` int NOT NULL,
  `enunciado` text NOT NULL,
  `explicacion` text,
  `orden` int NOT NULL DEFAULT 1
);

CREATE TABLE `opciones_respuesta` (
  `id_opcion` int PRIMARY KEY AUTO_INCREMENT,
  `id_pregunta` int NOT NULL,
  `texto_opcion` text NOT NULL,
  `es_correcta` boolean NOT NULL DEFAULT false
);

CREATE TABLE `intentos_evaluacion` (
  `id_intento` int PRIMARY KEY AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `id_evaluacion` int NOT NULL,
  `fecha_inicio` datetime DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin` datetime,
  `puntaje` decimal(5,2),
  `porcentaje` decimal(5,2),
  `aprobado` boolean NOT NULL DEFAULT false,
  `duracion_segundos` int
);

CREATE TABLE `respuestas_estudiante` (
  `id_respuesta` int PRIMARY KEY AUTO_INCREMENT,
  `id_intento` int NOT NULL,
  `id_pregunta` int NOT NULL,
  `id_opcion` int NOT NULL
);

CREATE TABLE `desafios` (
  `id_desafio` int PRIMARY KEY AUTO_INCREMENT,
  `id_modulo` int UNIQUE NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `descripcion` text,
  `instrucciones` text,
  `activo` boolean NOT NULL DEFAULT true
);

CREATE TABLE `pasos_desafio` (
  `id_paso` int PRIMARY KEY AUTO_INCREMENT,
  `id_desafio` int NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `instruccion` text NOT NULL,
  `orden` int NOT NULL,
  `pieza_objetivo` varchar(100),
  `accion_esperada` varchar(100),
  `pista` text,
  `retroalimentacion` text
);

CREATE TABLE `intentos_desafio` (
  `id_intento_desafio` int PRIMARY KEY AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `id_desafio` int NOT NULL,
  `fecha_inicio` datetime DEFAULT CURRENT_TIMESTAMP,
  `fecha_fin` datetime,
  `completado` boolean NOT NULL DEFAULT false,
  `duracion_segundos` int,
  `errores` int NOT NULL DEFAULT 0,
  `pistas_utilizadas` int NOT NULL DEFAULT 0
);

CREATE TABLE `acciones_desafio` (
  `id_accion` int PRIMARY KEY AUTO_INCREMENT,
  `id_intento_desafio` int NOT NULL,
  `id_paso` int,
  `tipo_accion` varchar(100) NOT NULL,
  `pieza` varchar(100),
  `detalle` text,
  `correcta` boolean NOT NULL DEFAULT false,
  `fecha_accion` datetime DEFAULT CURRENT_TIMESTAMP
);

-- Índices Únicos
CREATE UNIQUE INDEX `progreso_modulo_index_0` ON `progreso_modulo` (`id_usuario`, `id_modulo`);
CREATE UNIQUE INDEX `progreso_leccion_index_1` ON `progreso_leccion` (`id_usuario`, `id_leccion`);
CREATE UNIQUE INDEX `progreso_actividad_index_2` ON `progreso_actividad` (`id_usuario`, `id_actividad`);
CREATE UNIQUE INDEX `respuestas_estudiante_index_3` ON `respuestas_estudiante` (`id_intento`, `id_pregunta`);
CREATE UNIQUE INDEX `pasos_desafio_index_4` ON `pasos_desafio` (`id_desafio`, `orden`);

-- Relaciones de Llaves Foráneas con ON DELETE CASCADE / CASCADE según corresponda
ALTER TABLE `usuarios` ADD FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`);

ALTER TABLE `lecciones` ADD FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE;
ALTER TABLE `actividades` ADD FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE;
ALTER TABLE `evaluaciones` ADD FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE;
ALTER TABLE `desafios` ADD FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE;

ALTER TABLE `progreso_modulo` ADD FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE;
ALTER TABLE `progreso_modulo` ADD FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`) ON DELETE CASCADE;

ALTER TABLE `progreso_leccion` ADD FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE;
ALTER TABLE `progreso_leccion` ADD FOREIGN KEY (`id_leccion`) REFERENCES `lecciones` (`id_leccion`) ON DELETE CASCADE;

ALTER TABLE `progreso_actividad` ADD FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE;
ALTER TABLE `progreso_actividad` ADD FOREIGN KEY (`id_actividad`) REFERENCES `actividades` (`id_actividad`) ON DELETE CASCADE;

ALTER TABLE `preguntas` ADD FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones` (`id_evaluacion`) ON DELETE CASCADE;
ALTER TABLE `opciones_respuesta` ADD FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas` (`id_pregunta`) ON DELETE CASCADE;

ALTER TABLE `intentos_evaluacion` ADD FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE;
ALTER TABLE `intentos_evaluacion` ADD FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones` (`id_evaluacion`) ON DELETE CASCADE;

ALTER TABLE `respuestas_estudiante` ADD FOREIGN KEY (`id_intento`) REFERENCES `intentos_evaluacion` (`id_intento`) ON DELETE CASCADE;
ALTER TABLE `respuestas_estudiante` ADD FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas` (`id_pregunta`) ON DELETE CASCADE;
ALTER TABLE `respuestas_estudiante` ADD FOREIGN KEY (`id_opcion`) REFERENCES `opciones_respuesta` (`id_opcion`) ON DELETE CASCADE;

ALTER TABLE `pasos_desafio` ADD FOREIGN KEY (`id_desafio`) REFERENCES `desafios` (`id_desafio`) ON DELETE CASCADE;
ALTER TABLE `intentos_desafio` ADD FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE;
ALTER TABLE `intentos_desafio` ADD FOREIGN KEY (`id_desafio`) REFERENCES `desafios` (`id_desafio`) ON DELETE CASCADE;

ALTER TABLE `acciones_desafio` ADD FOREIGN KEY (`id_intento_desafio`) REFERENCES `intentos_desafio` (`id_intento_desafio`) ON DELETE CASCADE;
ALTER TABLE `acciones_desafio` ADD FOREIGN KEY (`id_paso`) REFERENCES `pasos_desafio` (`id_paso`) ON DELETE SET NULL;