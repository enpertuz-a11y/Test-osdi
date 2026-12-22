/* Modelo de la cápsula posterior: malla elástica pretensada + reglas del disparo.
   Unidades: mm en el plano, micras en profundidad, mJ en energía.
   La malla se modifica en sitio a propósito: se actualiza varias veces por fotograma. */
(function (root) {
  const RIM = 3.7, PINNED = 3.45, SPACING = 0.17, OPTIC = 3, CENTRAL = 1.5;
  const PRETENSION = 0.8, CURL_MIN = 0.2, CURL_RATE = 0.985, SLACK = 0.95;
  const TOUGH_FROM = 2, TOUGHNESS = 1;
  const TEAR_STRAIN = 2.2, TEAR_STEPS = 24, BREAKDOWN = 0.8;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function createMesh() {
    const pos = [], pinned = [], ids = new Map(), tris = [];
    const rows = Math.ceil(RIM / (SPACING * 0.866));
    const cols = Math.ceil(RIM / SPACING) + 1;
    for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) {
      const x = (i + (j & 1 ? 0.5 : 0)) * SPACING, y = j * SPACING * 0.866;
      const r = Math.hypot(x, y);
      if (r > RIM) continue;
      ids.set(i + ',' + j, pinned.length); pos.push(x, y); pinned.push(r > PINNED);
    }
    for (const [key] of ids) {
      const [i, j] = key.split(',').map(Number), o = j & 1 ? 1 : 0;
      const at = (a, b) => ids.get(a + ',' + b);
      for (const t of [[at(i, j), at(i + 1, j), at(i + o, j + 1)], [at(i, j), at(i + o, j + 1), at(i + o - 1, j + 1)]])
        if (t.every(v => v !== undefined)) tris.push(t);
    }
    const edgeIds = new Map(), edges = [];
    const triEdges = tris.map((t, k) => [0, 1, 2].map(n => {
      const a = Math.min(t[n], t[(n + 1) % 3]), b = Math.max(t[n], t[(n + 1) % 3]), id = a + '-' + b;
      if (!edgeIds.has(id)) { edgeIds.set(id, edges.length); edges.push({ a, b, tris: [] }); }
      const e = edgeIds.get(id); edges[e].tris.push(k); return e;
    }));
    return {
      pos: Float32Array.from(pos), home: Float32Array.from(pos), pinned, tris, triEdges, edges,
      /* La periferia de la cápsula resiste más el desgarro que el centro. */
      tearLimit: Float32Array.from(edges, e => TEAR_STRAIN * (1 + Math.max(0, Math.hypot(pos[e.a * 2], pos[e.a * 2 + 1]) - TOUGH_FROM) * TOUGHNESS)),
      rest: new Float32Array(edges.length).fill(SPACING * PRETENSION),
      alive: new Uint8Array(tris.length).fill(1), force: new Float32Array(pos.length),
      tearing: 0, offOptic: 0, version: 0
    };
  }

  const area = (m, t, p = m.pos) => Math.abs((p[t[1] * 2] - p[t[0] * 2]) * (p[t[2] * 2 + 1] - p[t[0] * 2 + 1]) -
    (p[t[2] * 2] - p[t[0] * 2]) * (p[t[1] * 2 + 1] - p[t[0] * 2 + 1])) / 2;

  function kill(m, k) {
    if (!m.alive[k]) return;
    m.alive[k] = 0; m.version++;
    const [a, b, c] = m.tris[k], h = m.home;
    const x = (h[a * 2] + h[b * 2] + h[c * 2]) / 3, y = (h[a * 2 + 1] + h[b * 2 + 1] + h[c * 2 + 1]) / 3;
    if (Math.hypot(x, y) > OPTIC) m.offOptic++;
  }

  function cut(m, x, y, radius) {
    m.tris.forEach((t, k) => {
      const cx = (m.pos[t[0] * 2] + m.pos[t[1] * 2] + m.pos[t[2] * 2]) / 3;
      const cy = (m.pos[t[0] * 2 + 1] + m.pos[t[1] * 2 + 1] + m.pos[t[2] * 2 + 1]) / 3;
      if (m.alive[k] && Math.hypot(cx - x, cy - y) < radius) kill(m, k);
    });
    m.tearing = TEAR_STEPS;
  }

  /* Un paso de relajación. Devuelve el mayor desplazamiento para saber si ya reposa. */
  function step(m) {
    const { pos, force, edges, rest, alive } = m;
    force.fill(0);
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (!e.tris.some(k => alive[k])) continue;
      const a = e.a * 2, b = e.b * 2, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1];
      const len = Math.hypot(dx, dy) || 1e-6, f = (len - rest[i]) / len * 0.16;
      if (m.tearing > 0 && len / (SPACING * PRETENSION) > m.tearLimit[i]) e.tris.forEach(k => kill(m, k));
      force[a] += dx * f; force[a + 1] += dy * f; force[b] -= dx * f; force[b + 1] -= dy * f;
    }
    let moved = 0;
    for (let n = 0; n < m.pinned.length; n++) if (!m.pinned[n]) {
      pos[n * 2] += force[n * 2]; pos[n * 2 + 1] += force[n * 2 + 1];
      moved = Math.max(moved, Math.abs(force[n * 2]), Math.abs(force[n * 2 + 1]));
    }
    curlSlack(m);
    if (m.tearing > 0) m.tearing--;
    return moved;
  }

  /* Se enrolla solo el tejido flojo en todas direcciones: la punta de los colgajos,
     no el borde de un orificio, que sigue tenso a lo largo. */
  function curlSlack(m) {
    const len = e => Math.hypot(m.pos[e.a * 2] - m.pos[e.b * 2], m.pos[e.a * 2 + 1] - m.pos[e.b * 2 + 1]);
    m.triEdges.forEach((edges, k) => {
      if (!m.alive[k] || edges.some(e => len(m.edges[e]) > SPACING * SLACK)) return;
      for (const e of edges) m.rest[e] = Math.max(SPACING * CURL_MIN, m.rest[e] * CURL_RATE);
    });
  }

  /* Suelta los trozos que ya no están unidos a la periferia. */
  function releaseFragments(m) {
    const seen = new Uint8Array(m.tris.length), out = [];
    for (let s = 0; s < m.tris.length; s++) {
      if (!m.alive[s] || seen[s]) continue;
      const group = [s]; seen[s] = 1; let anchored = false;
      for (let q = 0; q < group.length; q++) {
        if (m.tris[group[q]].some(n => m.pinned[n])) anchored = true;
        for (const e of m.triEdges[group[q]]) for (const k of m.edges[e].tris)
          if (m.alive[k] && !seen[k]) { seen[k] = 1; group.push(k); }
      }
      if (anchored) continue;
      out.push({
        area: group.reduce((sum, k) => sum + area(m, m.tris[k], m.home), 0),
        polys: group.map(k => m.tris[k].map(n => [m.pos[n * 2], m.pos[n * 2 + 1]]))
      });
      group.forEach(k => { m.alive[k] = 0; });
      m.version++;
    }
    return out;
  }

  const inside = (p, t, x, y) => {
    const side = (a, b) => (p[b * 2] - p[a * 2]) * (y - p[a * 2 + 1]) - (p[b * 2 + 1] - p[a * 2 + 1]) * (x - p[a * 2]);
    const s = [side(t[0], t[1]), side(t[1], t[2]), side(t[2], t[0])];
    return s.every(v => v >= -1e-6) || s.every(v => v <= 1e-6);
  };

  /* Rejilla de ocupación: 1 donde todavía hay cápsula. */
  const CELL = 0.08, HALF = 45, SIZE = HALF * 2 + 1;
  function coverage(m) {
    const g = new Uint8Array(SIZE * SIZE), p = m.pos;
    const cell = v => clamp(Math.floor(v / CELL) + HALF, 0, SIZE - 1);
    m.tris.forEach((t, k) => {
      if (!m.alive[k]) return;
      const xs = t.map(n => p[n * 2]), ys = t.map(n => p[n * 2 + 1]);
      for (let j = cell(Math.min(...ys)); j <= Math.min(SIZE - 1, cell(Math.max(...ys)) + 1); j++)
        for (let i = cell(Math.min(...xs)); i <= Math.min(SIZE - 1, cell(Math.max(...xs)) + 1); i++)
          if (inside(p, t, (i - HALF) * CELL, (j - HALF) * CELL)) g[j * SIZE + i] = 1;
    });
    return g;
  }
  const covered = (g, x, y) => {
    const i = Math.round(x / CELL) + HALF, j = Math.round(y / CELL) + HALF;
    return i < 0 || j < 0 || i >= SIZE || j >= SIZE || g[j * SIZE + i] === 1;
  };
  function clearFraction(g, r) {
    let all = 0, clear = 0;
    for (let y = -r; y <= r; y += CELL) for (let x = -r; x <= r; x += CELL)
      if (x * x + y * y <= r * r) { all++; if (!covered(g, x, y)) clear++; }
    return clear / all;
  }
  /* Mayor círculo centrado en el eje visual que está libre al menos en un 95 %. */
  function openingDiameter(m, g = coverage(m)) {
    let best = 0;
    for (let r = 0.1; r <= 3.4; r += 0.05) if (clearFraction(g, r) >= 0.95) best = r;
    return best * 2;
  }

  /* d: micras entre el foco del láser y la cápsula (positivo = hacia vítreo). */
  function classifyShot({ d, gap, energy, iolFactor, threshold, hasCapsule, lens }) {
    if (energy < BREAKDOWN) return { kind: 'none', radius: 0, pit: false };
    const pit = d < 28 * energy * iolFactor - gap;
    if (!hasCapsule) return { kind: 'open', radius: 0, pit };
    if (d > 380) return { kind: 'vitreous', radius: 0, pit: false };
    const focus = d < 0 ? clamp(1 + d / 120, 0, 1) : clamp((380 - d) / 180, 0, 1);
    const power = energy * (lens ? 1.2 : 1) - threshold;
    if (focus <= 0) return { kind: 'iol', radius: 0, pit };
    if (power <= 0 || focus < 0.25) return { kind: 'weak', radius: 0, pit };
    return { kind: 'cut', radius: Math.min(0.42, 0.1 + 0.13 * Math.sqrt(power)) * (0.6 + 0.4 * focus), pit };
  }

  function score(s) {
    if (!s.shots || s.opening < 0.3) return { total: 0, parts: { opening: 0, lens: 0, energy: 0, aim: 0, clean: 0 } };
    /* Sin una apertura útil, la lente intacta o la poca energía no valen por sí solas. */
    const worth = clamp((s.opening - 0.3) / 2.2, 0, 1);
    const parts = {
      opening: Math.round(clamp((s.opening - 1.5) / 2, 0, 1) * 35 - (s.offOptic > 0 ? 10 : 0)),
      lens: Math.round(worth * Math.max(0, 25 - (s.pits - s.centralPits) * 4 - s.centralPits * 8)),
      energy: Math.round(worth * clamp((160 - s.energy) / 80, 0, 1) * 20),
      aim: Math.round(worth * s.useful / s.shots * 10),
      clean: Math.round(worth * Math.max(0, 10 - s.fragments * 5))
    };
    parts.opening = Math.max(0, parts.opening);
    return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
  }

  const api = { createMesh, cut, step, releaseFragments, coverage, covered, clearFraction, openingDiameter, classifyShot, score, OPTIC, CENTRAL, RIM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : globalThis);
