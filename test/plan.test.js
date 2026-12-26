import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mejorOnce, sumaDelOnce } from '../src/dominio/once.js';
import { mejoresPlanes, pasosDelPlan, sinRecambio } from '../src/dominio/plan.js';
import { recomendarPuja, valorarPuja } from '../src/dominio/pujas.js';

const M = 1e6;
const jug = (id, position, puntos, value, mas = {}) => ({ id, name: id, position, puntos, value: value * M, ...mas });
/** Un portero, cuatro defensas, cuatro medios, dos delanteros y tres suplentes. */
const EQUIPO = [
  jug('Por', 1, 4, 5), jug('Def1', 2, 5, 12), jug('Def2', 2, 5, 9), jug('Def3', 2, 4, 6), jug('Def4', 2, 3, 3),
  jug('Med1', 3, 6, 15), jug('Med2', 3, 5, 10), jug('Med3', 3, 4, 8), jug('Med4', 3, 3, 4), jug('Del1', 4, 8, 25), jug('Del2', 4, 3, 4),
  jug('DefS', 2, 2, 8), jug('MedS', 3, 2, 10), jug('DelS', 4, 1, 2),
];
const puntosDe = (j) => j.puntos;
const ingresoDe = (j) => j.value * 0.95;
const c = (id, position, puntos, value, precio = value, via = 'clausula') => ({ jugador: jug(id, position, puntos, value), precio: precio * M, via });
const planes = (o) => mejoresPlanes({ plantilla: EQUIPO, puntosDe, ingresoDe, saldo: 5 * M, ...o });
const nombres = (l) => l.map((x) => (x.jugador || x).id).sort();

test('la suma del once es la del mejor once, también sin algunos', () => {
  const suma = sumaDelOnce(EQUIPO, puntosDe);
  assert.equal(suma(), mejorOnce(EQUIPO, puntosDe).total);
  for (const sin of [['Del1'], ['Def1', 'Def2'], ['Med1', 'DefS', 'Del2']]) {
    assert.equal(suma(sin), mejorOnce(EQUIPO.filter((j) => !sin.includes(j.id)), puntosDe).total, sin.join());
  }
  assert.equal(suma(['Por']), null, 'sin portero no hay once');
});

test('plan: dos fichajes juntos dan más que el mejor suelto, y se venden suplentes', () => {
  const [p] = planes({ candidatos: [c('Defensa', 2, 8, 10, 15), c('Medio', 3, 8, 10, 12), c('Suplente', 2, 2.5, 1)] });
  assert.deepEqual([nombres(p.fichajes), nombres(p.ventas)], [['Defensa', 'Medio'], ['Def3', 'DefS', 'MedS']]);
  // Los dos entran por quien hace 3 puntos; por Def3, que hace 4, juega Def4.
  assert.deepEqual([p.antes, p.neto], [50, 9]);
  assert.equal(p.precio, 27 * M);
  // De más por las cláusulas, 5 + 2; de menos por las ventas, el 5 % de 6 + 8 + 10.
  assert.equal(Math.round(p.pierde), 8_200_000);
});

test('plan: cada opción le cuesta bastante menos al club que la anterior', () => {
  const l = planes({ saldo: 60 * M, candidatos: [c('Caro', 3, 9, 20, 40), c('Normal', 3, 7, 15, 20), c('Barato', 3, 5, 6, 6)] });
  assert.ok(l.length >= 2);
  l.slice(1).forEach((p, i) => {
    assert.ok(p.pierde <= l[i].pierde * 0.7, 'pierde bastante menos');
    assert.ok(p.neto <= l[i].neto + 0.05, 'a cambio de puntos');
  });
});

