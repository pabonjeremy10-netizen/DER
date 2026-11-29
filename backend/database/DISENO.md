# Diseño de la base de datos

Base: `simulador_motos` · Motor: InnoDB · Codificación: utf8mb4 · Compatible con MySQL 8 y MariaDB 10.4+.

Está construida **sobre tu diseño original** (`MER simulador de motos.pdf` y `esquema-original.sql`): las 17 tablas conservan sus nombres y columnas. Lo que se agregó está marcado con `[AMPLIACIÓN]` en `schema.sql`.

## Diagrama

```mermaid
erDiagram
  roles ||--o{ usuarios : "tiene"
  usuarios ||--o{ progreso_modulo : ""
  usuarios ||--o{ progreso_leccion : ""
  usuarios ||--o{ progreso_actividad : ""
  usuarios ||--o{ intentos_evaluacion : "presenta"
  usuarios ||--o{ intentos_desafio : "juega"
  usuarios ||--o{ sesiones_simulador : "usa"
  modulos ||--o{ lecciones : "contiene"
  modulos ||--o{ actividades : "contiene"
  modulos ||--|| evaluaciones : "tiene una"
  modulos ||--|| desafios : "tiene uno"
  modulos ||--o{ progreso_modulo : ""
  lecciones ||--o{ progreso_leccion : ""
  actividades ||--o{ actividad_items : "tiene"
  actividades ||--o{ progreso_actividad : ""
  evaluaciones ||--o{ preguntas : "banco"
  evaluaciones ||--o{ intentos_evaluacion : ""
  preguntas ||--o{ opciones_respuesta : "tiene"
  intentos_evaluacion ||--o{ respuestas_estudiante : "registra"
  preguntas ||--o{ respuestas_estudiante : ""
  desafios ||--o{ pasos_desafio : "se compone de"
  desafios ||--o{ intentos_desafio : ""
  intentos_desafio ||--o{ acciones_desafio : "registra"
  pasos_desafio ||--o{ acciones_desafio : ""
```

## Las tablas, por bloques

| Bloque | Tablas | Para qué sirven |
|---|---|---|
| Usuarios | `roles`, `usuarios` | Cuentas con rol (estudiante, docente, admin). La clave es un hash bcrypt. |
| Contenido | `modulos`, `lecciones`, `actividades`, `actividad_items` | El curso. `modulos.orden` define el orden de desbloqueo. |
| Evaluación | `evaluaciones`, `preguntas`, `opciones_respuesta` | Una evaluación por módulo con su banco de preguntas. `evaluaciones.porcentaje_aprobacion` es el 70 % configurable. |
| Intentos | `intentos_evaluacion`, `respuestas_estudiante` | Cada intento con su nota, y una fila por pregunta sorteada. |
| Desafíos | `desafios`, `pasos_desafio`, `intentos_desafio`, `acciones_desafio` | Definición (con las reglas que usa el servidor para verificar), cada partida y su registro de acciones. |
| Progreso | `progreso_modulo`, `progreso_leccion`, `progreso_actividad` | Qué ha hecho cada estudiante. |
| Historial | `sesiones_simulador` | Sesiones de práctica (la duración la mide el servidor). |

## Decisiones de diseño

1. **Una sola fuente de verdad.** No existen las banderas «evaluación aprobada» ni «desafío superado»: se calculan. *Evaluación aprobada* = hay un `intentos_evaluacion` con `aprobado = 1`. *Desafío superado* = hay un `intentos_desafio` con `completado = 1`. *Módulo completado* = ambas. *Módulo desbloqueado* = es el primero o el anterior está completado. Así los datos no se pueden contradecir.
2. **Se conserva el historial.** Nada importante se borra: las cuentas se desactivan (`usuarios.activo`) y las preguntas se dan de baja (`preguntas.activa = 0`). Editar una pregunta que ya fue respondida crea una versión nueva y desactiva la anterior; los intentos viejos siguen mostrando el texto con el que se presentaron. Los intentos guardan el umbral vigente (`porcentaje_requerido`).
3. **Integridad.** Todas las relaciones tienen clave foránea. Borrar un usuario borra su progreso (`ON DELETE CASCADE`); no se espera hacerlo, se desactiva.
4. **Seguridad de los desafíos.** `intentos_desafio.token` identifica la partida; el servidor mide el tiempo con sus fechas y compara el registro (`acciones_desafio`) con `pasos_desafio` (pieza esperada, acción, segundos mínimos) y `desafios.duracion_minima_segundos`.
5. **Fechas en UTC.** Todas las conexiones fijan la zona horaria en UTC; el navegador las muestra en la hora local.

## Ampliaciones sobre tu diseño

| Tabla | Cambio | Motivo |
|---|---|---|
| `usuarios` | `creado_en`, `ultimo_acceso` | Auditoría básica |
| `lecciones` | `ideas_clave` | Cada lección tiene párrafos y un cuadro de ideas clave |
| `actividades` | `orden` | Orden de presentación |
| **`actividad_items`** (nueva) | términos y respuestas de cada actividad | Las actividades (relacionar/ordenar) necesitan sus ítems; el servidor las califica |
| `preguntas` | `tipo`, `activa` | Selección múltiple / verdadero-falso / situación; baja lógica |
| `intentos_evaluacion` | `total_preguntas`, `porcentaje_requerido` | Conservar con qué reglas se calificó |
| `respuestas_estudiante` | `id_opcion` admite NULL; `orden`, `es_correcta` | Al iniciar se crea una fila por pregunta sorteada; NULL = sin responder |
| `desafios` | `codigo`, `nivel`, `piezas_iniciales`, `duracion_minima_segundos` | Enlazar con `simulador/desafios/*.js` y verificar tiempos |
| `pasos_desafio` | `codigo`, `condicion`, `segundos_minimos` | Verificar el registro de acciones |
| `intentos_desafio` | `token` | Identificar la partida abierta por el servidor |
| `acciones_desafio` | `orden`, `segundo` | Reconstruir la partida |
| **`sesiones_simulador`** (nueva) | historial de práctica | «Historial del simulador» de la especificación |

Los campos con listas (`ideas_clave`, `piezas_iniciales`, `pista`) guardan JSON como texto para que funcionen igual en MySQL y MariaDB.

## Consultas útiles para el docente

```sql
-- Notas de todos los intentos de evaluación
SELECT u.nombre, m.nombre AS modulo, ie.fecha_fin, ie.porcentaje, ie.aprobado
  FROM intentos_evaluacion ie
  JOIN usuarios u ON u.id_usuario = ie.id_usuario
  JOIN evaluaciones e ON e.id_evaluacion = ie.id_evaluacion
  JOIN modulos m ON m.id_modulo = e.id_modulo
 WHERE ie.fecha_fin IS NOT NULL ORDER BY ie.fecha_fin DESC;

-- Preguntas que más se fallan (para reforzar esos temas)
SELECT p.enunciado, COUNT(*) AS veces, SUM(r.es_correcta = 0) AS fallos
  FROM respuestas_estudiante r JOIN preguntas p ON p.id_pregunta = r.id_pregunta
 WHERE r.es_correcta IS NOT NULL GROUP BY p.id_pregunta ORDER BY fallos DESC LIMIT 10;

-- Errores y tiempo en los desafíos
SELECT u.nombre, d.titulo, i.errores, i.pistas_utilizadas, i.duracion_segundos
  FROM intentos_desafio i JOIN usuarios u USING (id_usuario) JOIN desafios d USING (id_desafio)
 WHERE i.completado = 1;
```
