/* ==================================================================
 *  revision.js — Revisión preventiva: evaluar la moto ANTES de que falle
 *
 *  Tres pestañas:
 *  - Inspección: cada vez llega una moto con un estado distinto. El estudiante
 *    revisa 10 puntos (la cámara le muestra la pieza), lee la medición y decide
 *    si está bien o necesita mantenimiento. Al final ve su puntaje, la orden de
 *    trabajo y qué falla habría evitado.
 *  - Plan: cada cuánto se revisa cada cosa.
 *  - ¿Qué es?: preventivo, correctivo y predictivo.
 *
 *  Los valores son de referencia para aprender. Los oficiales están en el
 *  manual del propietario de la moto.
 * ================================================================== */

/* sys: sistema que se muestra en la vista (si hace falta, p. ej. eléctrico) */
export const PUNTOS = [
  { id: "presion", t: "Presión de las llantas", ico: "🛞", parts: ["Rueda_Delantera_Neumatico", "Rueda_Trasera_Neumatico"],
    como: "Con las llantas frías, mide en la válvula de cada llanta con un manómetro.",
    ref: "Pulsar NS200: delantera 25 psi; trasera 28 psi solo con el piloto y 32 psi con pasajero. Confírmalo en el manual o en la etiqueta de la moto.",
    bien: ["Delantera 25 psi · trasera 28 psi", "Delantera 26 psi · trasera 29 psi"],
    mal: [{ l: "Delantera 25 psi · trasera 19 psi", a: "Inflar la trasera al valor del manual y buscar por qué pierde aire (puntilla o válvula).", f: "Una llanta baja se calienta, se gasta por los lados, hace pesada la dirección y puede reventarse." },
      { l: "Delantera 38 psi · trasera 45 psi", a: "Desinflar hasta el valor del manual, con la llanta fría.", f: "Una llanta muy inflada tiene menos agarre, sobre todo al frenar en piso mojado." }] },
  { id: "labrado", t: "Labrado y estado de las llantas", ico: "🔍", parts: ["Rueda_Delantera_Neumatico", "Rueda_Trasera_Neumatico"],
    como: "Busca los testigos de desgaste (TWI) dentro de las ranuras o mide con un calibrador de profundidad. Revisa cortes, grietas y objetos clavados.",
    ref: "Cámbiala cuando el labrado llegue al testigo de desgaste o si tiene cortes, grietas o deformaciones.",
    bien: ["Labrado de 3,5 mm, parejo y sin cortes", "Labrado de 4 mm, sin grietas"],
    mal: [{ l: "El testigo de desgaste de la trasera quedó al ras", a: "Cambiar la llanta trasera.", f: "Sin labrado la llanta no saca el agua: la moto patina en mojado y frena peor." },
      { l: "Grieta en el costado de la llanta delantera", a: "Cambiar la llanta delantera: una grieta en el costado no se repara.", f: "La llanta puede reventarse andando." }] },
  { id: "cadena", t: "Cadena y piñones", ico: "⛓️", parts: ["Cadena_Transmision", "Cadena_Pinon_Delantero", "Cadena_Pinon_Trasero"],
    como: "Con la moto en el caballete y en neutro, mueve la cadena hacia arriba y abajo en la mitad del tramo inferior y mide con una regla. Mira si está seca u oxidada y la forma de los dientes.",
    ref: "Holgura estándar: 15 a 25 mm, medida en la mitad del tramo inferior. Lubrícala cada 500 km y después de rodar con lluvia.",
    bien: ["Holgura de 20 mm, lubricada y sin óxido", "Holgura de 22 mm, dientes parejos"],
    mal: [{ l: "Holgura de 50 mm y la cadena está seca", a: "Tensar con los tensores del basculante (igual de los dos lados para que la rueda quede alineada) y lubricar.", f: "Una cadena floja golpea, gasta los piñones y puede salirse o romperse." },
      { l: "Los dientes de la corona quedaron en punta, como ganchos", a: "Cambiar el kit completo: cadena, piñón y corona.", f: "La cadena salta sobre los dientes y termina rompiéndose." }] },
  { id: "frenos", t: "Frenos", ico: "🛑", parts: ["Freno_Delantero_Caliper", "Freno_Delantero_Disco", "Freno_Trasero_Caliper", "Freno_Trasero_Disco", "Manillar_Bomba_Freno"],
    como: "Mira el grosor de las pastillas por la abertura de la pinza y el nivel del líquido en la mirilla de la bomba. Aprieta la palanca y el pedal: deben sentirse firmes.",
    ref: "Cambia las pastillas cuando les quede ≈ 1,5 mm de material o lleguen a la ranura indicadora. El líquido debe estar entre MIN y MAX; se cambia más o menos cada 2 años porque absorbe humedad.",
    bien: ["Pastillas de 4 mm · líquido entre MIN y MAX · palanca firme"],
    mal: [{ l: "Pastillas delanteras de 1 mm", a: "Cambiar las pastillas delanteras y revisar el disco.", f: "El metal de la pastilla raya el disco y la moto deja de frenar." },
      { l: "La palanca se siente esponjosa; el líquido está oscuro y por debajo de MIN", a: "Buscar fugas, cambiar el líquido y purgar el sistema.", f: "Con aire o líquido viejo la palanca llega al puño y la moto no frena." }] },
  { id: "aceite", t: "Aceite del motor", ico: "🛢️", parts: ["Motor_Mirilla_Aceite", "Motor_Carter"],
    como: "Con la moto derecha (no apoyada en la pata lateral) y el motor apagado unos minutos, mira la mirilla del cárter y el color del aceite.",
    ref: "El nivel debe quedar entre las marcas de la mirilla. Cambia aceite y filtro con el intervalo del manual o del aceite (el Bajaj 20W50 4T indica 7.500 km en su etiqueta), y antes si el uso es severo.",
    bien: ["Nivel en la mitad de la mirilla, color ámbar", "Nivel cerca de la marca máxima, aceite limpio"],
    mal: [{ l: "Nivel por debajo de la marca mínima", a: "Completar con el aceite indicado y buscar fugas o consumo.", f: "Con poco aceite el motor se recalienta y sus piezas se gastan o se pegan." },
      { l: "Aceite negro y espeso; ya pasó el kilometraje de cambio", a: "Cambiar el aceite y el filtro.", f: "El aceite gastado ya no protege: se desgastan el motor y el embrague." }] },
  { id: "refrig", t: "Refrigerante", ico: "🌡️", parts: ["Refrig_Vaso_Expansion", "Refrig_Nivel", "Refrig_Radiador", "Refrig_Tapa_Radiador"],
    como: "Con el motor frío, mira el nivel en el vaso de expansión. Revisa mangueras y radiador (fugas, aletas tapadas). Nunca abras la tapa del radiador en caliente.",
    ref: "El nivel debe estar entre las marcas del vaso de expansión. Se rellena solo con el motor frío y con el refrigerante indicado (en este modelo, Bajaj Koolex).",
    bien: ["Nivel entre las marcas, sin fugas", "Nivel en la marca máxima, mangueras secas"],
    mal: [{ l: "Vaso de expansión casi vacío y gotas bajo una manguera", a: "Reparar la fuga y completar el refrigerante con el motor frío.", f: "El motor se sobrecalienta y se puede dañar el empaque de la culata." }] },
  { id: "bateria", t: "Batería y sistema de carga", ico: "🔋", sys: "electrico", parts: ["Bateria", "Componente_Electrico_Regulador"],
    como: "Con el multímetro en voltios DC mide en los bornes: primero con el motor apagado y después encendido a unas 3.000 rpm. Revisa que los bornes estén limpios y apretados.",
    ref: "Apagado: 12,6 a 12,8 V es batería cargada; menos de 12,4 V necesita carga. Encendido: 13,5 a 14,5 V indica que el regulador carga bien.",
    bien: ["Apagado 12,7 V · encendido 14,1 V", "Apagado 12,6 V · encendido 13,9 V"],
    mal: [{ l: "Apagado 11,9 V · encendido 12,0 V", a: "El sistema no carga: revisar estator, regulador y conectores; cargar o cambiar la batería.", f: "La batería se agota: la moto deja de arrancar o se apaga andando." },
      { l: "Apagado 12,7 V · encendido 15,8 V", a: "Cambiar el regulador-rectificador.", f: "Sobrecarga: la batería se infla o hierve y se queman bombillos y la ECU." },
      { l: "Bornes con polvo blanco (sulfato) y flojos", a: "Limpiar los bornes con un cepillo, apretarlos y protegerlos con grasa dieléctrica.", f: "Falso contacto: la moto no arranca o falla de vez en cuando." }] },
  { id: "bujia", t: "Bujía", ico: "⚡", parts: ["Motor_Bujia", "Componente_Electrico_Bobina"],
    como: "Con el motor frío, saca la bujía con la llave de bujías. Mira el color del aislante y mide la abertura de los electrodos con una galga.",
    ref: "Color café claro es combustión correcta. Abertura entre electrodos: 0,8 a 0,9 mm. Cámbiala cuando lo indique el manual o si está gastada.",
    bien: ["Aislante café claro · abertura 0,85 mm"],
    mal: [{ l: "Electrodo negro con hollín seco", a: "Limpiar o cambiar la bujía y revisar el filtro de aire y la mezcla (está muy rica).", f: "Chispa débil: falla al acelerar, gasta más gasolina y cuesta arrancar." },
      { l: "Electrodo blanco con puntos brillantes", a: "Cambiar la bujía y revisar por qué el motor trabaja tan caliente (mezcla pobre o refrigeración).", f: "Recalentamiento que puede dañar el pistón." }] },
  { id: "luces", t: "Luces, pito y tablero", ico: "💡", sys: "electrico", parts: ["Faro_Delantero", "Piloto_Trasero", "Direccional_Delantera", "Direccional_Trasera", "Tablero_Carcasa"],
    como: "Con la llave encendida prueba la luz baja y la alta, la luz de freno con la palanca y con el pedal, las cuatro direccionales, el pito y los testigos del tablero.",
    ref: "Todo debe encender. Si una direccional parpadea muy rápido, casi siempre hay un bombillo fundido en ese lado.",
    bien: ["Todas las luces, el pito y el tablero funcionan"],
    mal: [{ l: "Una direccional trasera no enciende y la de adelante parpadea muy rápido", a: "Cambiar el bombillo fundido y revisar su conector.", f: "Los demás no ven tus giros: riesgo de choque." },
      { l: "La luz de freno no enciende con el pedal", a: "Revisar y ajustar el interruptor del pedal de freno.", f: "El de atrás no sabe que estás frenando." }] },
  { id: "suspension", t: "Suspensión", ico: "🔩", parts: ["Suspension_Delantera_Barras", "Suspension_Delantera_Botellas", "Suspension_Trasera_Amortiguador", "Suspension_Trasera_Resorte"],
    como: "Limpia las barras de la horquilla y mira si queda una película de aceite. Empuja la moto hacia abajo con fuerza adelante y atrás: debe bajar y subir una sola vez.",
    ref: "Barras secas y limpias; la moto no rebota ni golpea al final del recorrido.",
    bien: ["Barras secas · la moto sube y baja una sola vez"],
    mal: [{ l: "Película de aceite en una barra de la horquilla", a: "Cambiar los retenes y el aceite de la horquilla.", f: "La horquilla pierde amortiguación y el aceite puede caer al disco de freno." },
      { l: "La parte trasera rebota varias veces", a: "Cambiar o reparar el amortiguador trasero.", f: "La rueda pierde contacto con el piso en los huecos." }] }
];