test('plan: no propone lo que no mejora, lo que no se puede pagar ni vender a los intocables', () => {
  assert.deepEqual(planes({ candidatos: [c('Peor', 3, 2, 1), c('Imposible', 3, 12, 200)] }), []);
  assert.deepEqual(planes({ candidatos: [] }), []);
  assert.deepEqual(planes({ saldo: null, candidatos: [c('Bueno', 3, 9, 5)] }), []);
  assert.deepEqual(mejoresPlanes({ plantilla: EQUIPO.slice(1), candidatos: [c('Bueno', 3, 9, 1)], puntosDe, ingresoDe, saldo: 9 * M }), [], 'sin portero no hay once con el que comparar');
  const [p] = planes({ candidatos: [c('Defensa', 2, 8, 10, 15)], sePuede: (j) => !['DefS', 'MedS'].includes(j.id) });
  assert.ok(!nombres(p.ventas).some((n) => ['DefS', 'MedS'].includes(n)));
});

test('plan: sale lo mismo que probándolo todo', () => {
  let semilla = 11;
  const azar = (a, b) => { semilla = (semilla * 16807) % 2147483647; return a + (semilla / 2147483647) * (b - a); };
  function* grupos(l, max, desde = 0, g = []) { yield g; if (g.length < max) for (let i = desde; i < l.length; i++) yield* grupos(l, max, i + 1, [...g, l[i]]); }
  const suma = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const uno = (id, p) => { const puntos = azar(1, 6.5); return jug(id, p, puntos, Math.max(0.3, puntos * azar(0.8, 4))); };
  for (let caso = 0; caso < 6; caso++) {
    const plantilla = [1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4].map((p, i) => uno('J' + i, p));
    const candidatos = Array.from({ length: 6 }, (_, i) => { const jugador = uno('C' + i, 1 + Math.floor(azar(0, 4))); return { jugador, precio: Math.round(jugador.value * azar(1, 2.4)), via: 'clausula' }; });
    const saldo = azar(-5, 25) * M;
    const antes = mejorOnce(plantilla, puntosDe).total;
    let maximo = -Infinity;
    for (const g of grupos(candidatos, 3)) {
      const once = sumaDelOnce([...plantilla, ...g.map((x) => x.jugador)], puntosDe);
      for (const v of g.length ? grupos(plantilla, 3) : []) {
        if (saldo - suma(g, (x) => x.precio) + suma(v, ingresoDe) >= 0) maximo = Math.max(maximo, (once(v.map((j) => j.id)) ?? -Infinity) - antes);
      }
    }
    const [p] = mejoresPlanes({ plantilla, candidatos, puntosDe, ingresoDe, saldo });
    if (maximo < 0.3) { assert.equal(p, undefined); continue; }
    if (maximo < 0.35) continue; // en el límite, puede salir o no
    assert.ok(maximo - p.neto < 0.051, `caso ${caso}: ${p.neto.toFixed(2)} de ${maximo.toFixed(2)}`);
    assert.ok(saldo - p.precio + suma(p.ventas, ingresoDe) >= 0, 'no acaba en negativo');
  }
});

