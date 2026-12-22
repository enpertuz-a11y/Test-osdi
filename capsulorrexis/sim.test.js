const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('./sim.js');

const DT = 1 / 60;
/* Piloto: lleva la pinza por delante del desgarro. Si `correct`, corrige hacia dentro según el radio que ve. */
function pilot({ correct = true, target = 2.6, regrasp = 1.6, ovd = 1, drift = 1, speed = 2.5, maxSteps = 6000, dir = 1 } = {}) {
  let s = Sim.openFlap([0, 0], [0, -2.55], dir), hold = Sim.grasp(s, s.path.length - 4);
  for (let i = 0; i < maxSteps && s.status === 'tearing'; i++) {
    if (hold.length > regrasp) hold = Sim.grasp(s, s.path.length - 6);
    const h = s.heading, r = Math.hypot(...s.tip), inward = correct ? Math.max(-0.3, Math.min(2, 0.55 + (r - target) * 1.6)) : 0, n = [-s.tip[0] / r, -s.tip[1] / r];
    const want = hold.length + 2 * speed * DT, k = Math.hypot(h[0] + n[0] * inward, h[1] + n[1] * inward);
    const at = [0, 1].map(j => s.tip[j] + (h[j] + n[j] * inward) / k * want);
    ({ state: s, hold } = Sim.pull(s, hold, at, { ovd, drift, dt: DT }));
  }
  return s;
}

test('la pinza floja no desgarra', () => {
  const s = Sim.openFlap([0, 0], [0, -2.5], 1), hold = Sim.grasp(s, s.path.length - 1);
  assert.equal(Sim.pull(s, hold, s.tip, { ovd: 1, drift: 1, dt: DT }).state.path.length, s.path.length);
});
test('el estado anterior no se modifica al tirar', () => {
  const s = Sim.openFlap([0, 0], [0, -2.5], 1), n = s.path.length, hold = Sim.grasp(s, n - 1);
  Sim.pull(s, hold, [2, -2.5], { ovd: 1, drift: 1, dt: DT }); assert.equal(s.path.length, n);
});
test('tomar lejos del desgarro deja más colgajo suelto', () => {
  const s = Sim.openFlap([0, 0], [0, -2.5], 1);
  assert.ok(Sim.grasp(s, 0).length > Sim.grasp(s, s.path.length - 1).length);
});
test('el colgajo libre se mide por la longitud real del borde', () => {
  const s = pilot({ maxSteps: 60 }), a = s.path[10];
  let sum = 0; for (let i = 11; i < s.path.length; i++) sum += Math.hypot(s.path[i][0] - s.path[i - 1][0], s.path[i][1] - s.path[i - 1][1]);
  assert.ok(a && Math.abs(Sim.grasp(s, 10).length - sum) < 0.05);
});
test('casi al cerrar no se toma el extremo viejo del colgajo', () => {
  const path = Sim.fromCircle([0, 0], 2.6).path.slice(0, 385), s = { path, tip: path[384] };
  assert.ok(Sim.nearest(s, path, path[0]).index > 200);
});
for (const dir of [1, -1]) test(`una tracción corregida hacia dentro completa el círculo (sentido ${dir})`, () => {
  const s = pilot({ dir }), m = Sim.measure(s);
  assert.equal(s.status, 'closed');
  assert.ok(m.diameter > 4.7 && m.diameter < 5.8, `diámetro ${m.diameter}`);
});
test('sin corregir, el desgarro se va a la periferia', () => assert.equal(pilot({ correct: false }).status, 'lost'));
test('la cámara vacía y soltar tarde desvían más el desgarro', () => {
  const s = Sim.openFlap([0, 0], [0, -2.5], 1), near = { length: 0.5 }, far = { length: 2.5 };
  assert.ok(Sim.outward(near, { ovd: 0.3, drift: 1 }, 1) > Sim.outward(near, { ovd: 1, drift: 1 }, 1));
  assert.ok(Sim.outward(far, { ovd: 1, drift: 1 }, 1) > Sim.outward(near, { ovd: 1, drift: 1 }, 1));
  assert.ok(Sim.outward(near, { ovd: 1, drift: 1 }, 9) > Sim.outward(near, { ovd: 1, drift: 1 }, 1));
  assert.ok(s);
});
test('la maniobra de rescate gira el desgarro hacia el centro solo con la cámara llena', () => {
  const base = Sim.openFlap([0, 0], [0, -2.5], 1);
  const s = { ...base, tip: [0, -3.2], heading: [0.8, -0.6], path: [...base.path, [0, -3.2]] };
  const go = ovd => { let q = { state: s, hold: { length: 0.5 } }; for (let i = 0; i < 20; i++) q = Sim.pull(q.state, q.hold, [q.state.tip[0] - 1.1, q.state.tip[1] + 1.4], { ovd, drift: 1, dt: DT }); return q.state; };
  assert.ok(Math.hypot(...go(1).tip) < 3.15); assert.equal(go(1).rescues, 1);
  assert.ok(Sim.pull(s, { length: 0.5 }, [s.tip[0] - 1.1, s.tip[1] + 1.4], { ovd: 1, drift: 1, dt: DT }).speed < Sim.JERK_SPEED); assert.equal(go(0.3).rescues, 0);
});
test('un círculo perfecto de 5,25 mm obtiene la nota máxima', () => {
  const m = Sim.measure(Sim.fromCircle([0, 0], 2.625));
  assert.ok(Math.abs(m.diameter - 5.25) < 0.05 && m.irregularity < 0.02 && m.coverage === 1);
  assert.equal(Sim.score(m, { jerks: 0, excursions: 0, status: 'closed' }).total, 100);
});
test('la rexis perdida o incompleta no aprueba', () => {
  const m = Sim.measure(Sim.fromCircle([0, 0], 2.625));
  for (const status of ['lost', 'tearing']) assert.ok(Sim.score(m, { jerks: 0, excursions: 0, status }).total <= 30);
});
test('terminar sin avanzar no da puntos de control', () => {
  const m = Sim.measure(Sim.openFlap([0, 0], [0, -2.5], 1));
  assert.ok(Sim.score(m, { jerks: 0, excursions: 0, status: 'open', progress: 0.04 }).total <= 1);
});
test('pequeña, descentrada o irregular pierde puntos', () => {
  const ok = { jerks: 0, excursions: 0, status: 'closed' }, of = (c, r) => Sim.score(Sim.measure(Sim.fromCircle(c, r)), ok).total;
  assert.ok(of([0, 0], 1.8) < 75); assert.ok(of([0, 0], 2.95) < 85); assert.ok(of([0.8, 0], 2.6) < 90);
  assert.ok(Sim.measure(Sim.fromCircle([0.8, 0], 2.6)).coverage < 0.95);
});
