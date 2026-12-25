// Dibujos SVG: el ojo con cada lesión y el campo del microscopio.
{
const CX = 320, CY = 210, RI = 118;
const APERTURA = 'M28 222C130 62 250 40 330 42C440 45 545 110 612 214C520 330 430 372 320 374C200 374 100 318 28 222Z';

// Azar con semilla: el mismo caso se dibuja siempre igual.
function azar(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
const f = n => n.toFixed(1);
const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];

function mancha(x, y, r, rugoso, n, sem) {
  const z = azar(sem);
  const p = Array.from({ length: n }, (_, i) => polar(x, y, r * (1 - rugoso * z()), i / n * 6.283));
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map(f).join(' ');
  return `M${m(p[n - 1], p[0])}` + p.map((q, i) => `Q${q.map(f).join(' ')} ${m(q, p[(i + 1) % n])}`).join('') + 'Z';
}
function plumas(x, y, r, largo, n, sem) {
  const z = azar(sem);
  return Array.from({ length: n }, (_, i) => {
    const a = i / n * 6.283 + z() * .15, l = largo * (.35 + .65 * z());
    const [x0, y0] = polar(x, y, r * .8, a), [x1, y1] = polar(x, y, r + l, a + (z() - .5) * .25);
    const [xm, ym] = polar(x, y, r + l * .5, a), [x2, y2] = polar(x, y, r + l * .8, a + .14);
    return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}M${f(xm)} ${f(ym)}L${f(x2)} ${f(y2)}`;
  }).join('');
}
const hipopion = h => `<g clip-path="url(#cIris)"><path d="M190 ${330 - h}Q320 ${338 - h} 450 ${329 - h}V340H190Z" fill="#f1e8c4"/><path d="M190 ${330 - h}Q320 ${338 - h} 450 ${329 - h}" stroke="#fffbe6" stroke-width="2.5" fill="none"/></g>`;
const plumoso = (x, y, r, l, sem) => `<path d="${plumas(x, y, r, l, 46, sem)}" stroke="#e9e6dc" stroke-width="2.2" stroke-linecap="round" opacity=".8" fill="none"/><path d="${mancha(x, y, r, .22, 22, sem)}" fill="#dcd8cb" opacity=".93"/>`;
const DENDRITA = 'M282 168C296 186 302 192 312 204S332 216 346 230S368 252 372 268M312 204C304 214 296 218 286 220M330 217C338 206 342 196 354 188M352 236C364 234 374 230 384 222M298 188C304 180 308 174 310 162';
const BULBOS = [[282, 168], [372, 268], [286, 220], [354, 188], [384, 222], [310, 162]];
const corona = () => { const z = azar(77); return Array.from({ length: 30 }, (_, i) => { const [x, y] = polar(322, 212, 46 + z() * 13, i / 30 * 6.283); return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(2.2 + z() * 2.6)}"/>`; }).join(''); };
const suturas = () => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.283; const [x, y] = polar(CX, CY, 80, a), [u, v] = polar(CX, CY, 102, a + (i === 9 ? .16 : 0)); return `M${f(x)} ${f(y)}L${f(u)} ${f(v)}`; }).join('');