const PLAN = [
  { cuando: "Antes de cada salida", que: ["Presión y estado de las llantas", "Frenos: palanca y pedal firmes", "Luces, direccionales y pito", "Nivel de aceite", "Holgura de la cadena", "Fugas debajo de la moto"] },
  { cuando: "Cada semana o ≈ 500 km", que: ["Limpiar y lubricar la cadena", "Medir la presión con manómetro"] },
  { cuando: "Cada mes", que: ["Voltaje y bornes de la batería", "Nivel de refrigerante", "Grosor de las pastillas", "Líquido de frenos"] },
  { cuando: "Según el kilometraje del manual o del aceite", que: ["Cambio de aceite y filtro de aceite (el Bajaj 20W50 4T indica 7.500 km; antes si el uso es severo)", "Limpiar o revisar el filtro de aire", "Revisar la bujía"] },
  { cuando: "Cada ≈ 10.000 km (según el manual)", que: ["Cambiar la bujía", "Cambiar el filtro de aire", "Ajuste de válvulas", "Revisar el kit de arrastre"] },
  { cuando: "Cada 2 años", que: ["Cambiar el líquido de frenos", "Cambiar el refrigerante"] }
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function crearRevision({ cuerpo, ver, verTodo, guardar, leer, cuando, iniciarAceite }) {
  let tab = "insp", estado = null, abierto = null, mostrarRes = false, verCuando = false;

  function nuevaMoto() {
    /* Entre 3 y 5 puntos llegan con problema, elegidos al azar */
    const n = 3 + Math.floor(Math.random() * 3);
    const malos = new Set([...PUNTOS].sort(() => Math.random() - 0.5).slice(0, n).map((p) => p.id));
    estado = PUNTOS.map((p) => {
      const ok = !malos.has(p.id), m = ok ? null : pick(p.mal);
      return { p, ok, lectura: ok ? pick(p.bien) : m.l, m, resp: null, visto: false };
    });
    abierto = null; mostrarRes = false;
  }
  nuevaMoto();

  function render() {
    const tabs = [["insp", "Inspección"], ["aceite", "Aceite"], ["plan", "Plan"], ["que", "¿Qué es?"]];
    cuerpo.innerHTML = `<div class="rv-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" class="rv-tab${tab === k ? " on" : ""}" data-tab="${k}" aria-selected="${tab === k}">${t}</button>`).join("")}</div>
      <div class="rv-cont">${tab === "insp" ? (mostrarRes ? htmlResultado() : htmlInspeccion()) : tab === "aceite" ? htmlAceite() : tab === "plan" ? htmlPlan() : htmlQue()}</div>`;
    cuerpo.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));
    cuerpo.querySelectorAll("[data-item]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.item; abierto = abierto === i ? null : i;
      if (abierto !== null) { estado[i].visto = true; ver(estado[i].p.parts, estado[i].p.sys); }
      render();
      const el = cuerpo.querySelector(`[data-item="${i}"]`); if (el) el.scrollIntoView({ block: "nearest" });
    }));
    cuerpo.querySelectorAll("[data-resp]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.i; estado[i].resp = b.dataset.resp;
      const sig = estado.findIndex((e, k) => k > i && !e.resp);
      abierto = sig >= 0 ? sig : null;
      if (abierto !== null) { estado[abierto].visto = true; ver(estado[abierto].p.parts, estado[abierto].p.sys); }
      render();
    }));
    const q = (id) => cuerpo.querySelector(id);
    if (q("#rv-nueva")) q("#rv-nueva").addEventListener("click", () => { nuevaMoto(); verTodo(); render(); });
    if (q("#rv-fin")) q("#rv-fin").addEventListener("click", () => {
      mostrarRes = true;
      const pts = estado.filter((e) => (e.resp === "bien") === e.ok).length;
      if (pts > (leer() || 0)) guardar(pts);
      verTodo(); render(); cuerpo.scrollTop = 0;
    });
    if (q("#rv-volver")) q("#rv-volver").addEventListener("click", () => { mostrarRes = false; render(); });
    if (q("#rv-cuando")) q("#rv-cuando").addEventListener("click", () => { verCuando = !verCuando; render(); });
    if (q("#rv-hacer")) q("#rv-hacer").addEventListener("click", () => { if (iniciarAceite) iniciarAceite(); });
    cuerpo.querySelectorAll("[data-ir-aceite]").forEach((b) => b.addEventListener("click", () => { tab = "aceite"; verCuando = true; render(); cuerpo.scrollTop = 0; }));
  }

  function htmlInspeccion() {
    const hechos = estado.filter((e) => e.resp).length;
    return `<p class="rv-intro">Llega una moto al taller. Revisa cada punto <b>antes de que falle</b>: tócalo, mira la pieza en la moto, lee la medición y decide.</p>
      <div class="rv-prog"><span>${hechos} de ${estado.length} revisados</span><i style="--p:${(hechos / estado.length) * 100}%"></i></div>
      <ol class="rv-lista">${estado.map((e, i) => `
        <li class="rv-item${abierto === i ? " open" : ""}${e.resp ? " hecho" : ""}">
          <button class="rv-cab" data-item="${i}" aria-expanded="${abierto === i}"><span class="rv-ico" aria-hidden="true">${e.p.ico}</span><span class="rv-t">${esc(e.p.t)}</span>
            <span class="rv-est">${e.resp === "bien" ? "✔ Bien" : e.resp === "mant" ? "⚠ Mantenimiento" : ""}</span></button>
          ${abierto === i ? `<div class="rv-det">
            <h4>Cómo se revisa</h4><p>${esc(e.p.como)}</p>
            <h4>Valor de referencia</h4><p>${esc(e.p.ref)}</p>
            <div class="rv-lect"><small>Lo que encuentras en esta moto</small><b>${esc(e.lectura)}</b></div>
            ${e.p.id === "aceite" ? `<button class="rv-link" data-ir-aceite>¿Cuándo se cambia el aceite? Ver el cambio paso a paso</button>` : ""}
            <div class="rv-btns"><button class="btn rv-ok${e.resp === "bien" ? " sel" : ""}" data-resp="bien" data-i="${i}">✔ Está bien</button>
              <button class="btn rv-mal${e.resp === "mant" ? " sel" : ""}" data-resp="mant" data-i="${i}">⚠ Necesita mantenimiento</button></div>
          </div>` : ""}
        </li>`).join("")}</ol>
      <div class="row-btns"><button class="btn primary" id="rv-fin" ${hechos < estado.length ? "disabled" : ""}>Ver resultado</button><button class="chip" id="rv-nueva">Otra moto</button></div>
      ${hechos < estado.length ? `<p class="rv-nota">Revisa los ${estado.length} puntos para ver el resultado.</p>` : ""}`;
  }

  function htmlResultado() {
    const pts = estado.filter((e) => (e.resp === "bien") === e.ok).length, mejor = leer() || pts;
    const orden = estado.filter((e) => !e.ok);
    const msg = pts === estado.length ? "¡Revisión perfecta! Ninguna falla se te escapó." : pts >= 8 ? "Muy bien: revisa abajo lo que se te pasó." : "Repasa los puntos marcados en rojo y prueba con otra moto.";
    return `<div class="rv-score"><b>${pts}<small>/${estado.length}</small></b><span>${msg}<br><small>Tu mejor puntaje: ${mejor}/${estado.length}</small></span></div>
      <h4>Orden de trabajo (${orden.length} ${orden.length === 1 ? "arreglo" : "arreglos"})</h4>
      <ul class="rv-orden">${orden.map((e) => `<li><b>${esc(e.p.t)}:</b> ${esc(e.m.a)}</li>`).join("")}</ul>
      <h4>Punto por punto</h4>
      <ul class="rv-res">${estado.map((e) => {
        const bien = (e.resp === "bien") === e.ok;
        const txt = e.ok ? (bien ? "Estaba bien y lo dejaste así." : "Estaba bien: no hacía falta ningún trabajo (habría sido un gasto innecesario).")
          : bien ? `Detectaste la falla. Así evitaste: ${esc(e.m.f)}` : `Se te pasó. Lo que podía ocurrir: ${esc(e.m.f)}`;
        return `<li class="${bien ? "ok" : "no"}"><b>${bien ? "✔" : "✘"} ${esc(e.p.t)}</b><span class="rv-l">${esc(e.lectura)}</span><span>${txt}</span></li>`;
      }).join("")}</ul>
      <div class="row-btns"><button class="btn primary" id="rv-nueva">Revisar otra moto</button><button class="chip" id="rv-volver">Ver mis respuestas</button></div>`;
  }

  function htmlAceite() {
    const c = cuando || { titulo: "", intro: "", grupos: [] };
    return `<button class="rv-pregunta${verCuando ? " on" : ""}" id="rv-cuando" aria-expanded="${verCuando}"><span>🛢️</span>${esc(c.titulo)}<i aria-hidden="true">${verCuando ? "▾" : "▸"}</i></button>
      ${verCuando ? `<p class="rv-intro">${esc(c.intro)}</p>${c.grupos.map((g) => `<div class="rv-plan"><h4>${esc(g.t)}</h4><ul>${g.x.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}` : ""}
      <div class="rv-hacer"><b>¿Lo hacemos?</b><p>Haz el cambio completo en la moto, paso a paso: bandeja, tapón, filtro, aceite nuevo y revisión del nivel. Las herramientas salen del tablero.</p>
        <button class="btn primary" id="rv-hacer">Hacer el cambio de aceite paso a paso ▶</button></div>
      <p class="rv-nota">Valores de referencia: la cantidad, el torque del tapón y el intervalo exacto están en el manual de la Pulsar NS200.</p>`;
  }

  function htmlPlan() {
    return `<p class="rv-intro">El mantenimiento preventivo se hace <b>por tiempo o por kilometraje</b>, aunque la moto todavía funcione bien.</p>
      ${PLAN.map((g) => `<div class="rv-plan"><h4>${esc(g.cuando)}</h4><ul>${g.que.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}
      <p class="rv-nota">Intervalos de referencia general. Los oficiales para la Pulsar NS200 están en el manual del propietario: si hay diferencia, manda el manual. Anota siempre la fecha y el kilometraje de cada trabajo en una bitácora.</p>`;
  }

  function htmlQue() {
    return `<div class="rv-tipos">
      <div><h4>🛠️ Correctivo</h4><p>Se repara <b>cuando ya falló</b>. Sale más caro, la moto queda varada y a veces una falla daña otras piezas (por ejemplo, una cadena rota puede romper el cárter).</p></div>
      <div><h4>📅 Preventivo</h4><p>Se revisa y se cambia <b>antes de que falle</b>, según el tiempo o el kilometraje: aceite, cadena, pastillas, bujía. Es lo que practicas en la pestaña «Inspección».</p></div>
      <div><h4>📈 Predictivo</h4><p>Se <b>mide</b> el estado de la pieza para saber cuánto le queda: voltaje de la batería, grosor de las pastillas, holgura de la cadena, profundidad del labrado.</p></div>
    </div>
    <h4>Cómo hacer una buena inspección</h4>
    <ul class="rv-orden">
      <li>Trabaja con el motor frío y la moto derecha, sobre el caballete.</li>
      <li>Sigue siempre el mismo orden para no olvidar nada: llantas, frenos, cadena, líquidos, parte eléctrica y suspensión.</li>
      <li>Mide con herramienta (manómetro, multímetro, galga, regla) en vez de «a ojo».</li>
      <li>Compara cada medida con el manual y anota lo que encontraste.</li>
    </ul>`;
  }

  function abrir(t) { tab = t; if (t === "aceite") verCuando = true; mostrarRes = mostrarRes && t === "insp"; render(); cuerpo.scrollTop = 0; }
  render();
  return { render, abrir };
}
