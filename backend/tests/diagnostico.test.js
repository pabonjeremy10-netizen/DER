/* =====================================================================
   diagnostico.test.js — Rúbrica de los casos de cliente (no necesita base de datos).
   Ejecutar solo este archivo:  node --test tests/diagnostico.test.js
   ===================================================================== */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const CASOS = require(path.join(__dirname, "..", "..", "simulador", "casos", "casos.js"));

/* Registro de un mecánico ejemplar: prueba, mide, cambia la pieza correcta, verifica y entrega */
const ejemplar = [
  { t: 3, tipo: "prueba:arranque" },
  { t: 10, tipo: "inspeccion", pieza: "Componente_Electrico_Bobina" },
  { t: 18, tipo: "retirar", pieza: "Motor_Bujia" },
  { t: 22, tipo: "inspeccion", pieza: "Motor_Bujia" },
  { t: 30, tipo: "repuesto", pieza: "Motor_Bujia", extra: "Motor_Bujia" },
  { t: 34, tipo: "instalar", pieza: "Motor_Bujia" },
  { t: 41, tipo: "prueba:ok" },
  { t: 45, tipo: "entrega" }
];

test("todos los casos tienen fallas con pieza, efecto, síntoma y lectura", () => {
  for (const c of CASOS.lista()) {
    assert.ok(c.fallas.length >= 2, c.id);
    for (const f of c.fallas) {
      assert.ok(f.pieza && f.sintoma && f.lectura && f.explicacion && Object.keys(f.fx).length, c.id + "/" + f.id);
      assert.ok(c.relacionadas.includes(f.pieza), "la pieza dañada debe estar entre las relacionadas: " + f.pieza);
    }
    assert.equal(CASOS.CRITERIOS.reduce((s, x) => s + x[2], 0), 100);
  }
});

test("mecánico ejemplar: 5,0", () => {
  const r = CASOS.calificar("no-arranca", "bujia", ejemplar);
  assert.equal(r.puntos, 100);
  assert.equal(r.nota, 5);
  assert.equal(r.aprobado, true);
  assert.equal(r.costo, CASOS.PRECIOS.Motor_Bujia);
});

test("cambiar piezas a ciegas baja el diagnóstico y la evidencia", () => {
  const ciego = [
    { t: 3, tipo: "prueba:arranque" },
    { t: 8, tipo: "retirar", pieza: "Componente_Electrico_Bobina" },
    { t: 10, tipo: "repuesto", pieza: "Componente_Electrico_Bobina", extra: "" },
    { t: 12, tipo: "instalar", pieza: "Componente_Electrico_Bobina" },
    { t: 14, tipo: "prueba:arranque" }, { t: 14, tipo: "prueba:sigue" },
    { t: 18, tipo: "retirar", pieza: "Motor_Bujia" },
    { t: 20, tipo: "repuesto", pieza: "Motor_Bujia", extra: "" },
    { t: 22, tipo: "instalar", pieza: "Motor_Bujia" },
    { t: 29, tipo: "prueba:ok" },
    { t: 31, tipo: "entrega" }
  ];
  const r = CASOS.calificar("no-arranca", "bujia", ciego);
  const p = Object.fromEntries(r.criterios.map((c) => [c.id, c.puntos]));
  assert.equal(p.diagnostico, 20);   // acertó en el segundo intento
  assert.equal(p.evidencia, 0);      // nunca midió la bujía
  assert.equal(r.repuestosMalos, 1);
  assert.equal(r.puntos, 10 + 20 + 0 + 15 + 15 + 10);
  assert.equal(r.nota, 3.5);
});

test("desarmar sin necesidad, pedir ayuda y abrir el radiador caliente restan", () => {
  const reg = [
    { t: 2, tipo: "retirar", pieza: "Asiento" },
    { t: 4, tipo: "retirar", pieza: "Faro_Delantero_Lente" },
    { t: 6, tipo: "instalar", pieza: "Asiento" }, { t: 7, tipo: "instalar", pieza: "Faro_Delantero_Lente" },
    { t: 9, tipo: "prueba:temperatura" }, { t: 10, tipo: "ayuda" },
    { t: 12, tipo: "retirar", pieza: "Refrig_Tapa_Radiador" }, { t: 12, tipo: "seguridad", pieza: "Refrig_Tapa_Radiador" },
    { t: 15, tipo: "inspeccion", pieza: "Refrig_Tapa_Radiador" },
    { t: 16, tipo: "repuesto", pieza: "Refrig_Tapa_Radiador", extra: "Refrig_Tapa_Radiador" },
    { t: 18, tipo: "instalar", pieza: "Refrig_Tapa_Radiador" }, { t: 28, tipo: "prueba:ok" }, { t: 30, tipo: "entrega" }
  ];
  const r = CASOS.calificar("se-calienta", "tapa", reg);
  const p = Object.fromEntries(r.criterios.map((c) => [c.id, c.puntos]));
  assert.equal(p.prueba, 0);          // desarmó antes de probar
  assert.equal(p.desmontaje, 5);      // dos piezas sin relación
  assert.equal(r.penalizaciones.puntos, 10);
  assert.deepEqual(r.innecesarias.sort(), ["Asiento", "Faro_Delantero_Lente"]);
  assert.equal(r.puntos, 0 + 35 + 15 + 5 + 15 + 10 - 10);
});

test("entregar sin reparar: la nota no pasa de 2,0", () => {
  const reg = [
    { t: 3, tipo: "prueba:marcha" },
    { t: 6, tipo: "inspeccion", pieza: "Cadena_Pinon_Delantero" },
    { t: 9, tipo: "retirar", pieza: "Cadena_Pinon_Trasero" }, { t: 9, tipo: "retirar", pieza: "Cadena_Transmision" },
    { t: 11, tipo: "repuesto", pieza: "Cadena_Pinon_Trasero", extra: "" },
    { t: 14, tipo: "instalar", pieza: "Cadena_Pinon_Trasero" }, { t: 14, tipo: "instalar", pieza: "Cadena_Transmision" },
    { t: 16, tipo: "entrega" }
  ];
  const r = CASOS.calificar("no-avanza", "embrague", reg);
  assert.equal(r.reparada, false);
  assert.equal(r.devuelta, true);
  assert.ok(r.nota <= 2);
  assert.equal(r.aprobado, false);
});

test("el servidor rechaza registros incoherentes", () => {
  const { verificarRegistro } = require("../src/services/diagnostico");
  assert.equal(verificarRegistro(ejemplar, 60), null);
  assert.match(verificarRegistro(ejemplar.slice(0, -1), 60), /no se entregó/);
  assert.match(verificarRegistro(ejemplar, 30), /mayor que el tiempo real/);
  assert.match(verificarRegistro([{ t: 1, tipo: "entrega" }], 5), /más rápido/);
  assert.match(verificarRegistro([{ t: 9, tipo: "prueba:ok" }, { t: 3, tipo: "entrega" }], 60), /consecutivos/);
  assert.match(verificarRegistro([{ t: 1, tipo: 5 }], 60), /formato/);
});
