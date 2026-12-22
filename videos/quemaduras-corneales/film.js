// "El descenso": línea de tiempo atada a la narración (audio/tiempos.json).
const cv = document.getElementById('c'), g = cv.getContext('2d');
let TM, SC = {}, CAP = [];
const L = (id, i, p = 0) => mix(SC[id].lines[i].a, SC[id].lines[i].b, p);

const MAXC = 62; // caracteres por subtítulo (dos renglones)
function captions(lines) {
  const caps = [], WEAK = /^(el|la|los|las|un|una|de|del|en|y|o|a|al|que|su|sus|tu|lo|se|sin|con|por|más|ni|es|va|pero|entre|si|tan|casi)$/i;
  const cut = s => { // corte más equilibrado que prefiere puntuación y evita palabras débiles
    const w = s.split(' '); let best = 1, cost = 1e9;
    for (let i = 1; i < w.length; i++) { const l = w.slice(0, i).join(' ').length, c = Math.abs(l - s.length / 2) - (/[,.:?]$/.test(w[i - 1]) ? 14 : 0) + (WEAK.test(w[i - 1]) ? 14 : 0); if (c < cost) { cost = c; best = i; } }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  };
  const split = s => s.length <= MAXC ? [s] : cut(s).flatMap(split);
  for (const l of lines) {
    const parts = split(l.text), tot = parts.join('').length; let c = 0;
    parts.forEach((p, i) => { const a = mix(l.a, l.b, c / tot); c += p.length; caps.push({ rows: p.length > 31 ? cut(p) : [p], a: a - .05, b: mix(l.a, l.b, c / tot) + (i === parts.length - 1 ? .28 : -.05) }); });
  }
  return caps;
}
function drawCaption(t) {
  const c = CAP.find(c => t >= c.a && t < c.b); if (!c) return;
  setFont(g, 58, 700, 'semi-condensed'); g.textAlign = 'center';
  const y = 1640, h = 74, mw = Math.max(...c.rows.map(r => g.measureText(r).width)), k = Math.min(1, 940 / mw);
  if (k < 1) setFont(g, Math.floor(58 * k), 700, 'semi-condensed');
  const w = Math.min(mw, 940);
  g.fillStyle = rgba(COL.deep, .85); g.beginPath(); g.roundRect(540 - w / 2 - 34, y - 68, w + 68, c.rows.length * h + 30, 22); g.fill();
  g.fillStyle = COL.ink; c.rows.forEach((r, i) => g.fillText(r, 540, y + i * h));
}
const vis = (t, a, b, d = .35) => clamp((t - a) / .5) * (t < b ? 1 : 0) && Math.min((t - a) / .5, 1) * clamp((b - t) / d);

