/* ==================================================================
 *  piloto.js — El piloto de la pista de pruebas
 *
 *  Un motociclista con traje de cuero negro y rojo, casco blanco con
 *  visor oscuro, guantes, rodilleras con deslizador y botas. Está hecho
 *  con formas simples (cápsulas y elipsoides) para que no pese: va en
 *  el mismo grupo que la moto, así se inclina con ella en las curvas.
 *
 *  Medidas en metros sobre la moto: X hacia adelante, Y arriba, Z a la
 *  izquierda/derecha. Las manos van en los puños y los pies en los
 *  posapiés de la Pulsar NS200 del simulador.
 * ================================================================== */
import * as THREE from "three";

export function crearPiloto() {
  const g = new THREE.Group(); g.name = "Piloto";
  const mat = (color, rough, metal = 0, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
  const traje = mat(0x17181b, 0.55), panel = mat(0x2a2c31, 0.7), rojo = mat(0xc0141c, 0.38);
  const casco = mat(0xf1f1f3, 0.16, 0.05), visor = mat(0x0b0d12, 0.06, 0.9), suela = mat(0x0c0c0d, 0.9);
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const Y = new THREE.Vector3(0, 1, 0);
  const add = (geo, m, nombre) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.name = nombre || "Piloto"; g.add(x); return x; };

  /* Cápsula entre dos puntos (radio medio) */
  function capsula(a, b, r1, r2, m, nombre) {
    const A = V(a), B = V(b), d = B.clone().sub(A), L = d.length(), r = (r1 + r2) / 2;
    const geo = new THREE.CylinderGeometry(r2, r1, L, 14, 1, false);
    const x = add(geo, m, nombre);
    x.position.copy(A).add(B).multiplyScalar(0.5);
    x.quaternion.setFromUnitVectors(Y, d.normalize());
    [[A, r1], [B, r2]].forEach(([p, rr]) => { const e = add(new THREE.SphereGeometry(rr, 14, 10), m, nombre); e.position.copy(p); });
    return x;
  }
  /* Elipsoide con centro, radios y ejes opcionales */
  function elipsoide(c, rad, ejes, m, nombre, seg = [20, 14]) {
    const x = add(new THREE.SphereGeometry(1, seg[0], seg[1]), m, nombre);
    x.position.copy(V(c)); x.scale.set(rad[0], rad[1], rad[2]);
    if (ejes) { const M = new THREE.Matrix4().makeBasis(V(ejes[0]).normalize(), V(ejes[1]).normalize(), V(ejes[2]).normalize()); x.quaternion.setFromRotationMatrix(M); }
    return x;
  }

  const cad = [-0.27, 0.985, 0], hom = [0.07, 1.33, 0], cab = [0.205, 1.455, 0];
  /* Pelvis y torso inclinado hacia el tanque */
  elipsoide([-0.24, 1.0, 0], [0.17, 0.12, 0.175], null, traje);
  const dir = V(hom).sub(V(cad)).normalize(), lat = new THREE.Vector3(0, 0, 1), nrm = lat.clone().cross(dir).normalize();
  const medio = V(cad).lerp(V(hom), 0.5);
  elipsoide(medio.toArray(), [0.25, 0.135, 0.19], [dir.toArray(), nrm.toArray(), [0, 0, 1]], traje, "Piloto", [28, 18]);
  elipsoide(medio.clone().addScaledVector(nrm, 0.07).toArray(), [0.2, 0.08, 0.12], [dir.toArray(), nrm.toArray(), [0, 0, 1]], panel);          // joroba aerodinámica
  elipsoide(medio.clone().addScaledVector(nrm, 0.012).toArray(), [0.255, 0.128, 0.05], [dir.toArray(), nrm.toArray(), [0, 0, 1]], rojo);         // franja roja de la espalda
  capsula([0.07, 1.335, -0.17], [0.07, 1.335, 0.17], 0.075, 0.075, traje);                       // hombros
  capsula(hom, [0.16, 1.41, 0], 0.055, 0.05, traje);                                             // cuello

  /* Casco con visor oscuro, franja roja y alerón (se oculta en primera persona) */
  const fw = new THREE.Vector3(1, -0.28, 0).normalize(), cu = new THREE.Vector3(0, 0, 1).cross(fw).normalize();
  const ejesC = [fw.toArray(), cu.toArray(), [0, 0, 1]];
  const piezasCasco = [
    elipsoide(cab, [0.152, 0.14, 0.13], ejesC, casco, "Casco", [28, 20]),
    elipsoide(V(cab).addScaledVector(fw, 0.06).addScaledVector(cu, 0.005).toArray(), [0.1, 0.075, 0.118], ejesC, visor, "Casco"),
    elipsoide(V(cab).addScaledVector(cu, 0.03).toArray(), [0.154, 0.128, 0.03], ejesC, rojo, "Casco"),
    elipsoide([cab[0] - 0.1, cab[1] + 0.07, 0], [0.07, 0.03, 0.05], ejesC, casco, "Casco")
  ];

  [1, -1].forEach((sz) => {
    const z = (v) => [v[0], v[1], v[2] * sz];
    /* Brazos hasta los puños del manubrio */
    const sh = z([0.075, 1.33, 0.18]), el = z([0.115, 1.12, 0.29]), gr = z([0.31, 1.035, 0.33]);
    capsula(sh, el, 0.062, 0.052, traje);
    capsula(el, V(el).lerp(V(gr), 0.86).toArray(), 0.05, 0.042, traje);
    elipsoide(el, [0.06, 0.06, 0.06], null, panel);                                                // codera
    elipsoide(V(el).lerp(V(gr), 0.97).toArray(), [0.062, 0.044, 0.052], [V(gr).sub(V(el)).toArray(), [0, 1, 0], [0, 0, 1]], rojo, "Guante");
    /* Piernas hasta los posapiés */
    const hp = z([-0.24, 0.99, 0.12]), kn = z([0.11, 0.82, 0.215]), an = z([-0.12, 0.36, 0.205]);
    capsula(hp, kn, 0.092, 0.07, traje);
    capsula(kn, an, 0.066, 0.05, traje);
    elipsoide(kn, [0.078, 0.078, 0.072], null, panel);                                             // rodillera
    elipsoide(V(kn).add(V(z([0, -0.02, 0.055]))).toArray(), [0.05, 0.04, 0.03], null, rojo);        // deslizador
    capsula(V(kn).lerp(V(an), 0.55).toArray(), an, 0.06, 0.056, panel);                              // caña de la bota
    elipsoide(z([-0.075, 0.3, 0.205]), [0.13, 0.065, 0.056], [[1, -0.35, 0], [0.35, 1, 0], [0, 0, 1]], traje, "Bota");
    elipsoide(z([-0.075, 0.262, 0.205]), [0.128, 0.03, 0.058], [[1, -0.35, 0], [0.35, 1, 0], [0, 0, 1]], suela, "Bota");
  });

  /* Pequeños movimientos para que se vea vivo: se agacha con la velocidad y mueve la cabeza hacia la curva */
  const base = g.position.clone();
  g.userData.animar = (v, incl, fuerzaFreno) => {
    const agache = Math.min(1, v / 30);
    g.position.set(base.x - 0.015 * fuerzaFreno, base.y - 0.02 * agache, base.z);
    g.rotation.z = -0.04 * agache + 0.05 * fuerzaFreno;       // se agacha sobre el tanque; al frenar se va hacia adelante
    piezasCasco.forEach((p) => { p.userData.z0 = p.userData.z0 ?? p.position.z; p.position.z = p.userData.z0 + Math.sin(incl) * 0.05; });
  };
  g.userData.verCasco = (si) => piezasCasco.forEach((p) => { p.visible = si; });
  return g;
}
