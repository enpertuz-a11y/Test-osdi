const test = require('node:test');
const assert = require('node:assert/strict');
const { CASOS, DX, TX, PREGUNTAS, PRUEBAS, MIN_TOTAL } = require('../js/casos.js');
const R = require('../js/reglas.js');
const caso = id => CASOS.find(c => c.id === id);
const jugada = (extra = {}) => ({ hechas: [], hallados: [], dx: 'fil', tx: 'nata', p: 100, ...extra });

test('un caso perfecto suma 100 en todos los casos', () => {
  for (const c of CASOS) {
    const vistos = c.clave.map(k => k.split('|')[0]);
    const r = jugada({ hechas: vistos, dx: c.dx, tx: c.tx[0], p: R.esHongo(c.dx) ? 100 : 0 });
    assert.equal(R.puntuar(c, r).total, 100, c.id);
  }
});
test('las pistas clave de cada caso caben en el tiempo disponible', () => {
  for (const c of CASOS) {
    const accion = c.clave.map(k => k.split('|')[0]).filter(k => k in PREGUNTAS || k in PRUEBAS);
    assert.ok(R.restante(accion) >= 0, c.id);
  }
});
test('no se pueden hacer todas las pruebas', () => {
  assert.ok(R.restante([...Object.keys(PREGUNTAS), ...Object.keys(PRUEBAS)]) < 0);
  assert.equal(R.restante([]), MIN_TOTAL);
});
test('puede() rechaza lo repetido y lo que no cabe', () => {
  assert.equal(R.puede(['koh'], 'koh'), false);
  assert.equal(R.puede(['ivcm', 'pcr', 'koh'], 'gram'), true);
  assert.equal(R.puede(['ivcm', 'pcr', 'koh', 'sens'], 'gram'), false);
});
test('confundir levadura con filamentoso da la mitad; con bacteria, nada', () => {
  assert.equal(R.puntuar(caso('candida'), jugada({ dx: 'fil' })).partes.dx, 20);
  assert.equal(R.puntuar(caso('candida'), jugada({ dx: 'bac' })).partes.dx, 0);
  assert.equal(R.puntuar(caso('nocardia'), jugada({ dx: 'fil' })).partes.dx, 0);
});
test('voriconazol solo da medio punto de tratamiento en un hongo', () => {
  assert.equal(R.puntuar(caso('fusarium'), jugada({ tx: 'vori' })).partes.tx, 10);
});
test('la probabilidad premia la calibración', () => {
  const p = v => R.puntuar(caso('pseudomonas'), jugada({ p: v })).partes.prob;
  assert.deepEqual([p(0), p(50), p(100)], [20, 15, 0]);
});
test('el corticoide resta y el total nunca es negativo', () => {
  const r = R.puntuar(caso('herpes'), jugada({ dx: 'bac', tx: 'cort' }));
  assert.equal(r.castigo, 20);
  assert.equal(r.total, 0);
});
test('media de una lista vacía es null', () => {
  assert.equal(R.media([]), null);
  assert.equal(R.media([10, 21]), 16);
});
test('los datos de los casos son coherentes', () => {
  assert.equal(new Set(CASOS.map(c => c.id)).size, CASOS.length);
  for (const c of CASOS) {
    assert.ok(c.dx in DX);
    [...c.tx, ...c.medio].forEach(t => assert.ok(t in TX));
    assert.deepEqual(Object.keys(c.r), Object.keys(PREGUNTAS));
    assert.deepEqual(Object.keys(c.p).sort(), Object.keys(PRUEBAS).sort());
    const ids = [...Object.keys(PREGUNTAS), ...Object.keys(PRUEBAS), ...c.h.map(h => h.id)];
    assert.equal(new Set(ids).size, ids.length, c.id);
    c.clave.flatMap(k => k.split('|')).forEach(k => assert.ok(ids.includes(k), `${c.id}: ${k}`));
    c.h.forEach(h => assert.ok(h.x > 200 && h.x < 440, `${c.id}: ${h.id}`));
  }
});
