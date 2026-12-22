// Utilidades puras: todo cuadro depende solo de t.
const W = 1080, H = 1920;
const COL = { bg: '#091246', deep: '#050A2C', cell: '#2B49CF', line: '#A9BBFF', ink: '#F3F6FF',
  stain: '#C9FF35', acid: '#FF8055', water: '#BCE8FF', blood: '#E4474F', uv: '#B59BFF' };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, p) => a + (b - a) * p;
const ease = p => { p = clamp(p); return p * p * (3 - 2 * p); };
const out = p => 1 - Math.pow(1 - clamp(p), 4);
const ramp = (t, a, b) => ease((t - a) / (b - a));
const rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = x => { const i = Math.floor(x), f = ease(x - i); return mix(rnd(i), rnd(i + 1), f) * 2 - 1; };
// claves [[t, v], ...] con suavizado entre cada par
const keys = (t, ks) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) return mix(ks[i - 1][1], ks[i][1], ease((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  return ks[ks.length - 1][1];
};
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${clamp(a)})`; };
const setFont = (g, size, weight = 700, stretch = 'normal') => { g.font = `${weight} ${size}px Archivo`; g.fontStretch = stretch; };
// texto que entra subiendo tras una máscara
function rise(g, txt, x, y, size, p, { color = COL.ink, weight = 800, stretch = 'condensed', align = 'left', alpha = 1 } = {}) {
  if (p <= 0 || alpha <= 0) return;
  g.save(); g.beginPath(); g.rect(-50, y - size * 0.95, W + 100, size * 1.25); g.clip();
  setFont(g, size, weight, stretch); g.textAlign = align; g.fillStyle = rgba(color, alpha);
  g.fillText(txt, x, y + (1 - out(p)) * size * 1.2); g.restore();
}
