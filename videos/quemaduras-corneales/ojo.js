// Ojo visto de frente.
const EYE = { x: 540, y: 760, R: 262 };
const VES = Array.from({ length: 64 }, (_, i) => ({ a: (i + rnd(i) * .8) / 64, l: 90 + rnd(i + 5) * 230, w: 2 + rnd(i + 9) * 4, s: i }));

function almond(open) {
  const p = new Path2D(), h = 330 * open; p.moveTo(-495, 26); p.bezierCurveTo(-300, -h * 1.25, 270, -h * 1.3, 495, -14); p.bezierCurveTo(290, h * 1.12, -280, h * 1.2, -495, 26); p.closePath(); return p;
}
// s: {y, k, open, isch, haze, defect, stem, ring, membrane, graft, clock, dots, uv, goggles, wash}
function drawEye(g, t, s) {
  const R = EYE.R, inArc = a => s.isch > 0 && ((a % 1 + 1) % 1) < s.isch; // arco isquémico desde las 12, sentido horario
  const ang = a => a * Math.PI * 2 - Math.PI / 2;
  const bgG = g.createRadialGradient(540, s.y, 200, 540, s.y, 1300); bgG.addColorStop(0, '#1B37B0'); bgG.addColorStop(1, COL.deep); g.fillStyle = bgG; g.fillRect(0, 0, W, H);
  g.save(); g.translate(540, s.y); g.scale(s.k, s.k);
  const lid = almond(s.open);
  g.save(); g.clip(lid);
  g.fillStyle = '#E8ECFF'; g.fillRect(-520, -460, 1040, 920);
  // vasos conjuntivales
  g.lineCap = 'round';
  for (const v of VES) {
    const dead = inArc(v.a), a = ang(v.a), red = s.red ?? .6; let x = Math.cos(a) * (R + 14), y = Math.sin(a) * (R + 14), d = a;
    g.beginPath(); g.moveTo(x, y); for (let k = 0; k < v.l / 22; k++) { d = a + (rnd(v.s * 9 + k) - .5) * 1.5; x += Math.cos(d) * 24; y += Math.sin(d) * 24; g.lineTo(x, y); }
    g.lineWidth = v.w; g.strokeStyle = dead ? rgba('#FFFFFF', .8) : rgba(COL.blood, red); g.stroke();
  }
  // limbo
  g.lineWidth = 34; g.lineCap = 'butt';
  g.beginPath(); g.arc(0, 0, R + 8, 0, 7); g.strokeStyle = rgba(COL.blood, .28 + .5 * s.ring); g.stroke();
  if (s.isch > 0) { g.beginPath(); g.arc(0, 0, R + 8, ang(0), ang(s.isch)); g.strokeStyle = '#FFFFFF'; g.lineWidth = 50; g.stroke(); }
  // iris
  const ig = g.createRadialGradient(0, 0, 80, 0, 0, R); ig.addColorStop(0, '#1C2E86'); ig.addColorStop(.45, '#4A70F2'); ig.addColorStop(.85, '#2C49C4'); ig.addColorStop(1, '#0B1658');
  g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = ig; g.fill();
  for (let i = 0; i < 110; i++) { const a = i / 110 * 6.2832 + rnd(i) * .04, r1 = 112 + rnd(i + 2) * 20, r2 = 180 + rnd(i + 4) * 70; g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a + .05) * r2, Math.sin(a + .05) * r2); g.lineWidth = 3; g.strokeStyle = rgba(i % 2 ? '#A9BBFF' : '#152577', .5); g.stroke(); }
  g.beginPath(); g.arc(0, 0, 100 + 4 * Math.sin(t * .9), 0, 7); g.fillStyle = '#03061C'; g.fill();
  // opacidad corneal
  if (s.haze > 0) { g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = rgba('#D5DCEF', s.haze); g.fill(); }
  // defecto epitelial teñido
  if (s.defect > .02) { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 6.2832, r = R * s.defect * (1 + .1 * Math.sin(a * 3 + 1) + .05 * Math.sin(a * 7)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = rgba(COL.stain, .78); g.fill(); }
  // células madre: migran del limbo al centro
  if (s.stem > 0) for (let i = 0; i < 72; i++) {
    const a = i / 72 + rnd(i) * .01; if (inArc(a)) continue; const p = (t * .16 + rnd(i + 11)) % 1, r = mix(R + 6, R * Math.max(.3, s.defect || 0), p);
    g.beginPath(); g.arc(Math.cos(ang(a)) * r, Math.sin(ang(a)) * r, 10, 0, 7); g.fillStyle = rgba('#FFFFFF', s.stem * Math.sin(p * Math.PI)); g.fill();
  }
  // queratitis punteada
  if (s.dots > 0) for (let i = 0; i < 150; i++) { const a = rnd(i) * 6.28, r = Math.sqrt(rnd(i + 200)) * R * .92, q = clamp(s.dots * 1.5 - rnd(i + 77) * .5); if (q <= 0) continue; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 8 * q, 0, 7); g.fillStyle = COL.stain; g.fill(); }
  if (s.graft > 0) { // botón corneal suturado
    g.save(); g.globalAlpha = clamp(s.graft * 2); const k = mix(1.5, 1, out(s.graft)); g.scale(k, k); g.beginPath(); g.arc(0, 0, 188, 0, 7); g.fillStyle = rgba('#BCE8FF', .22); g.fill(); g.lineWidth = 6; g.strokeStyle = '#FFFFFF'; g.stroke();
    for (let i = 0; i < 16; i++) if (s.graft * 22 - 6 > i) { const a = i / 16 * 6.2832; g.beginPath(); g.moveTo(Math.cos(a) * 160, Math.sin(a) * 160); g.lineTo(Math.cos(a + .09) * 216, Math.sin(a + .09) * 216); g.lineWidth = 5; g.stroke(); } g.restore();
  }
  // brillo
  g.beginPath(); g.ellipse(-92, -108, 44, 30, -.6, 0, 7); g.fillStyle = rgba('#FFFFFF', .85 * (1 - s.haze * .8)); g.fill();
  if (s.membrane > 0) { // membrana amniótica
    const y = mix(-900, 0, out(s.membrane)); g.beginPath(); g.ellipse(0, y, 430, 340, 0, 0, 7); g.fillStyle = rgba('#FFF3E2', .5); g.fill(); g.lineWidth = 7; g.strokeStyle = rgba('#FFFFFF', .95); g.setLineDash([22, 16]); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-340 + i * 60, y - 140 + i * 70); g.quadraticCurveTo(0, y - 190 + i * 80, 340 - i * 40, y - 120 + i * 60); g.lineWidth = 3; g.strokeStyle = rgba('#FFFFFF', .5); g.stroke(); }
  }
  if (s.wash > 0) { for (let i = 0; i < 26; i++) { const x = -520 + i * 41; g.beginPath(); for (let y = -420; y < 430; y += 30) g.lineTo(x + Math.sin(y * .012 + i + t * 2) * 16, y); g.setLineDash([140, 90]); g.lineDashOffset = -t * 900 - i * 77; g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = rgba(i % 3 ? '#FFFFFF' : COL.water, .75 * s.wash); g.stroke(); } g.setLineDash([]); }
  g.restore();
  g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = COL.deep; g.stroke(lid);
  // reloj sobre el limbo
  if (s.clock >= 0) {
    g.beginPath(); g.arc(0, 0, 391, 0, 7); g.lineWidth = 58; g.strokeStyle = rgba(COL.deep, .85); g.stroke();
    for (let i = 0; i < 12; i++) { const a = ang(i / 12); g.beginPath(); g.moveTo(Math.cos(a) * 372, Math.sin(a) * 372); g.lineTo(Math.cos(a) * 410, Math.sin(a) * 410); g.lineWidth = i % 3 ? 7 : 14; g.strokeStyle = COL.ink; g.stroke(); }
    g.beginPath(); g.arc(0, 0, 391, ang(0), ang(s.clock)); g.lineWidth = 20; g.strokeStyle = s.clock > .49 ? COL.stain : COL.uv; g.stroke();
  }
  if (s.uv > 0) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const x = -400 + i * 100; g.beginPath(); for (let y = -900; y < -60; y += 14) { if (y < -900 + 1000 * s.uv) g.lineTo(x * mix(1.2, .55, (y + 900) / 840) + Math.sin(y * .05 - t * 14 + i) * 13, y); } g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = rgba(COL.uv, .85 * s.uvA); g.stroke(); } g.restore(); }
  if (s.goggles > 0) { const y = mix(-900, 0, out(s.goggles)); g.save(); g.globalAlpha = clamp(s.gogA ?? 1); g.beginPath(); g.roundRect(-505, y - 330, 1010, 640, 190); g.fillStyle = rgba(COL.water, .2); g.fill(); g.lineWidth = 40; g.strokeStyle = COL.stain; g.stroke(); g.fillStyle = COL.stain; g.fillRect(-640, y - 70, 130, 120); g.fillRect(510, y - 70, 130, 120); g.beginPath(); g.moveTo(-330, y - 200); g.lineTo(-400, y - 40); g.lineWidth = 26; g.lineCap = 'round'; g.strokeStyle = rgba('#FFFFFF', .8); g.stroke(); g.restore(); }
  g.restore();
}
