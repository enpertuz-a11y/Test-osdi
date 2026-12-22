// Corte transversal de la córnea. Coordenadas de mundo: y = 0 es la superficie.
const LAY = { epi: 1500, bow: 1640, str: 4600, des: 4690, end: 4910 };
const UM = [[-1, 0], [0, 0], [1500, 50], [1640, 62], [4600, 530], [4690, 540], [4910, 545], [9000, 545]];
const depthUm = y => { for (let i = 1; i < UM.length; i++) if (y < UM[i][0]) { const [a, u] = UM[i - 1], [b, v] = UM[i]; return mix(u, v, clamp((y - a) / (b - a))); } return 545; };
const layerName = y => y < 0 ? 'Lágrima' : y < LAY.epi ? 'Epitelio' : y < LAY.bow ? 'Bowman' : y < LAY.str ? 'Estroma' : y < LAY.des ? 'Descemet' : y < LAY.end ? 'Endotelio' : 'Cámara anterior';

const CELLS = (() => {
  const rows = [[130, 400], [130, 360], [240, 270], [250, 240], [250, 215], [500, 150]], cells = [];
  let y = 0;
  rows.forEach(([h, w], r) => {
    for (let i = -8; i < 2600 / w; i++) {
      const s = r * 977 + i * 31, x = -900 + i * w + (r % 2) * w / 2;
      cells.push({ x: x + w / 2 + (rnd(s) - .5) * w * .12, y: y + h / 2, w: w - 12, h: h - 12, s, r });
    }
    y += h;
  });
  return cells;
})();

const surf = (x, t) => Math.sin(x * .004 + t * .5) * 7;
// daño por álcali 0..1 en un punto, para un frente en F
const halfW = (y, F) => Math.min(640, 170 + .36 * (F - y));
const dmg = (x, y, F) => F <= 0 ? 0 : clamp((F - y) / 240) * clamp((halfW(y, F) - Math.abs(x)) / 130);

function drawCell(g, c, d, crust, t) {
  const jx = noise(t * .7 + c.s) * (3 + d * 22), jy = noise(t * .6 + c.s + 50) * (3 + d * 22);
  const k = 1 - d * .38, w = c.w * k, h = c.h * k, a = 1 - d * .9;
  g.save(); g.translate(c.x + jx, c.y + jy); g.rotate(noise(c.s + t * .3) * d * .5);
  if (a > .12) {
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * .38);
    g.fillStyle = crust > 0 ? rgba(COL.acid, .25 + crust * .5) : rgba(COL.cell, (.52 + rnd(c.s) * .25) * a); g.fill();
    g.lineWidth = 4; g.strokeStyle = crust > .3 ? rgba('#FFD2C0', .8) : rgba(COL.line, .6 * a);
    if (d > .05) g.setLineDash([30 * (1 - d) + 6, 26 * d + 1]); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.ellipse(0, 0, Math.min(w * .22, 42), Math.min(h * .24, 48), 0, 0, 7); g.fillStyle = rgba(COL.line, .5 * a * (1 - crust * .6)); g.fill();
  }
  if (d > .1) for (let i = 0; i < 9; i++) { // burbujas de jabón
    const q = rnd(c.s + i * 7), ang = i * .7 + c.s, r = (12 + q * 24) * Math.sin(clamp(d * 1.3) * 2.6 + .1);
    if (r < 3) continue;
    g.beginPath(); g.arc(Math.cos(ang) * c.w * .42, Math.sin(ang) * c.h * .4 - d * 50 * q, r, 0, 7);
    g.lineWidth = 3.5; g.strokeStyle = rgba(COL.stain, .85 * Math.min(1, d * 2)); g.stroke();
  }
  g.restore();
}

function stroma(g, F, t, y0, y1) {
  g.lineCap = 'round';
  for (let i = 0, y = LAY.bow + 24; y < LAY.str; y += 46, i++) {
    if (y < y0 || y > y1) continue;
    const any = dmg(0, y, F);
    for (let sx = -620; sx < 1720; sx += any > 0 ? 78 : 2340) {
      const len = any > 0 ? 78 : 2340, d = any > 0 ? dmg(sx + 39, y, F) : 0;
      const s = i * 53 + Math.round(sx / 78) * 17, wob = x => y + Math.sin(x * .0032 + i * .55) * 13;
      g.beginPath();
      if (len > 100) for (let x = sx; x <= sx + len; x += 60) g.lineTo(x, wob(x));
      else {
        const cx = sx + 39 + (rnd(s) - .5) * 60 * d, cy = wob(sx + 39) + (rnd(s + 3) - .5) * 95 * d + noise(t * .5 + s) * 14 * d, an = (rnd(s + 5) - .5) * 3 * d;
        const L = 41 * (1 - d * .3); g.moveTo(cx - Math.cos(an) * L, cy - Math.sin(an) * L); g.lineTo(cx + Math.cos(an) * L, cy + Math.sin(an) * L);
      }
      g.lineWidth = 13 - d * 3; g.strokeStyle = d > .15 ? rgba('#E9F6C4', .32 + .4 * d) : rgba(COL.line, .3 + (i % 3) * .1); g.stroke();
    }
    if (i % 5 === 2) for (let k = 0; k < 3; k++) { // queratocitos
      const x = -400 + k * 760 + rnd(i + k) * 400, d = dmg(x, y, F);
      g.beginPath(); g.ellipse(x, y + 23, 78 * (1 - d), 11 * (1 - d) + .1, 0, 0, 7); g.fillStyle = rgba('#5F7DFF', .95); g.fill();
    }
  }
}