test('pasos del plan: qué pujas sobran, qué se paga ya y a quién quitar de la venta', () => {
  const [uno, dos, tres] = [c('Clausulado', 2, 8, 12, 20), c('Libre', 3, 7, 9, 10, 'mercado'), c('Estrella', 4, 12, 30, 45)];
  const plantilla = EQUIPO.map((j) => ({ ...j, enVenta: ['Def4', 'Med4', 'DelS'].includes(j.id) }));
  const vende = (...ids) => plantilla.filter((j) => ids.includes(j.id));
  const base = { saldo: 20 * M, margen: 0.25, plantilla, ingresoDe, limite: 3 };
  const importes = (l) => l.map((x) => x.jugador.id);

  // Con 20 M y una puja de 8 M por otro: no queda dinero para las dos cosas.
  let r = pasosDelPlan({ fichajes: [uno, { ...dos, propia: 10 * M }], ventas: vende('MedS', 'Def4'), precio: 30 * M }, {
    ...base, pujaMax: 32 * M, pujas: [{ jugador: dos.jugador, importe: 10 * M }, { jugador: jug('Otro', 4, 5, 8), importe: 8 * M }],
  });
  assert.deepEqual(importes(r.retirar), ['Otro'], 'la puja que está en el plan se queda');
  assert.deepEqual([importes(r.ahora), importes(r.luego)], [['Clausulado', 'Libre'], []]);
  assert.equal(Math.round(r.saldo), 2.35 * M);
  // MedS no cabe entre los tres en venta: hay que quitar a uno de los que no se venden.
  assert.deepEqual([r.quitar.cuantos, nombres(r.quitar.entre)], [1, ['DelS', 'Med4']]);

  // Si la otra puja cabe, no se toca, y se cuenta como gastada.
  r = pasosDelPlan({ fichajes: [uno], ventas: vende('Med1'), precio: 20 * M }, { ...base, pujaMax: 52 * M, pujas: [{ jugador: jug('Otro', 4, 5, 8), importe: 8 * M }] });
  assert.deepEqual([importes(r.retirar), importes(r.mantener), Math.round(r.saldo)], [[], ['Otro'], 6_250_000]);
  assert.equal(r.quitar.cuantos, 1);

  // Lo que hoy no llega, con lo que se cobre. Pagar una cláusula sube lo que se puede deber.
  r = pasosDelPlan({ fichajes: [uno, tres], ventas: vende('Del1', 'Med1', 'Def1'), precio: 65 * M }, { ...base, pujaMax: 47 * M, pujas: [] });
  assert.deepEqual([importes(r.ahora), importes(r.luego)], [['Estrella'], ['Clausulado']]);
  r = pasosDelPlan({ fichajes: [uno, tres], ventas: vende('Del1', 'Med1', 'Def1'), precio: 65 * M }, { ...base, pujaMax: 58 * M, pujas: [] });
  assert.deepEqual([importes(r.ahora), importes(r.luego)], [['Estrella', 'Clausulado'], []], '58 − 45 + 7,5 llega para los otros 20');
  r = pasosDelPlan({ fichajes: [uno, tres], ventas: [], precio: 65 * M }, { ...base, pujaMax: Infinity, margen: Infinity, pujas: [] });
  assert.equal(r.luego.length, 0, 'en una liga sin límite se paga todo');
});

test('puestos sin recambio: aquellos en los que perder a uno deja sin once', () => {
  assert.deepEqual(sinRecambio(EQUIPO), [1]);
  assert.deepEqual(sinRecambio([...EQUIPO, jug('Por2', 1, 3, 1)]), []);
  const justo = EQUIPO.filter((j) => !['DefS', 'MedS', 'DelS', 'Def4', 'Med4'].includes(j.id));
  assert.deepEqual(sinRecambio(justo), [], 'si ya no hay once, no se avisa de cada puesto');
  assert.deepEqual(sinRecambio(EQUIPO.filter((j) => !['DefS', 'Def4', 'DelS', 'Del2'].includes(j.id))), [], '3-5-1 no es un sistema: tampoco hay once');
  assert.deepEqual(sinRecambio(EQUIPO.filter((j) => !['DefS', 'DelS', 'Del2'].includes(j.id))), [1, 2, 3, 4], 'cuatro, cinco y uno: solo cabe el 4-5-1');
});

test('puja corta: por debajo de la que gana la mitad de las veces', () => {
  const muestra = Array.from({ length: 21 }, (_, i) => ({ valor: 10 * M, prima: 1 + i / 100, impulso: 0 }));
  const guia = recomendarPuja({ valor: 10 * M, impulso: 0, muestra });
  const corta = valorarPuja(10.4 * M, guia);
  assert.deepEqual([corta.corta, corta.gana, corta.mejor.importe, corta.mejor.cuota], [true, 24, 11.5 * M, 75]);
  assert.equal(valorarPuja(11 * M, guia).corta, false);
  // Si ningún rival puede pagar más, no hace falta subirla.
  const pobres = recomendarPuja({ valor: 10 * M, impulso: 0, muestra, rivales: [4 * M, 10.3 * M] });
  assert.equal(valorarPuja(10.4 * M, pobres).corta, false);
  assert.deepEqual([valorarPuja(10.1 * M, pobres).corta, pobres.recomendada.importe, pobres.recomendada.llegan], [true, 10.3 * M + 1, 0]);
  // Sin fichajes de la liga, con la referencia.
  const sin = valorarPuja(10 * M, recomendarPuja({ valor: 10 * M, impulso: 0, muestra: [] }));
  assert.deepEqual([sin.gana, sin.corta], [null, true]);
});
