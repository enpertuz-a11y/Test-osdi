// Ejecutar con: node --test reloj/astro.test.js
const test = require('node:test');
const assert = require('node:assert');
const A = require('./astro.js');

const MIN = 60000;
const near = (got, iso, minutes) => {
  const diff = Math.abs(got - Date.parse(iso)) / MIN;
  assert.ok(diff <= minutes, `${new Date(got).toISOString()} está a ${diff.toFixed(1)} min de ${iso}`);
};
const from = iso => Date.parse(iso);

test('encuentra la luna llena del 24 de diciembre de 2026', () => {
  near(A.nextPhase(from('2026-12-20T00:00Z'), 180), '2026-12-24T01:28Z', 4);
});
test('encuentra la luna nueva del eclipse del 12 de agosto de 2026', () => {
  near(A.nextPhase(from('2026-08-01T00:00Z'), 0), '2026-08-12T17:37Z', 4);
});
test('prevPhase devuelve la luna nueva anterior', () => {
  near(A.prevPhase(from('2026-08-20T00:00Z'), 0), '2026-08-12T17:37Z', 4);
});
test('encuentra equinoccio y solsticio', () => {
  near(A.nextSeason(from('2026-03-01T00:00Z')).at, '2026-03-20T14:46Z', 4);
  const winter = A.nextSeason(from('2026-12-01T00:00Z'));
  near(winter.at, '2026-12-21T20:50Z', 4);
  assert.equal(winter.angle, 270);
});
test('la luna llena está iluminada casi por completo y la nueva casi nada', () => {
  assert.ok(A.moon(from('2026-12-24T01:28Z')).illum > 0.99);
  assert.ok(A.moon(from('2026-08-12T17:37Z')).illum < 0.01);
});
test('reproduce el ejemplo 47.a de Meeus para la distancia lunar', () => {
  const m = A.moon(from('1992-04-12T00:00Z') - 59000);
  assert.ok(Math.abs(m.dist - 368409.7) < 150, String(m.dist));
  assert.ok(Math.abs(m.lon - 133.1626) < 0.03, String(m.lon));
});
test('salida y puesta del sol en Greenwich en el equinoccio', () => {
  const s = A.sunDay(from('2026-03-20T00:00Z'), from('2026-03-21T00:00Z'), 51.48, 0);
  near(s.rise, '2026-03-20T06:03Z', 4);
  near(s.set, '2026-03-20T18:14Z', 4);
});
test('sin salida ni puesta en la noche polar', () => {
  const s = A.sunDay(from('2026-12-21T00:00Z'), from('2026-12-22T00:00Z'), 78.2, 15.6);
  assert.equal(s.rise, null);
  assert.equal(s.set, null);
  assert.equal(s.alwaysUp, false);
});
test('ecuación del tiempo: máximo de noviembre y mínimo de febrero', () => {
  assert.ok(Math.abs(A.equationOfTime(from('2026-11-03T12:00Z')) - 16.4) < 0.3);
  assert.ok(Math.abs(A.equationOfTime(from('2026-02-11T12:00Z')) + 14.2) < 0.3);
});
test('semana ISO en los cambios de año', () => {
  assert.deepEqual(A.isoWeek(2027, 1, 1), { year: 2026, week: 53 });
  assert.deepEqual(A.isoWeek(2024, 12, 30), { year: 2025, week: 1 });
});
test('nombre de fase', () => {
  assert.equal(A.phaseName(359), 'Luna nueva');
  assert.equal(A.phaseName(45), 'Luna creciente');
  assert.equal(A.phaseName(180), 'Luna llena');
  assert.equal(A.phaseName(225), 'Gibosa menguante');
});
