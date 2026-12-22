const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('./sim.js');

const base = { d: 120, gap: 80, energy: 1.5, iolFactor: 1, threshold: 0.8, hasCapsule: true, lens: false };
const shot = over => Sim.classifyShot({ ...base, ...over });
const settle = (mesh, n = 400) => { for (let i = 0; i < n; i++) Sim.step(mesh); };
const cutLine = (mesh, points, radius = 0.17) => points.forEach(([x, y]) => { Sim.cut(mesh, x, y, radius); settle(mesh, 40); });
const range = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);

test('un disparo bien enfocado corta la cápsula sin marcar la LIO', () => {
  const r = shot({});
  assert.equal(r.kind, 'cut'); assert.equal(r.pit, false); assert.ok(r.radius > 0.1);
});
test('un foco anterior marca la LIO', () => assert.equal(shot({ d: -200 }).pit, true));
test('un foco muy posterior cae en vítreo y no corta', () => {
  const r = shot({ d: 600 }); assert.equal(r.kind, 'vitreous'); assert.equal(r.radius, 0);
});
test('por debajo del umbral no hay ruptura óptica', () => assert.equal(shot({ energy: 0.6 }).kind, 'none'));
test('la fibrosis necesita más energía que las perlas', () => {
  assert.equal(shot({ threshold: 1.9 }).kind, 'weak');
  assert.equal(shot({ threshold: 1.9, energy: 2.6 }).kind, 'cut');
});
test('más energía con la cápsula pegada a la LIO aumenta el riesgo de marca', () => {
  const close = { gap: 10, iolFactor: 1.4, d: 100 };
  assert.equal(shot({ ...close, energy: 1.5 }).pit, false);
  assert.equal(shot({ ...close, energy: 4 }).pit, true);
});
test('disparar donde ya está abierto no corta', () => assert.equal(shot({ hasCapsule: false }).kind, 'open'));

test('la cápsula intacta no se mueve ni se rompe', () => {
  const m = Sim.createMesh(); const p0 = Float32Array.from(m.pos); settle(m, 100);
  assert.ok(m.alive.every(Boolean));
  assert.ok(m.pos.every((v, i) => Math.abs(v - p0[i]) < 0.03));
  assert.equal(Sim.openingDiameter(m), 0);
});
test('un solo disparo abre un orificio pequeño', () => {
  const m = Sim.createMesh(); cutLine(m, [[0, 0]]); settle(m);
  const d = Sim.openingDiameter(m); assert.ok(d > 0.3 && d < 1.6, `diámetro ${d}`);
});
test('la cruz abre un eje visual útil con los colgajos retraídos', () => {
  const m = Sim.createMesh();
  cutLine(m, range(-1.9, 1.9, 0.27).map(y => [0, y]));
  cutLine(m, range(-1.9, 1.9, 0.27).filter(x => Math.abs(x) > 0.3).map(x => [x, 0]));
  settle(m); const d = Sim.openingDiameter(m);
  assert.ok(d >= 3 && d <= 5.2, `diámetro ${d}`);
  assert.ok(m.offOptic === 0);
});
test('la apertura en cruz se mantiene estable y no suelta fragmentos con el tiempo', () => {
  const m = Sim.createMesh();
  cutLine(m, range(-1.9, 1.9, 0.27).map(y => [0, y]), 0.21);
  cutLine(m, range(-1.9, 1.9, 0.27).filter(x => Math.abs(x) > 0.3).map(x => [x, 0]), 0.21);
  settle(m, 600); const early = Sim.openingDiameter(m); settle(m, 1200);
  assert.ok(Math.abs(Sim.openingDiameter(m) - early) < 0.3);
  assert.equal(m.offOptic, 0);
  assert.equal(Sim.releaseFragments(m).filter(f => f.area > 0.3).length, 0);
});
test('un corte circular completo libera un fragmento', () => {
  const m = Sim.createMesh();
  cutLine(m, range(0, 6.2, 0.13).map(a => [1.7 * Math.cos(a), 1.7 * Math.sin(a)]));
  assert.ok(Sim.releaseFragments(m).some(f => f.area > 0.3));
});
test('la puntuación premia la técnica limpia y castiga las marcas centrales', () => {
  const clean = { opening: 4, pits: 0, centralPits: 0, energy: 40, shots: 20, useful: 19, fragments: 0, offOptic: 0 };
  const good = Sim.score(clean).total;
  assert.ok(good >= 95);
  assert.ok(Sim.score({ ...clean, pits: 3, centralPits: 3 }).total < good - 15);
  assert.ok(Sim.score({ ...clean, opening: 0.4, shots: 2, useful: 2, energy: 3 }).total < 20);
  assert.ok(Sim.score({ ...clean, opening: 0, energy: 0, shots: 0, useful: 0 }).total === 0);
});