// Cada lesión: b = capa con luz blanca, c = lo que se tiñe con fluoresceína.
const LESION = {
  fusarium: {
    b: () => plumoso(310, 228, 42, 25, 11) + `<path d="${mancha(314, 224, 25, .3, 14, 5)}" fill="#f3f0e6"/><path d="${mancha(318, 230, 18, .4, 11, 9)}" fill="#bdb7a6" opacity=".7"/>` + plumoso(398, 178, 8, 7, 21),
    c: () => `<path d="${mancha(300, 218, 25, .3, 14, 5)}"/>`,
  },
  pseudomonas: {
    b: () => `<circle cx="345" cy="215" r="96" fill="#dfe6e4" opacity=".34" filter="url(#suave)"/><path d="${mancha(330, 210, 60, .16, 12, 31)}" fill="#d9d59a" filter="url(#poco)"/><path d="${mancha(322, 204, 36, .25, 10, 8)}" fill="#f0ecbb" filter="url(#poco)"/><path d="M300 190Q330 230 322 268M340 180Q352 222 368 246" stroke="#c9c77e" stroke-width="8" stroke-linecap="round" opacity=".75" fill="none"/>` + hipopion(30),
    c: () => `<path d="${mancha(330, 210, 60, .16, 12, 31)}"/>`,
  },
  acanthamoeba: {
    b: () => `<ellipse cx="318" cy="212" rx="70" ry="64" fill="none" stroke="#e4e0d3" stroke-width="21" opacity=".78" filter="url(#poco)"/><ellipse cx="318" cy="212" rx="70" ry="64" fill="none" stroke="#fbf8ee" stroke-width="5" stroke-dasharray="15 9 4 11" opacity=".6"/><path d="M434 156Q414 166 394 172M428 262Q410 254 396 246M212 158Q228 168 240 176M414 165L404 156" stroke="#efeade" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/>`,
    c: () => { const z = azar(4); return Array.from({ length: 46 }, () => `<circle cx="${f(275 + z() * 95)}" cy="${f(175 + z() * 80)}" r="${f(1.5 + z() * 4)}"/>`).join(''); },
  },
  herpes: {
    b: () => `<path d="${DENDRITA}" stroke="#e8e6e0" stroke-width="3" stroke-linecap="round" fill="none" opacity=".36"/>`,
    c: () => `<path d="${DENDRITA}" stroke="#c9f73a" stroke-width="6" stroke-linecap="round" fill="none"/>` + BULBOS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7"/>`).join(''),
  },
  candida: {
    b: () => `<circle cx="320" cy="210" r="91" fill="none" stroke="#e6e2d8" stroke-width="5" opacity=".6"/><path d="${suturas()}" stroke="#141c33" stroke-width="2.4" stroke-linecap="round"/><circle cx="335" cy="240" r="25" fill="#e9e0b4" opacity=".55" filter="url(#poco)"/><path d="${mancha(335, 240, 19, .1, 12, 17)}" fill="#f2e6ae"/><circle cx="331" cy="235" r="8" fill="#fffbe0"/>`,
    c: () => `<ellipse cx="342" cy="230" rx="42" ry="33"/>`,
  },
  aspergillus: {
    b: () => `<g opacity=".88">${plumoso(322, 205, 60, 18, 43)}</g><path d="${mancha(330, 208, 42, .3, 14, 15)}" fill="#aaa695" opacity=".75" filter="url(#poco)"/>` + hipopion(24),
    c: () => `<path d="${mancha(305, 215, 9, .3, 10, 5)}"/>`,
  },
  nocardia: {
    b: () => `<path d="${mancha(326, 214, 36, .4, 13, 61)}" fill="#dedbd0" opacity=".42" filter="url(#poco)"/><g fill="#fbf9f0">${corona()}</g>`,
    c: () => `<path d="${mancha(314, 200, 18, .4, 12, 6)}"/><path d="${mancha(344, 224, 12, .4, 10, 16)}"/>`,
  },
  curvularia: {
    b: () => plumoso(325, 222, 44, 21, 53) + `<path d="${mancha(327, 226, 34, .32, 15, 23)}" fill="#22130b"/><path d="${mancha(325, 221, 32, .34, 15, 23)}" fill="#54321c"/><path d="${mancha(316, 212, 13, .4, 10, 3)}" fill="#7d5231"/>`,
    c: () => `<path fill-rule="evenodd" d="${mancha(326, 223, 52, .15, 15, 23)}${mancha(326, 223, 33, .3, 15, 23)}"/>`,
  },
};

