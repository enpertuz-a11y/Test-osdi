/* Modelo de la rexis: un desgarro que avanza según cómo se tira del colgajo.
   Unidades: mm. El eje visual está en [0, 0]. Todas las funciones devuelven estado nuevo. */
(function (root) {
  const LOST_RADIUS = 3.75, WARN_RADIUS = 3.05, STEP = 0.04, MAX_SPEED = 9, JERK_SPEED = 5.5;
  const TURN = 2.4, RESCUE_SLACK = 0.35, RESCUE_OVD = 0.6, RESCUE_SPEED = 3, FLAP = 0.6, MIN_HOLD = 0.35, OPTIC = 3;
  const TARGET = 5.25, TOLERANCE = 0.3, REACHABLE = 4;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const turnTo = (from, to, limit) => {
    const a = clamp(Math.atan2(cross(from, to), dot(from, to)), -limit, limit), c = Math.cos(a), s = Math.sin(a);
    return [from[0] * c - from[1] * s, from[0] * s + from[1] * c];
  };

  /* Incisión con el quistótomo: corte radial y un colgajo inicial en el sentido elegido. */
  function openFlap(puncture, corner, dir) {
    const r = Math.hypot(...corner), a = Math.atan2(corner[1], corner[0]), n = Math.round(FLAP / STEP);
    const path = Array.from({ length: n + 1 }, (_, i) => { const b = a + dir * i * STEP / r; return [Math.cos(b) * r, Math.sin(b) * r]; });
    const tip = path[n], end = Math.atan2(tip[1], tip[0]);
    return { puncture, dir, path, tip, heading: [-Math.sin(end) * dir, Math.cos(end) * dir], swept: FLAP / r, status: 'tearing', rescues: 0, rescuing: false };
  }

  /* Longitud de colgajo entre la pinza y el punto de desgarro. */
  function grasp(s, index) {
    let length = Math.hypot(s.tip[0] - s.path[s.path.length - 1][0], s.tip[1] - s.path[s.path.length - 1][1]);
    for (let i = index + 1; i < s.path.length; i++) length += Math.hypot(s.path[i][0] - s.path[i - 1][0], s.path[i][1] - s.path[i - 1][1]);
    return { index, length: Math.max(MIN_HOLD, length) };
  }

  /* Punto del borde libre más cercano a `at`. Solo busca en el tramo reciente: al casi cerrar
     el círculo, el extremo viejo del colgajo queda encima y no debe tomarse por error. */
  function nearest(s, edge, at) {
    let best = edge.length - 1, travelled = 0;
    const gap = i => Math.hypot(edge[i][0] - at[0], edge[i][1] - at[1]);
    for (let i = edge.length - 2; i >= 0; i--) {
      travelled += Math.hypot(s.path[i][0] - s.path[i + 1][0], s.path[i][1] - s.path[i + 1][1]);
      if (travelled > REACHABLE) break;
      if (gap(i) < gap(best)) best = i;
    }
    return { index: best, gap: gap(best) };
  }

  /* Fuerza que empuja el desgarro hacia la periferia. */
  function outward(hold, { ovd, drift }, speed) {
    return drift * (0.2 + 0.22 * Math.max(0, hold.length - 0.5) + 1.1 * Math.max(0, 0.85 - ovd) + 0.12 * Math.max(0, speed - JERK_SPEED));
  }

  function pull(state, hold, at, env) {
    const toward = [at[0] - state.tip[0], at[1] - state.tip[1]], excess = Math.hypot(...toward) - hold.length;
    if (state.status !== 'tearing' || excess <= 0) return { state, hold, speed: 0 };
    const p = unit(toward), radial = unit(state.tip), back = dot(p, state.heading) < -0.2;
    const rescue = back && dot(p, radial) < -0.3 && excess > RESCUE_SLACK && env.ovd >= RESCUE_OVD && Math.hypot(...state.tip) > 2.6;
    if (back && !rescue) return { state, hold, speed: 0 };
    /* Tras un rescate, la tensión acumulada se libera poco a poco. */
    const speed = Math.min(state.rescuing ? RESCUE_SPEED : MAX_SPEED, excess / 2 / env.dt), distance = rescue ? Math.min(0.05, speed * env.dt) : speed * env.dt;
    const push = outward(hold, env, speed), count = Math.max(1, Math.ceil(distance / STEP));
    let s = rescue && !state.rescuing ? { ...state, rescues: state.rescues + 1 } : state, length = hold.length;
    const path = [...s.path];
    for (let i = 0; i < count && s.status === 'tearing'; i++) {
      const out = unit(s.tip), want = rescue ? unit([s.dir * -out[1] - out[0] * 1.3, s.dir * out[0] - out[1] * 1.3]) : unit([p[0] + out[0] * push, p[1] + out[1] * push]);
      const ds = distance / count, heading = turnTo(s.heading, want, rescue ? 0.6 : TURN * ds);
      const tip = [s.tip[0] + heading[0] * ds, s.tip[1] + heading[1] * ds];
      const swept = s.swept + s.dir * Math.atan2(cross(s.tip, tip), dot(s.tip, tip));
      const last = path[path.length - 1];
      if (Math.hypot(tip[0] - last[0], tip[1] - last[1]) >= STEP * 0.98) path.push(tip);
      const status = Math.hypot(...tip) > LOST_RADIUS ? 'lost' : swept >= Math.PI * 2 ? 'closed' : 'tearing';
      length += ds; s = { ...s, tip, heading, swept, status, rescuing: rescue || (state.rescuing && excess > 0.2) };
    }
    return { state: { ...s, path }, hold: { ...hold, length }, speed: distance / env.dt };
  }

  /* Matriz del colgajo doblado: refleja sobre la bisagra punción-desgarro y sigue a la pinza. */
  function foldMatrix(s, from, to) {
    const o = s.tip, u = unit([s.puncture[0] - o[0], s.puncture[1] - o[1]]), v = [-u[1], u[0]];
    let scale = -0.6, shear = 0;
    if (from && to) {
      const g = [from[0] - o[0], from[1] - o[1]], f = [to[0] - o[0], to[1] - o[1]], gn = dot(g, v);
      const safe = Math.abs(gn) < 0.15 ? 0.15 * (Math.sign(gn) || -s.dir) : gn;
      scale = clamp(dot(f, v) / safe, -1.1, -0.2); shear = clamp((dot(f, u) - dot(g, u)) / safe, -0.8, 0.8);
    }
    return q => { const d = [q[0] - o[0], q[1] - o[1]], n = dot(d, v), t = dot(d, u) + shear * n; return [o[0] + u[0] * t + v[0] * n * scale, o[1] + u[1] * t + v[1] * n * scale]; };
  }

  function measure(s) {
    const pts = s.path, n = pts.length;
    let area = 0, cx = 0, cy = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % n], c = cross(p, q); area += c / 2; cx += (p[0] + q[0]) * c / 6; cy += (p[1] + q[1]) * c / 6; });
    const center = Math.abs(area) > 0.01 ? [cx / area, cy / area] : [0, 0], radii = pts.map(p => Math.hypot(p[0] - center[0], p[1] - center[1]));
    const mean = radii.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(radii.reduce((a, r) => a + (r - mean) ** 2, 0) / n);
    const covered = pts.filter(p => Math.hypot(...p) < OPTIC - 0.1).length;
    return { diameter: 2 * Math.sqrt(Math.abs(area) / Math.PI), irregularity: sd / mean, decentration: Math.hypot(...center), coverage: covered / n, closure: Math.hypot(...pts[n - 1]) - Math.hypot(...pts[0]) };
  }

  function score(m, { jerks, excursions, status, progress = 1 }) {
    const parts = {
      size: Math.round(30 * (0.5 + 0.5 * m.coverage) * clamp(1 - (Math.abs(m.diameter - TARGET) - TOLERANCE) / 1.2, 0, 1)),
      round: Math.round(25 * clamp(1 - (m.irregularity - 0.03) / 0.14, 0, 1)),
      center: Math.round(15 * clamp(1 - (m.decentration - 0.15) / 0.8, 0, 1)),
      closure: Math.round(10 * clamp(1 - (m.closure < 0 ? -m.closure * 1.6 : m.closure) / 1.2 + 0.1, 0, 1)),
      control: Math.max(0, 20 - jerks * 3 - excursions * 6)
    };
    const sum = Object.values(parts).reduce((a, b) => a + b, 0);
    if (status === 'closed') return { total: sum, parts };
    const none = { size: 0, round: 0, center: 0, closure: 0 };
    const control = Math.round(parts.control * clamp(progress, 0, 1));
    return { total: control, parts: { ...parts, ...none, control } };
  }

  const fromCircle = ([x, y], r) => ({ path: Array.from({ length: 400 }, (_, i) => [x + Math.cos(i / 400 * 2 * Math.PI) * r, y + Math.sin(i / 400 * 2 * Math.PI) * r]) });
  const api = { openFlap, grasp, nearest, outward, pull, foldMatrix, measure, score, fromCircle, STEP, OPTIC, WARN_RADIUS, LOST_RADIUS, JERK_SPEED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : globalThis);