// rayos de luz: rectos en tejido sano, dispersos tras el daño
function lightRays(g, camY, amt, scatter, t) {
  if (amt <= 0) return;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x0 = -390 + i * 130; let x = x0, y = camY - 1000, a = Math.PI / 2;
    g.beginPath(); g.moveTo(x, y);
    const n = Math.floor(26 * clamp(amt * 1.2));
    for (let k = 0; k < n; k++) { if (k > 7) a += (rnd(i * 31 + k) - .5) * 1.9 * scatter; x += Math.cos(a) * 82; y += Math.sin(a) * 82; g.lineTo(x, y); }
    g.lineWidth = 9; g.strokeStyle = rgba('#FFF6CF', .62 * Math.min(1, amt * 2)); g.stroke();
  }
  g.restore();
}

function drop(g, x, y, r, color, t, stretch = 0) {
  const p = new Path2D(), n = 120;
  for (let i = 0; i <= n; i++) { // de círculo a lágrima según stretch
    const a = i / n * Math.PI * 2, m = 1 + .025 * Math.sin(3 * a + t * 5);
    const tx = 1.3 * Math.sin(a) * Math.pow(Math.sin(a / 2), 1.7), ty = -1.35 * Math.cos(a) - .35;
    p.lineTo(x + r * m * mix(Math.sin(a), tx, stretch), y + r * m * mix(-Math.cos(a), ty, stretch));
  }
  g.save();
  const gl = g.createRadialGradient(x, y, r * .5, x, y, r * 2.6); gl.addColorStop(0, rgba(color, .42)); gl.addColorStop(1, rgba(color, 0));
  g.fillStyle = gl; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  const f = g.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r * 1.3); f.addColorStop(0, '#FFFFFF'); f.addColorStop(.25, color); f.addColorStop(1, rgba(color, .75));
  g.fillStyle = f; g.fill(p); g.restore();
}

// chorro: líneas de corriente de un flujo de estancamiento (x·y = c) sobre la superficie
function water(g, amt, t) {
  if (amt <= 0) return;
  g.save(); g.lineCap = 'round';
  const top = -1500, fill = g.createLinearGradient(0, -520, 0, 20);
  fill.addColorStop(0, rgba(COL.water, 0)); fill.addColorStop(1, rgba(COL.water, .5 * amt)); g.fillStyle = fill; g.fillRect(-700, -520, 1400, 530);
  const w = 210 * amt, col = g.createLinearGradient(-w, 0, w, 0);
  [[0, 0], [.25, .4], [.5, .6], [.75, .4], [1, 0]].forEach(([p, a]) => col.addColorStop(p, rgba(COL.water, a * amt))); g.fillStyle = col; g.fillRect(-w, top, 2 * w, -top);
  for (let i = 1; i <= 11; i++) for (const s of [-1, 1]) {
    const c = i * 9000 * amt; g.beginPath();
    for (let y = top; y < -14; y = y < -60 ? y + 28 : y + 5) { const x = c / -y; if (x > 760) break; g.lineTo(s * (x + 6 * i), y); }
    g.setLineDash([90 + rnd(i) * 140, 60 + rnd(i + 9) * 90]); g.lineDashOffset = -t * (900 + rnd(i + s) * 500) - i * 60;
    g.lineWidth = 5 + rnd(i * 3) * 6; g.strokeStyle = rgba(i % 3 ? '#FFFFFF' : COL.water, .72 * amt); g.stroke();
  }
  g.restore();
}