function fibras(sem) {
  const z = azar(sem);
  return Array.from({ length: 110 }, (_, i) => {
    const a = i / 110 * 6.283, [x, y] = polar(CX, CY, 44, a), [u, v] = polar(CX, CY, 84 + z() * 30, a + (z() - .5) * .12);
    return `M${f(x)} ${f(y)}L${f(u)} ${f(v)}`;
  }).join('');
}
function vasos(sem) {
  const z = azar(sem);
  return Array.from({ length: 34 }, (_, i) => {
    const a = i / 34 * 6.283 + z() * .1, [x, y] = polar(CX, CY, RI + 2, a), [m, n] = polar(CX, CY, RI + 45, a + (z() - .5) * .3), [u, v] = polar(CX, CY, RI + 80 + z() * 130, a + (z() - .5) * .25);
    return `M${f(x)} ${f(y)}Q${f(m)} ${f(n)} ${f(u)} ${f(v)}`;
  }).join('');
}
function pestanas() {
  return Array.from({ length: 26 }, (_, i) => {
    const t = i / 25, x = 75 + t * 490, y = 222 - Math.sin(Math.PI * (t * .94 + .03)) * 176 + (1 - t) * 6, d = (t - .5) * 60;
    return `M${f(x)} ${f(y)}Q${f(x + d * .4)} ${f(y - 26)} ${f(x + d)} ${f(y - 36)}`;
  }).join('');
}
function ojo(c, modo) {
  const L = LESION[c.id];
  return `<defs>
<clipPath id="cAp"><path d="${APERTURA}"/></clipPath><clipPath id="cIris"><circle cx="${CX}" cy="${CY}" r="${RI}"/></clipPath>
<radialGradient id="gEsc" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="300"><stop offset=".38" stop-color="#e58d84"/><stop offset=".62" stop-color="#f3cdc3"/><stop offset="1" stop-color="#dba79c"/></radialGradient>
<radialGradient id="gIris"><stop offset=".3" stop-color="#fff" stop-opacity=".2"/><stop offset=".78" stop-opacity="0"/><stop offset="1" stop-opacity=".62"/></radialGradient>
<linearGradient id="gPiel" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".34"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
<filter id="suave"><feGaussianBlur stdDeviation="14"/></filter><filter id="poco" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
<rect width="640" height="420" fill="${c.piel}"/><rect width="640" height="420" fill="url(#gPiel)"/>
<path d="M30 160C140 6 480 -12 606 152" stroke="#000" stroke-width="7" opacity=".26" fill="none" stroke-linecap="round"/><path d="M90 332C200 412 430 414 540 330" stroke="#000" stroke-width="5" opacity=".14" fill="none" stroke-linecap="round"/>
<g clip-path="url(#cAp)"><rect width="640" height="420" fill="url(#gEsc)"/><path d="${vasos(19)}" stroke="#c0303a" stroke-width="1.7" opacity=".62" fill="none"/>
<path d="M28 222Q58 196 76 224Q60 250 28 222" fill="#d9756f"/>
<circle cx="${CX}" cy="${CY}" r="${RI}" fill="${c.iris}"/><path d="${fibras(7)}" stroke="#fff" stroke-width="1.5" opacity=".17"/><circle cx="${CX}" cy="${CY}" r="${RI}" fill="url(#gIris)"/><circle cx="${CX}" cy="${CY}" r="41" fill="#0b0a10"/>
${L.b()}
<path d="M258 132Q282 112 312 108L308 126Q286 130 268 146Z" fill="#fff" opacity=".8"/>
<path d="M28 222C130 62 250 40 330 42C440 45 545 110 612 214C540 128 440 72 330 70C240 70 130 100 28 222Z" fill="#000" opacity=".25"/>
${modo === 'c' ? `<rect width="640" height="420" fill="#0a1fae" opacity=".7"/><g fill="#c9f73a">${L.c()}</g>` : ''}</g>
${modo === 'c' ? `<path fill-rule="evenodd" d="M0 0H640V420H0Z${APERTURA}" fill="#070f5c" opacity=".78"/>` : ''}
<path d="${APERTURA}" fill="none" stroke="#5b2a22" stroke-width="4" opacity=".7"/><path d="${pestanas()}" stroke="#17100d" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
}

// ---- Microscopio ----
const FONDO = { koh: ['#d9dccb', '#8c9480', '#59634f'], gram: ['#f3d9de', '#cf7f97', '#7a2348'], ivcm: ['#24272b', '#4c5157', '#f4f6f7'] };
function hifa(z, x, y, a, tramo, pasos, prof) {
  let d = '', tab = '', hijos = '';
  for (let i = 0; i < pasos; i++) {
    const b = a + (z() - .5) * .3, u = x + tramo * Math.cos(b), v = y + tramo * Math.sin(b);
    d += `M${f(x)} ${f(y)}L${f(u)} ${f(v)}`;
    tab += `M${f(u - 6 * Math.sin(b))} ${f(v + 6 * Math.cos(b))}L${f(u + 6 * Math.sin(b))} ${f(v - 6 * Math.cos(b))}`;
    if (prof && z() < .45) { const s = hifa(z, u, v, b + (z() < .5 ? -.78 : .78), tramo, 3, prof - 1); hijos = [...(hijos || []), s]; }
    [x, y, a] = [u, v, b];
  }
  return [d, tab].map((s, k) => s + (hijos ? hijos.map(h => h[k]).join('') : ''));
}
function hifas(z, tinta, dentro, ancho) {
  const [d, t] = [[60, 120, .5], [380, 60, 2.2], [70, 330, -.5], [330, 390, -1.5]].map(([x, y, a]) => hifa(z, x, y, a, 36, 9, 2)).reduce((s, h) => [s[0] + h[0], s[1] + h[1]], ['', '']);
  return `<g fill="none" stroke-linecap="round"><path d="${d}" stroke="${tinta}" stroke-width="${ancho}"/><path d="${d}" stroke="${dentro}" stroke-width="${ancho - 4}"/><path d="${t}" stroke="${tinta}" stroke-width="2"/></g>`;
}
const varios = (n, fn) => Array.from({ length: n }, fn).join('');
const punto = z => polar(220, 220, 185 * Math.sqrt(z()), z() * 6.283);
const CAMPO = {
  hifas: (z, [bg, , t], q) => hifas(z, t, q === 'ivcm' ? '#f4f6f7' : bg, q === 'ivcm' ? 7 : 12),
  pardas: z => hifas(z, '#3a1f10', '#9a6335', 13),
  nocardia: (z, [, , t]) => `<path d="${varios(12, () => { const [x, y] = punto(z); return hifa(z, x, y, z() * 6.283, 13, 8, 2)[0]; })}" stroke="${t}" stroke-width="2.4" stroke-dasharray="6 2.5" fill="none"/>`,
  bacilos: z => varios(90, () => { const [x, y] = punto(z); return `<rect x="${f(x)}" y="${f(y)}" width="13" height="4.4" rx="2.2" fill="#c21d56" transform="rotate(${f(z() * 180)} ${f(x)} ${f(y)})"/>`; }),
  levaduras: (z, [bg, , t]) => varios(24, () => { const [x, y] = punto(z), g = f(z() * 360); return `<g transform="translate(${f(x)} ${f(y)}) rotate(${g})" fill="${bg}" stroke="${t}" stroke-width="3"><ellipse rx="12" ry="9"/><circle cx="17" r="5.5"/></g>`; }) + `<g fill="${bg}" stroke="${t}" stroke-width="3">${varios(7, (_, i) => `<ellipse cx="${110 + i * 33}" cy="${f(250 - i * 13)}" rx="18" ry="7" transform="rotate(-21 ${110 + i * 33} ${f(250 - i * 13)})"/>`)}</g>`,
  quistes: (z, [bg, , t], q) => varios(15, () => { const [x, y] = punto(z), r = 15 + z() * 5; return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${q === 'ivcm' ? '#8d949b' : bg}" stroke="${t}" stroke-width="3.5"/><path d="${mancha(x, y, r * .68, .35, 6, 1 + Math.floor(z() * 999))}" fill="${t}" opacity=".85"/>`; }),
  negativo: () => '',
};
function micro(tipo, tecnica) {
  const pal = FONDO[tecnica], z = azar(tipo.length * 131 + tecnica.length * 17);
  const cel = varios(tipo === 'negativo' ? 30 : 11, () => { const [x, y] = punto(z), r = 12 + z() * 9; return `<path d="${mancha(x, y, r, .2, 9, 1 + Math.floor(z() * 9999))}" fill="${pal[1]}" opacity=".45"/><circle cx="${f(x - 3)}" cy="${f(y)}" r="${f(r * .3)}" fill="${pal[2]}" opacity=".4"/><circle cx="${f(x + 4)}" cy="${f(y + 3)}" r="${f(r * .26)}" fill="${pal[2]}" opacity=".4"/>`; });
  return `<defs><clipPath id="cMic"><circle cx="220" cy="220" r="200"/></clipPath><radialGradient id="gMic"><stop offset=".6" stop-opacity="0"/><stop offset="1" stop-opacity=".5"/></radialGradient></defs><g clip-path="url(#cMic)"><rect width="440" height="440" fill="${pal[0]}"/>${cel}${CAMPO[tipo](z, pal, tecnica)}<circle cx="220" cy="220" r="200" fill="url(#gMic)"/></g><circle cx="220" cy="220" r="203" fill="none" stroke="#05070f" stroke-width="10"/>`;
}
globalThis.Dibujo = { ojo, micro };
}