function cutScene(t) {
  const land = L('epitelio', 0) - .15, back = SC.rebobina.t, land2 = L('agua', 0, .55), wet = L('agua', 0, .8), ac = SC.acido;
  const s = { camX: 0, camY: 0, F: 0, dropY: 0, dropR: 0, water: 0, acidY: null, crust: 0, rays: 0, scatter: 0, stain: 1 };
  if (t < back) {
    s.dropY = t < land ? keys(t, [[0, -2100], [L('gancho', 1, 1), -900], [L('superficie', 2, 1), -430], [land, -30]]) :
      keys(t, [[land, -30], [L('epitelio', 1), 420], [L('epitelio', 2, 1), 1330], [ac.end, 1400], [L('estroma', 0, .4), 1900], [L('estroma', 1, 1), 2500], [L('estroma', 2, 1), 4300], [L('endotelio', 0, .9), 4680], [L('endotelio', 1, 1), 5500]]);
    s.F = t < land ? 0 : s.dropY + 60;
    s.dropR = t < land ? mix(190, 170, ramp(t, 0, land)) : keys(t, [[land, 170], [land + 1.2, 110], [SC.endotelio.t, 90], [SC.endotelio.end, 70]]);
    const pan = ramp(t, ac.t - .5, ac.t + .7) - ramp(t, ac.end - .1, ac.end + .9);
    s.camX = 1100 * pan;
    const followY = t < land ? s.dropY + mix(0, 260, ramp(t, 5, 8)) : s.dropY + mix(260, 0, ramp(t, land, land + 2));
    s.camY = mix(followY, 180, pan);
    if (t > ac.t - .6 && t < ac.end + 1) { const hit = L('acido', 0, .3); s.acidY = keys(t, [[ac.t - .6, -800], [hit, -20], [ac.end, 90]]); s.acidR = mix(130, 80, ramp(t, hit, hit + 2)); s.crust = ramp(t, hit, L('acido', 0, .75)); }
    s.rays = ramp(t, L('estroma', 1, .3), L('estroma', 1, .9)) * (1 - ramp(t, SC.endotelio.t - .6, SC.endotelio.t));
    s.scatter = ramp(t, L('estroma', 2, .45), L('estroma', 2, .85));
  } else {
    const p = ramp(t, back + .1, SC.agua.t - .1), endY = 5500;
    if (t < SC.agua.t) { s.dropY = mix(endY, -900, p); s.camY = s.dropY; s.F = Math.max(0, s.dropY + 60); s.dropR = mix(70, 170, p); }
    else {
      s.dropY = keys(t, [[SC.agua.t, -900], [land2, -30], [land2 + .8, 130]]);
      s.water = ramp(t, wet, wet + .7);
      s.dropX = 1100 * Math.pow(ramp(t, wet + .2, wet + 1.9), 2); s.dropR = 170 * (1 - ramp(t, wet + .8, wet + 1.9)) * mix(1, .7, ramp(t, land2, land2 + .8));
      s.F = keys(t, [[land2, 0], [wet + .6, 430], [L('agua', 2), 400]]); s.stain = 1 - .75 * ramp(t, wet + 1, L('agua', 4, 1));
      s.camY = keys(t, [[SC.agua.t, -900], [land2, -120], [wet + 1, -60]]);
      const n = L('agua', 3); if (t > n && t < n + 3.2) { s.acidY = keys(t, [[n, -760], [n + 1.6, -330], [n + 2.8, -120]]); s.acidX = -1100 - 330 + 1500 * Math.pow(ramp(t, n + 1.5, n + 3.1), 2) * 1; s.acidR = 95; }
    }
  }
  drawCut(g, t, s);
  if (t > back && t < SC.agua.t) { // rebobinado
    const a = ease((t - back) / .3) * clamp((SC.agua.t - t) / .3); g.fillStyle = rgba(COL.ink, .95 * a);
    for (const x of [400, 560]) { g.beginPath(); g.moveTo(x + 130, 1140); g.lineTo(x, 1230); g.lineTo(x + 130, 1320); g.fill(); }
  }
  gauge(g, s.camX > 550 ? 430 * s.crust : t > SC.agua.t && s.F > 0 ? s.F : s.dropY, ramp(t, L('superficie', 0), L('superficie', 0) + .5));
  overlaysCut(t);
}
function overlaysCut(t) {
  const sh = g.createLinearGradient(0, 980, 0, 1300); sh.addColorStop(0, rgba(COL.deep, 0)); sh.addColorStop(1, rgba(COL.deep, 1)); // velo para leer sobre el tejido
  const on = [[L('superficie', 1, .08), SC.epitelio.t - .2], [L('epitelio', 1, .1), L('epitelio', 2, 1) + .2], [L('acido', 0, .05), SC.acido.end], [L('endotelio', 1, .5), SC.endotelio.end + .3], [L('agua', 1), SC.grados.t - .5]];
  const al = Math.max(...on.map(([x, y]) => vis(t, x, y))); if (al > 0) { g.save(); g.globalAlpha = .74 * al; g.fillStyle = sh; g.fillRect(0, 980, W, H - 980); g.restore(); }
  const a = (x, y) => vis(t, x, y);
  let q = L('superficie', 1, .08), e = L('superficie', 2) - .1, v = a(q, e);
  if (v > 0) { rise(g, 'Álcali', 64, 1220, 210, (t - q) / .6, { color: COL.stain, alpha: v }); [['cal', .42], ['amoníaco', .55], ['destapacaños', .78]].forEach(([w, p], i) => rise(g, w, 64, 1320 + i * 78, 72, (t - L('superficie', 1, p)) / .5, { weight: 600, alpha: v })); }
  q = L('superficie', 2); e = SC.epitelio.t - .2; v = a(q, e);
  if (v > 0) { rise(g, '2 de cada 3', 64, 1290, 210, (t - q) / .6, { color: COL.stain, alpha: v }); rise(g, 'quemaduras químicas', 64, 1390, 84, (t - q - .25) / .6, { weight: 600, alpha: v }); }
  q = L('acido', 0, .05); e = SC.acido.end; v = a(q, e);
  if (v > 0) { rise(g, 'Ácido', 64, 1330, 210, (t - q) / .6, { color: COL.acid, alpha: v }); rise(g, 'Coagula y se frena', 64, 1430, 84, (t - L('acido', 0, .4)) / .6, { weight: 600, alpha: v }); }
  q = L('epitelio', 1, .1); e = L('epitelio', 2, 1) + .2; v = a(q, e);
  if (v > 0) rise(g, 'Saponificación', 64, 1430, 130, (t - q) / .6, { color: COL.stain, alpha: v });
  q = L('endotelio', 1, .5); e = SC.endotelio.end + .3; v = a(q, e);
  if (v > 0) rise(g, 'Riesgo: glaucoma', 64, 1430, 130, (t - q) / .6, { color: COL.stain, alpha: v });
  q = L('agua', 1); e = L('agua', 2) - .1; v = a(q, e); if (v > 0) rise(g, 'Agua ya', 64, 1430, 230, (t - q) / .5, { alpha: v });
  q = L('agua', 2, .45); e = L('agua', 3) - .1; v = a(q, e);
  if (v > 0) { const m = Math.round(20 * ramp(t, q, L('agua', 2, .95))); rise(g, `${m} min`, 64, 1430, 260, (t - q) / .5, { alpha: v }); }
  q = L('agua', 3, .1); e = L('agua', 4) - .1; v = a(q, e); if (v > 0) rise(g, 'Sin antídotos', 64, 1430, 170, (t - q) / .5, { alpha: v });
  q = L('agua', 4, .3); e = SC.grados.t - .5; v = a(q, e);
  if (v > 0) { // tira de pH
    const cols = ['#E4474F', '#F0703F', '#F5A53A', '#F3D341', '#A9D94B', '#4FB87A', '#2F8FB5', '#3F63C9', '#5A45B5', '#4B2A8C'], x0 = 64, w = 95; g.save(); g.globalAlpha = v;
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(x0 + i * w, 1370, w - 6, 100); }); const ph = mix(13, 7.4, ramp(t, L('agua', 4, .4), L('agua', 4, .95))), x = x0 + ph / 14 * w * 10;
    g.fillStyle = COL.ink; g.beginPath(); g.moveTo(x, 1362); g.lineTo(x - 26, 1318); g.lineTo(x + 26, 1318); g.fill(); setFont(g, 130, 800, 'condensed'); g.textAlign = 'center'; g.fillText('pH ' + ph.toFixed(1).replace('.', ','), clamp(x, 230, 830), 1290); g.restore();
  }
}