// s: {camX, camY, F, dropY, dropR, water, acidY, crust, rays, scatter, stainMul}
function drawCut(g, t, s) {
  const bgG = g.createLinearGradient(0, 0, 0, H); const dk = clamp(depthUm(s.camY) / 545);
  bgG.addColorStop(0, s.camY < 300 ? '#16309C' : COL.bg); bgG.addColorStop(1, dk > .9 ? '#071A3E' : COL.bg); g.fillStyle = bgG; g.fillRect(0, 0, W, H);
  g.save(); g.translate(540 - s.camX, 800 - s.camY);
  const y0 = s.camY - 900, y1 = s.camY + 1250;
  // tejido base
  const band = (a, b, c) => { if (b > y0 && a < y1) { g.fillStyle = c; g.fillRect(-900, a, 3600, b - a); } };
  band(0, LAY.epi, '#0E1C6B'); band(LAY.epi, LAY.bow, '#4C68E4'); band(LAY.bow, LAY.str, '#0C1857'); band(LAY.str, LAY.des, '#7C93F5'); band(LAY.des, LAY.end, '#0E1C6B'); band(LAY.end, 7000, '#06183F');
  if (y1 > LAY.bow) stroma(g, s.F, t, y0 - 60, y1 + 60);
  lightRays(g, s.camY, s.rays, s.scatter, t);
  for (const c of CELLS) if (c.y > y0 - 300 && c.y < y1 + 300 && Math.abs(c.x - s.camX) < 900) {
    const cr = s.crust * clamp((430 - c.y) / 160) * clamp((470 - Math.abs(c.x - 1100)) / 120);
    drawCell(g, c, dmg(c.x, c.y, s.F), cr, t);
  }
  // endotelio
  if (y1 > LAY.des) for (let i = -7; i < 10; i++) {
    const x = i * 190, d = dmg(x, LAY.des, s.F); g.save(); g.translate(x + noise(t + i) * 26 * d, LAY.des + 110 + d * 150 * rnd(i + 40)); g.rotate((rnd(i + 20) - .5) * 1.4 * d);
    const k = 1 - d * .4; g.beginPath(); g.roundRect(-88 * k, -92 * k, 176 * k, 184 * k, 30); g.fillStyle = rgba('#5E7BFF', .85 - .6 * d); g.fill(); g.lineWidth = 5; g.strokeStyle = d > .2 ? rgba(COL.stain, .8) : COL.line; g.stroke();
    g.beginPath(); g.arc(0, 0, 32 * k, 0, 7); g.fillStyle = rgba(COL.line, .8 - .5 * d); g.fill(); g.restore();
  }
  // tinción del trayecto
  if (s.F > 0) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath();
    const F = Math.min(s.F, LAY.end + 40), yy = []; for (let y = 0; y <= F; y += Math.max(20, F / 40)) yy.push(y);
    const hw = (y, q) => halfW(y, F) * Math.pow(clamp((F - y) / 300), .5) + noise(y * .012 + q + t * .3) * 26 * clamp((F - y) / 200);
    yy.forEach(y => g.lineTo(hw(y, 0), y)); g.lineTo(0, F); yy.reverse().forEach(y => g.lineTo(-hw(y, 9), y)); g.closePath();
    const gr = g.createLinearGradient(0, F - 1300, 0, F); gr.addColorStop(0, rgba(COL.stain, .13 * s.stain)); gr.addColorStop(1, rgba(COL.stain, .5 * s.stain)); g.fillStyle = gr; g.fill(); g.restore();
    if (s.F > LAY.end) for (let i = 0; i < 26; i++) { // pluma en la cámara anterior
      const p = clamp((s.F - LAY.end) / 700), a = rnd(i) * Math.PI, r = p * (150 + rnd(i + 7) * 480), rr = 60 + rnd(i + 3) * 120 * p;
      const x = Math.cos(a) * r + noise(t * .3 + i) * 40, y = LAY.end + 70 + Math.sin(a) * r * .9; const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, rgba(COL.stain, .26)); q.addColorStop(1, rgba(COL.stain, 0)); g.fillStyle = q; g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
  }
  // película lagrimal
  if (y0 < 0) {
    g.beginPath(); g.moveTo(-900, 4); for (let x = -900; x < 2700; x += 30) g.lineTo(x, -26 + surf(x, t)); g.lineTo(2700, 4); g.closePath(); g.fillStyle = rgba(COL.water, .75); g.fill();
  }
  water(g, s.water, t);
  if (s.acidY !== null) drop(g, 1100 + (s.acidX || 0), s.acidY, s.acidR ?? 120, COL.acid, t, clamp((-s.acidY - 140) / 90));
  if (s.dropR > 1) drop(g, s.dropX || 0, s.dropY, s.dropR, COL.stain, t, clamp((-s.dropY - 160) / 110));
  g.restore();
}

// medidor: grosor real de la córnea a escala, con la posición de la cámara
function gauge(g, y, alpha) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = alpha;
  const um = Math.round(depthUm(y)), top = 330, len = 900, x = 1016, yy = u => top + u / 545 * len;
  const sh = g.createLinearGradient(0, 0, 0, 420); sh.addColorStop(0, rgba(COL.deep, .85)); sh.addColorStop(1, rgba(COL.deep, 0)); g.fillStyle = sh; g.fillRect(0, 0, W, 420);
  [[0, 50, '#6C88FF'], [50, 62, '#FFFFFF'], [62, 530, '#3A55D6'], [530, 540, '#FFFFFF'], [540, 545, '#6C88FF']].forEach(([a, b, c]) => { g.fillStyle = c; g.fillRect(x, yy(a), 20, Math.max(3, yy(b) - yy(a))); });
  g.fillStyle = COL.stain; g.beginPath(); g.moveTo(x - 8, yy(um)); g.lineTo(x - 44, yy(um) - 22); g.lineTo(x - 44, yy(um) + 22); g.fill();
  setFont(g, 150, 800, 'condensed'); g.fillStyle = COL.ink; g.textAlign = 'left'; g.fillText(um, 64, 220); const w = g.measureText(um).width;
  setFont(g, 58, 600, 'condensed'); g.fillText('µm', 64 + w + 16, 220); setFont(g, 58, 700, 'condensed'); g.fillStyle = COL.stain; g.fillText(layerName(y), 66, 296);
  g.restore();
}