function eyeScene(t) {
  const G = SC.grados, Tt = SC.tratamiento, U = SC.luz, C = SC.cierre;
  const s = { y: 760, k: 1, open: 1, isch: 0, haze: 0, defect: 0, stem: 0, ring: 0, membrane: 0, graft: 0, clock: -1, dots: 0, uv: 0, uvA: 0, goggles: 0, wash: 0, red: .6 };
  const blinkAt = (b, d = .16) => { s.open = Math.min(s.open, clamp(Math.abs(t - b) / d, .02, 1)); };
  if (t < U.t - .4) {
    s.ring = ramp(t, L('grados', 0, .6), L('grados', 0, .95)) * (1 - .6 * ramp(t, Tt.t, Tt.t + 1));
    s.isch = keys(t, [[L('grados', 2, .05), 0], [L('grados', 2, .6), .22], [L('grados', 3), .22], [L('grados', 3, .65), .64], [Tt.t, .64], [L('tratamiento', 2), .3]]);
    s.haze = keys(t, [[L('grados', 2), .06], [L('grados', 2, .6), .22], [L('grados', 3), .22], [L('grados', 3, .8), .88], [Tt.t, .88], [L('tratamiento', 1, 1), .5], [L('tratamiento', 3), .5], [L('tratamiento', 3, .95), .04]]);
    s.stem = ramp(t, L('grados', 1), L('grados', 1, .3)) * (1 - ramp(t, L('grados', 2), L('grados', 2, .3))) + ramp(t, Tt.t, Tt.t + .8) * (1 - ramp(t, L('tratamiento', 2) - .4, L('tratamiento', 2)));
    s.defect = keys(t, [[Tt.t - .4, 0], [Tt.t + .4, .8], [L('tratamiento', 1, 1), .22], [L('tratamiento', 2, .8), 0]]);
    s.membrane = ramp(t, L('tratamiento', 2, .2), L('tratamiento', 2, .75)); if (t > L('tratamiento', 3) - .1) s.membrane *= 1 - ramp(t, L('tratamiento', 3) - .1, L('tratamiento', 3, .4));
    s.graft = clamp((t - L('tratamiento', 3, .45)) / 1.6);
  } else if (t < C.t - .4) {
    s.uv = ramp(t, L('luz', 0, .55), L('luz', 1, .25)); s.uvA = 1 - ramp(t, L('luz', 2) - .4, L('luz', 2) + .2);
    s.clock = t > L('luz', 2) - .2 ? keys(t, [[L('luz', 2), 0], [L('luz', 2, .62), .5], [L('luz', 2, 1), .999]]) : -1; if (t > L('luz', 3)) s.clock = -1;
    s.dots = ramp(t, L('luz', 2, .6), L('luz', 2, 1)) * (1 - ramp(t, L('luz', 3, .2), L('luz', 3, 1)));
    s.red = .5 + .4 * s.dots; blinkAt(L('luz', 3) - .1); blinkAt(L('luz', 2, .8)); 
  } else {
    s.y = 520; s.k = .82; s.red = .4;
    s.goggles = clamp((t - L('cierre', 1)) / .5); s.gogA = 1;
    s.wash = 0; if (t > L('cierre', 2) - .1) { s.gogA = 1 - ramp(t, L('cierre', 2) - .1, L('cierre', 2) + .2); s.wash = ramp(t, L('cierre', 2), L('cierre', 2) + .3) * (1 - ramp(t, L('cierre', 3) - .1, L('cierre', 3) + .4)); }
    if (s.gogA <= 0) s.goggles = 0; blinkAt(C.t + .5); blinkAt(L('cierre', 3, 1) + 1.1);
  }
  for (const c of [U.t - .4, C.t - .4]) blinkAt(c, .22); // el parpadeo hace el corte
  drawEye(g, t, s); overlaysEye(t);
}
function overlaysEye(t) {
  const tag = (big, small, q, e, col = COL.ink, size = 210) => { const v = vis(t, q, e); if (v <= 0) return; rise(g, big, 64, 1340, size, (t - q) / .55, { color: col, alpha: v }); if (small) rise(g, small, 64, 1440, 84, (t - q - .2) / .55, { weight: 600, alpha: v }); };
  tag('Limbo', 'el borde de la córnea', L('grados', 0, .55), L('grados', 1) - .1);
  tag('Células madre', 'migran hacia el centro', L('grados', 1), L('grados', 2) - .1, COL.ink, 160);
  tag('Grados I y II', 'pronóstico bueno', L('grados', 2, .05), L('grados', 3) - .1, COL.stain, 170);
  const m = L('grados', 3, .42); tag('Grado III', 'pronóstico reservado', L('grados', 3, .02), m, COL.ink, 190);
  tag('Grado IV', 'pronóstico malo', m + .05, SC.tratamiento.t - .3, COL.acid, 210);
  const T1 = 'tratamiento', v = vis(t, L(T1, 1), L(T1, 2) - .1);
  if (v > 0) [['Lágrimas artificiales', .02], ['Antibiótico', .16], ['Corticoides', .33], ['Vitamina C', .55], ['Doxiciclina', .66]].forEach(([w, p], i) => rise(g, w, 64, 1165 + i * 84, 84, (t - L(T1, 1, p)) / .45, { alpha: v, weight: 700 }));
  tag('Membrana', 'amniótica, en casos graves', L(T1, 2, .35), L(T1, 3) - .1, COL.ink, 190);
  tag('Trasplante', 'de células madre o de córnea', L(T1, 3, .5), SC.luz.t - .4, COL.ink, 200);
  tag('Ultravioleta', 'soldadura, nieve, lámparas', L('luz', 0, .6), L('luz', 2) - .2, COL.uv, 180);
  tag('6–12 horas', 'después aparece el dolor', L('luz', 2, .3), L('luz', 3) - .1, COL.stain, 200);
  tag('1–2 días', 'y suele curar', L('luz', 3), SC.cierre.t - .4, COL.ink, 220);
  const C = SC.cierre; [['GAFAS', 'antes', 1, 1140, COL.stain], ['AGUA', 'de inmediato', 2, 1320, COL.water], ['URGENCIAS', 'siempre', 3, 1500, COL.ink]].forEach(([w, z, i, y, c]) => {
    const q = L('cierre', i); if (t < q - .05) return; rise(g, w, 64, y, 140, (t - q) / .4, { color: c, weight: 900 }); setFont(g, 140, 900, 'condensed'); const x = 64 + g.measureText(w).width + 26; rise(g, z, x, y, 62, (t - q - .25) / .4, { weight: 600 });
  });
  const e = C.end + .4; if (t > e) { const a = ramp(t, e, e + .5); setFont(g, 34, 500, 'normal'); g.textAlign = 'left'; g.fillStyle = rgba(COL.ink, .9 * a); g.fillText('Video educativo. No sustituye la atención médica.', 64, 1650); g.fillText('Fuente principal: Soleimani y Naderan, 2020.', 64, 1700); g.fillText('doi.org/10.2147/OPTH.S235873', 64, 1750); }
}

function seek(t) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.setLineDash([]);
  const c = SC.grados.t - .5, d = 1.0;
  if (t < c + d) cutScene(t);
  if (t >= c) { // la gota de agua se abre y se vuelve el ojo
    const p = ramp(t, c, c + d); g.save(); if (p < 1) { g.beginPath(); g.arc(540, 760, 1450 * p * p + 60 * p, 0, 7); g.clip(); } eyeScene(t); g.restore();
    if (p < 1) { g.beginPath(); g.arc(540, 760, 1450 * p * p + 60 * p, 0, 7); g.lineWidth = 22; g.strokeStyle = COL.water; g.stroke(); }
  }
  if (t < SC.cierre.end + .3) drawCaption(t);
}
window.ready = (async () => {
  TM = await (await fetch('audio/tiempos.json')).json(); for (const s of TM.scenes) SC[s.id] = s; CAP = captions(TM.scenes.flatMap(s => s.lines));
  await Promise.all(['500', '600', '700', '800', '900'].map(w => document.fonts.load(w + ' 60px Archivo'))); seek(0); return TM.dur;
})();
