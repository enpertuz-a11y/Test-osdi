{
const $ = id => document.getElementById(id);
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, RED = '#ff4f38', INK = '#07262c';
const pad = (n, l = 2) => String(n).padStart(l, '0');
const cap = s => s[0].toUpperCase() + s.slice(1);

// [ciudad, zona horaria, latitud, longitud]
const CITIES = [
  ['Bogotá', 'America/Bogota', 4.71, -74.07], ['Barranquilla', 'America/Bogota', 10.97, -74.8], ['Cali', 'America/Bogota', 3.45, -76.53],
  ['Cartagena', 'America/Bogota', 10.39, -75.48], ['Medellín', 'America/Bogota', 6.24, -75.58],
  ['Asunción', 'America/Asuncion', -25.26, -57.58], ['Auckland', 'Pacific/Auckland', -36.85, 174.76], ['Barcelona', 'Europe/Madrid', 41.39, 2.17],
  ['Berlín', 'Europe/Berlin', 52.52, 13.4], ['Buenos Aires', 'America/Argentina/Buenos_Aires', -34.6, -58.38], ['Caracas', 'America/Caracas', 10.48, -66.9],
  ['Chicago', 'America/Chicago', 41.88, -87.63], ['Ciudad de Guatemala', 'America/Guatemala', 14.63, -90.51], ['Ciudad de México', 'America/Mexico_City', 19.43, -99.13],
  ['Ciudad de Panamá', 'America/Panama', 8.98, -79.52], ['Delhi', 'Asia/Kolkata', 28.61, 77.21], ['Dubái', 'Asia/Dubai', 25.2, 55.27],
  ['El Cairo', 'Africa/Cairo', 30.04, 31.24], ['Estambul', 'Europe/Istanbul', 41.01, 28.98], ['Guayaquil', 'America/Guayaquil', -2.19, -79.89],
  ['Hong Kong', 'Asia/Hong_Kong', 22.32, 114.17], ['Honolulu', 'Pacific/Honolulu', 21.31, -157.86], ['Johannesburgo', 'Africa/Johannesburg', -26.2, 28.05],
  ['La Habana', 'America/Havana', 23.11, -82.37], ['La Paz', 'America/La_Paz', -16.5, -68.15], ['Lagos', 'Africa/Lagos', 6.52, 3.38], ['Las Palmas', 'Atlantic/Canary', 28.12, -15.43],
  ['Lima', 'America/Lima', -12.05, -77.04], ['Lisboa', 'Europe/Lisbon', 38.72, -9.14], ['Londres', 'Europe/London', 51.51, -.13], ['Los Ángeles', 'America/Los_Angeles', 34.05, -118.24],
  ['Madrid', 'Europe/Madrid', 40.42, -3.7], ['Managua', 'America/Managua', 12.11, -86.24], ['Miami', 'America/New_York', 25.76, -80.19], ['Montevideo', 'America/Montevideo', -34.9, -56.16],
  ['Moscú', 'Europe/Moscow', 55.76, 37.62], ['Nueva York', 'America/New_York', 40.71, -74.01], ['París', 'Europe/Paris', 48.86, 2.35], ['Pekín', 'Asia/Shanghai', 39.9, 116.41],
  ['Quito', 'America/Guayaquil', -.18, -78.47], ['Roma', 'Europe/Rome', 41.9, 12.5], ['San José', 'America/Costa_Rica', 9.93, -84.08], ['San Juan', 'America/Puerto_Rico', 18.47, -66.11],
  ['San Salvador', 'America/El_Salvador', 13.69, -89.22], ['Santiago', 'America/Santiago', -33.45, -70.67], ['Santo Domingo', 'America/Santo_Domingo', 18.49, -69.93],
  ['São Paulo', 'America/Sao_Paulo', -23.55, -46.63], ['Singapur', 'Asia/Singapore', 1.35, 103.82], ['Sídney', 'Australia/Sydney', -33.87, 151.21],
  ['Tegucigalpa', 'America/Tegucigalpa', 14.07, -87.19], ['Tokio', 'Asia/Tokyo', 35.68, 139.65], ['Toronto', 'America/Toronto', 43.65, -79.38],
].map(([name, tz, lat, lng]) => ({ name, tz, lat, lng })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
const cityByName = name => CITIES.find(c => c.name === name);

// ---------- Zonas horarias ----------
const formatters = new Map(), offsets = new Map();
function offsetOf(ms, tz) {
  const slot = Math.floor(ms / (15 * MIN)), key = tz + slot;
  if (offsets.has(key)) return offsets.get(key);
  if (!formatters.has(tz)) formatters.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const at = slot * 15 * MIN;
  const p = Object.fromEntries(formatters.get(tz).formatToParts(at).map(x => [x.type, +x.value]));
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at;
  if (offsets.size > 5000) offsets.clear();
  offsets.set(key, offset);
  return offset;
}
// Fecha cuyos getters UTC dan la hora local de la zona.
const local = (ms, tz) => new Date(ms + offsetOf(ms, tz));
function fromLocal(y, m, d, tz, h = 0, min = 0) {
  const wall = Date.UTC(y, m, d, h, min), guess = wall - offsetOf(wall, tz);
  return wall - offsetOf(guess, tz);
}

// ---------- Estado ----------
const KEY = 'reloj-astronomico';
const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
function guessCity() {
  const now = Date.now();
  return cityByName({ 'America/Bogota': 'Bogotá', 'America/New_York': 'Nueva York', 'Europe/Madrid': 'Madrid', 'America/Guayaquil': 'Quito' }[deviceTz])
    || CITIES.find(c => c.tz === deviceTz) || CITIES.find(c => offsetOf(now, c.tz) === -new Date().getTimezoneOffset() * MIN) || cityByName('Londres');
}
const isNum = v => typeof v === 'number' && Number.isFinite(v);
function loadState() {
  const base = { place: guessCity().name, h12: false, sweep: !matchMedia('(prefers-reduced-motion:reduce)').matches,
    cities: ['Bogotá', 'Nueva York', 'Madrid', 'Tokio', 'Sídney', 'Los Ángeles'], alarms: [],
    sw: { start: null, acc: 0, laps: [] }, tm: { total: 5 * MIN, left: 5 * MIN, end: null } };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* sin almacenamiento: valores iniciales */ }
  const { sw, tm } = saved;
  return {
    place: cityByName(saved.place) ? saved.place : base.place,
    h12: typeof saved.h12 === 'boolean' ? saved.h12 : base.h12,
    sweep: typeof saved.sweep === 'boolean' ? saved.sweep : base.sweep,
    cities: Array.isArray(saved.cities) ? saved.cities.filter(cityByName) : base.cities,
    alarms: Array.isArray(saved.alarms) ? saved.alarms.filter(a => a && /^\d\d:\d\d$/.test(a.time))
      .map(a => ({ time: a.time, name: String(a.name || ''), on: !!a.on, once: !!a.once })) : base.alarms,
    sw: sw && isNum(sw.acc) && Array.isArray(sw.laps) ? { start: isNum(sw.start) ? sw.start : null, acc: sw.acc, laps: sw.laps.filter(isNum) } : base.sw,
    tm: tm && isNum(tm.total) && isNum(tm.left) ? { total: tm.total, left: tm.left, end: isNum(tm.end) ? tm.end : null } : base.tm,
  };
}
let state = loadState();
function save(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sigue funcionando sin guardar */ }
}
const place = () => cityByName(state.place);

// ---------- Formato ----------
const clockText = (d, sec) => {
  const h = d.getUTCHours();
  return `${state.h12 ? h % 12 || 12 : pad(h)}:${pad(d.getUTCMinutes())}${sec ? ':' + pad(d.getUTCSeconds()) : ''}${state.h12 ? (h < 12 ? ' a. m.' : ' p. m.') : ''}`;
};
const at = (ms, tz = place().tz) => (ms === null ? 'Hoy no' : clockText(local(ms + 30000, tz)));
const dateFmt = opts => { const f = new Intl.DateTimeFormat('es', { timeZone: 'UTC', ...opts }); return d => f.format(d); };
const longDate = dateFmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = dateFmt({ weekday: 'short', day: 'numeric', month: 'short' });
const monthName = dateFmt({ month: 'long', year: 'numeric' });
const num = (n, digits = 0) => n.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const span = ms => { const m = Math.round(ms / MIN); return `${Math.floor(m / 60)} h ${pad(m % 60)} min`; };
const until = ms => { const h = Math.round(ms / HOUR); return h < 1 ? 'en menos de 1 hora' : h < 48 ? `en ${h} ${h === 1 ? 'hora' : 'horas'}` : `en ${Math.round(h / 24)} días`; };
const compass = az => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(az / 45) % 8];
const facts = rows => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
const stopwatchText = ms => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600);
  return `${h ? h + ':' : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)},${pad(Math.floor(ms / 10) % 100)}`;
};
const timerText = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600); return `${h ? h + ':' : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };

// ---------- Dibujo ----------
const polar = (deg, r) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)].map(v => +v.toFixed(2));
const tick = (deg, a, b, w, color = INK) => { const [x1, y1] = polar(deg, a), [x2, y2] = polar(deg, b); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}"/>`; };
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const label = (x, y, size, text, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${text}</text>`;

// Parte iluminada; en el hemisferio sur la imagen se ve girada media vuelta.
function litPath(moon, r) {
  const k = moon.illum, rx = Math.abs(1 - 2 * k) * r;
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${k > .5 ? 1 : 0} 0 ${-r}Z`;
}
const moonTurn = (moon, lat) => `rotate(${lat < 0 ? 180 : 0}) scale(${moon.elong > 180 ? -1 : 1} 1)`;
const miniMoon = (moon, lat) => `<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" fill="#1f5560"/><path d="${litPath(moon, 10)}" transform="${moonTurn(moon, lat)}" fill="#f4f1e2"/></svg>`;
const MARIA = [[-38, -30, 27, 22], [-52, 5, 20, 34], [12, -36, 18, 15], [32, -14, 19, 15], [50, -2, 11, 16], [60, -30, 9, 11], [-24, 36, 17, 12], [36, 10, 9, 12]];
const CRATERS = [[-8, 68, 7], [-26, -8, 5], [-46, -14, 3], [24, 52, 5], [6, 40, 6], [44, 42, 4], [-40, 58, 4], [8, 8, 3]];
function moonDisc(moon, lat, id) {
  const face = `<g transform="rotate(${lat < 0 ? 180 : 0})">${MARIA.map(([x, y, a, b]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#b4b8ad"/>`).join('')}${CRATERS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffef6"/><circle cx="${x + 1}" cy="${y + 1}" r="${r * .6}" fill="#cfd0c4"/>`).join('')}</g>`;
  return `<defs><clipPath id="${id}"><path d="${litPath(moon, 100)}" transform="${moonTurn(moon, lat)}"/></clipPath></defs>
    <circle r="100" fill="#164650"/><g clip-path="url(#${id})"><circle r="100" fill="#efeddf"/>${face}</g>`;
}

const SUB = 87, SR = 43;
function drawDialFace() {
  const sub = (x, y, body) => `<g transform="translate(${x} ${y})"><circle r="${SR}" fill="#d3e6e3"/><circle r="${SR}" fill="none" stroke="${INK}" stroke-opacity=".35"/>${body}</g>`;
  const names = (list, r, size) => list.map((t, i) => { const [x, y] = polar(i * 360 / list.length, r); return label(x, y, size, t); }).join('');
  const hand = (id, len) => `<g id="${id}"><path d="M-1.8 7L-1 ${-len}L1 ${-len}L1.8 7Z" fill="${INK}"/><circle r="3" fill="${INK}"/></g>`;
  $('dial').innerHTML = `<defs><linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7fbfa"/><stop offset=".5" stop-color="#8fa9a9"/><stop offset="1" stop-color="#4d6a6d"/></linearGradient>
    <clipPath id="ap"><path d="M${-SR + 3} 6A${SR - 3} ${SR - 3} 0 0 1 ${SR - 3} 6A13 13 0 0 1 18 14A18 18 0 0 0 -18 14A13 13 0 0 1 ${-SR + 3} 6Z"/></clipPath></defs>
    <ellipse cx="5" cy="9" rx="201" ry="200" fill="#07343d"/><circle r="203" fill="url(#steel)"/><circle r="192" fill="${INK}"/><circle r="189" fill="#f3f8f6"/>
    ${range(300, i => i % 5 ? tick(i * 1.2, 181, 186, .6) : tick(i * 1.2, 176, 186, i % 25 ? 1.2 : 3))}
    ${range(12, i => { const [x, y] = polar((i + 1) * 30, 153); return label(x, y, 29, i + 1, 'font-weight="500"'); })}
    ${sub(0, -SUB, `<path id="night" fill="#0e4650"/><g id="n24"></g>${range(24, i => tick(i * 15, 40, SR, i % 6 ? .7 : 1.6))}${hand('h24', 32)}`)}
    ${sub(-SUB, 0, names(['L', 'M', 'X', 'J', 'V', 'S', 'D'], 32, 13) + hand('hWeek', 22))}
    ${sub(SUB, 0, names(['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], 34.5, 10) + hand('hMonth', 26) + `<rect x="-14" y="7" width="28" height="19" rx="2" fill="#fff" stroke="${INK}"/><text id="day" y="17" font-size="16" font-weight="600"></text>`)}
    ${sub(0, SUB, `<circle r="${SR - 3}" fill="#0b3a44"/>${range(9, i => { const [x, y] = polar(i * 43 + 200, 24 + i % 3 * 6); return `<circle cx="${x}" cy="${y}" r="${.7 + i % 2 * .5}" fill="#fff"/>`; })}<g id="dialMoon" transform="scale(.27)"></g>`)}
    <g transform="translate(2 4)" opacity=".18"><g id="hS"><path d="M-7 22V-100L0 -112L7 -100V22Z"/></g><g id="mS"><path d="M-5 26V-158L0 -172L5 -158V26Z"/></g></g>
    <g id="hH"><path d="M-7 22V-100L0 -112L7 -100V22Z" fill="${INK}"/><path d="M-2.6 -50V-97L0 -102L2.6 -97V-50Z" fill="#f3f8f6"/></g>
    <g id="mH"><path d="M-5 26V-158L0 -172L5 -158V26Z" fill="${INK}"/><path d="M-1.8 -50V-155L0 -160L1.8 -155V-50Z" fill="#f3f8f6"/></g>
    <g id="sH"><path d="M-2.6 46L-.7 -180H.7L2.6 46Z" fill="${RED}"/><circle r="8" fill="${RED}"/><circle r="2.5" fill="#f3f8f6"/></g>`;
}
const turn = (id, deg) => $(id).setAttribute('transform', `rotate(${deg.toFixed(3)})`);

// ---------- Datos que cambian cada minuto ----------
let sky = null;
function dayBounds(ms, tz) {
  const d = local(ms, tz), y = d.getUTCFullYear(), m = d.getUTCMonth(), n = d.getUTCDate();
  return [fromLocal(y, m, n, tz), fromLocal(y, m, n + 1, tz)];
}
function computeSky(ms) {
  const p = place(), [start, end] = dayBounds(ms, p.tz), id = p.name + start;
  const daily = sky && sky.id === id ? sky : { id, start, end, sun: Astro.sunDay(start, end, p.lat, p.lng), yesterday: Astro.sunDay(start - DAY, start, p.lat, p.lng), moonDay: Astro.moonDay(start, end, p.lat, p.lng) };
  const stale = !sky || !sky.phases || sky.phases[0].at <= ms || ms < sky.lastNew;
  const phases = stale ? [0, 90, 180, 270].map(angle => ({ angle, at: Astro.nextPhase(ms, angle) })).sort((a, b) => a.at - b.at) : sky.phases;
  const lastNew = stale ? Astro.prevPhase(ms, 0) : sky.lastNew;
  const season = sky && sky.season && sky.season.at > ms ? sky.season : Astro.nextSeason(ms);
  return { ...daily, phases, lastNew, season, moon: Astro.moon(ms), sunNow: Astro.sunPos(ms, p.lat, p.lng), moonNow: Astro.moonPos(ms, p.lat, p.lng) };
}
const dayLength = s => (s.alwaysUp ? DAY : s.rise === null || s.set === null ? null : s.set > s.rise ? s.set - s.rise : DAY - (s.rise - s.set));
const isPolar = s => s.rise === null && s.set === null;

function renderMinute(ms) {
  sky = computeSky(ms);
  const p = place(), d = local(ms, p.tz), { sun, moon } = sky;
  $('date').textContent = longDate(d);
  const sunLine = isPolar(sun) ? (sun.alwaysUp ? 'No se pone hoy' : 'No sale hoy') : `${at(sun.rise)} – ${at(sun.set)}`;
  const nextFull = sky.phases.find(x => x.angle === 180).at;
  $('glance').innerHTML = facts([['Luna', `${Astro.phaseName(moon.elong)}, ${num(moon.illum * 100)} %`], ['Sol', sunLine],
    ['Próxima luna llena', until(nextFull - ms)], ['Hora UTC', clockText(new Date(ms))]]);
  renderDialSky(d); renderMoon(ms); renderSun(ms); renderYear(ms, d); renderCalendar(ms);
}
function renderDialSky(d) {
  const p = place(), hourDeg = ms => { const t = local(ms, p.tz); return (t.getUTCHours() + t.getUTCMinutes() / 60) * 15 + 180; };
  const { sun } = sky, r = SR - 1;
  let night = '';
  if (sun.rise !== null && sun.set !== null) {
    const a = hourDeg(sun.set), b = hourDeg(sun.rise), large = ((b - a) % 360 + 360) % 360 > 180 ? 1 : 0;
    night = `M0 0L${polar(a, r)}A${r} ${r} 0 ${large} 1 ${polar(b, r)}Z`;
  } else if (isPolar(sun) && !sun.alwaysUp) night = `M0 ${-r}A${r} ${r} 0 1 1 -.01 ${-r}Z`;
  $('night').setAttribute('d', night);
  // 0 h abajo, 12 h arriba: el arco de día queda en la mitad superior.
  $('n24').innerHTML = [['12', 0, -32], ['18', 30, -8], ['0', 0, 32], ['6', -32, -8]].map(([t, x, y]) => label(x, y, 11, t, t === '0' ? 'style="fill:#fff"' : `style="paint-order:stroke;stroke:#d3e6e3;stroke-width:3px"`)).join('');
  turn('hWeek', (d.getUTCDay() + 6) % 7 * 360 / 7);
  turn('hMonth', d.getUTCMonth() * 30);
  $('day').textContent = d.getUTCDate();
  $('dialMoon').innerHTML = moonDisc(sky.moon, p.lat, 'litSmall');
}
function renderMoon(ms) {
  const p = place(), { moon, moonDay, moonNow } = sky, name = Astro.phaseName(moon.elong);
  $('phase').textContent = name;
  $('bigMoon').innerHTML = moonDisc(moon, p.lat, 'litBig');
  $('bigMoon').setAttribute('aria-label', `${name}, iluminada al ${num(moon.illum * 100)} %`);
  const isUp = moonNow.alt > -.833;
  $('moonFacts').innerHTML = facts([['Iluminación', num(moon.illum * 100, 1) + ' %'], ['Edad', num((ms - sky.lastNew) / DAY, 1) + ' días'],
    ['Sale', at(moonDay.rise)], ['Se pone', at(moonDay.set)], ['Distancia', num(moon.dist) + ' km'],
    ['Ahora', isUp ? `A ${num(moonNow.alt)}°, hacia el ${compass(moonNow.az)}` : 'Bajo el horizonte']]);
  $('phases').innerHTML = sky.phases.map(x => `<div>${miniMoon(Astro.moon(x.at), p.lat)}<b>${Astro.phaseName(x.angle)}</b>${shortDate(local(x.at, p.tz))}<br>${at(x.at)}</div>`).join('');
}
let monthShift = 0, calKey = '';
function renderCalendar(ms) {
  const p = place(), d = local(ms, p.tz), first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monthShift, 1));
  const y = first.getUTCFullYear(), m = first.getUTCMonth(), key = [p.name, y, m, d.getUTCDate(), monthShift].join();
  if (key === calKey) return;
  calKey = key;
  $('month').textContent = cap(monthName(first));
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
  const quarterOf = ms2 => Math.floor(Astro.moon(ms2).elong / 90);
  $('cal').innerHTML = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('') + range(lead, () => '<span></span>') + range(days, i => {
    const a = fromLocal(y, m, i + 1, p.tz), b = fromLocal(y, m, i + 2, p.tz), qa = quarterOf(a), qb = quarterOf(b);
    const moon = Astro.moon((a + b) / 2), name = qa !== qb ? Astro.phaseName(qb * 90) : Astro.phaseName(Math.min(Math.max(moon.elong, qa * 90 + 7), qa * 90 + 83));
    const today = !monthShift && i + 1 === d.getUTCDate();
    return `<div class="${today ? 't' : qa !== qb ? 'k' : ''}" title="${name}">${i + 1}${miniMoon(moon, p.lat)}</div>`;
  });
}
function renderSun(ms) {
  const { sun, sunNow, yesterday } = sky, len = dayLength(sun), prev = dayLength(yesterday);
  $('sunTitle').textContent = isPolar(sun) ? (sun.alwaysUp ? 'Hoy el Sol no se pone' : 'Hoy el Sol no sale') : len === null ? 'Hoy el Sol cruza el horizonte una vez' : `Hoy hay ${span(len)} de luz`;
  const change = len !== null && prev !== null ? Math.round((len - prev) / 1000) : null;
  const eq = Astro.equationOfTime(ms);
  $('sunFacts').innerHTML = facts([['Amanece', at(sun.dawn)], ['Sale el Sol', at(sun.rise)], ['Mediodía solar', at(sun.noon)], ['Se pone', at(sun.set)], ['Anochece', at(sun.dusk)],
    ['Hora dorada (tarde)', sun.goldenStart === null || sun.set === null ? 'Hoy no' : `${at(sun.goldenStart)} – ${at(sun.set)}`],
    ['Ahora', sunNow.alt > -.833 ? `A ${num(sunNow.alt)}°, hacia el ${compass(sunNow.az)}` : 'Bajo el horizonte'],
    ['Luz respecto a ayer', change === null ? 'Sin dato' : `${change < 0 ? '−' : '+'}${Math.floor(Math.abs(change) / 60)} min ${pad(Math.abs(change) % 60)} s`],
    ['Ecuación del tiempo', `${eq < 0 ? '−' : '+'}${num(Math.abs(eq), 1)} min`]]);
  drawCurve(ms);
}
function drawCurve(ms) {
  const svg = $('curve'), W = svg.clientWidth, H = 260, p = place();
  if (!W || !sky) return;
  const { start, end } = sky, base = H - 28;
  const X = t => (t - start) / (end - start) * W, Y = alt => (90 - alt) / 180 * (base - 8) + 8;
  const pts = Array.from({ length: 97 }, (_, i) => { const t = start + (end - start) * i / 96; return [X(t).toFixed(1), Y(Astro.sunPos(t, p.lat, p.lng).alt).toFixed(1)]; });
  const horizon = Y(0), area = `M0 ${horizon}L${pts.map(q => q.join(' ')).join('L')}L${W} ${horizon}Z`, x = X(ms), y = Y(sky.sunNow.alt), up = sky.sunNow.alt > -.833;
  const hours = W < 500 ? [6, 12, 18] : [3, 6, 9, 12, 15, 18, 21];
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><clipPath id="up"><rect width="${W}" height="${horizon}"/></clipPath><clipPath id="dn"><rect y="${horizon}" width="${W}" height="${H}"/></clipPath></defs>
    <path d="${area}" fill="#ffc9a8" clip-path="url(#up)"/><path d="${area}" fill="#0e4650" clip-path="url(#dn)"/><line x2="${W}" y1="${horizon}" y2="${horizon}" stroke="${INK}" stroke-width="1.5"/>
    ${hours.map(h => `<text x="${h / 24 * W}" y="${H - 6}" text-anchor="middle">${state.h12 ? `${h % 12 || 12} ${h < 12 ? 'a. m.' : 'p. m.'}` : h + ':00'}</text>`).join('')}
    <line x1="${x}" x2="${x}" y1="8" y2="${base}" stroke="#d92c14" stroke-dasharray="3 4"/><circle cx="${x}" cy="${y}" r="13" fill="${up ? RED : '#f3f8f6'}" stroke="#d92c14" stroke-width="3"/>`;
}
const SIGNS = ['Aries', 'Tauro', 'Géminis', 'Cáncer', 'Leo', 'Virgo', 'Libra', 'Escorpio', 'Sagitario', 'Capricornio', 'Acuario', 'Piscis'];
function renderYear(ms, d) {
  const p = place(), y = d.getUTCFullYear(), total = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / DAY;
  const dayNo = Math.floor((d - Date.UTC(y, 0, 1)) / DAY) + 1, done = (d - Date.UTC(y, 0, 1)) / DAY / total;
  const quarter = sky.season.angle / 90, seasons = ['Primavera', 'Verano', 'Otoño', 'Invierno'], shift = p.lat < 0 ? 2 : 0;
  const iso = Astro.isoWeek(y, d.getUTCMonth() + 1, d.getUTCDate()), off = offsetOf(ms, p.tz) / MIN, sid = Astro.siderealDeg(ms, p.lng) / 15;
  $('yearTitle').textContent = `${y} va por el ${num(done * 100, 1)} %`;
  $('yearBar').style.width = done * 100 + '%';
  // Cerca del ecuador no hay cuatro estaciones: solo se nombra el evento astronómico.
  const seasonRow = Math.abs(p.lat) < 23.4 ? [] : [['Estación', seasons[(quarter + 3 + shift) % 4]]];
  $('yearFacts').innerHTML = facts([['Día del año', `${dayNo} de ${total}`], ['Quedan', total - dayNo === 1 ? '1 día' : `${total - dayNo} días`], ['Semana', `${iso.week} de ${iso.year}`], ...seasonRow,
    [['Equinoccio de marzo', 'Solsticio de junio', 'Equinoccio de septiembre', 'Solsticio de diciembre'][quarter], `${shortDate(local(sky.season.at, p.tz))}, ${at(sky.season.at)}`],
    ['Sol en', SIGNS[Math.floor(Astro.sun(ms).lon / 30)]], ['Zona horaria', `UTC${off < 0 ? '−' : '+'}${Math.floor(Math.abs(off) / 60)}${off % 60 ? ':' + pad(Math.abs(off) % 60) : ''}`],
    ['Año bisiesto', total === 366 ? 'Sí' : 'No'], ['Hora sidérea', `${pad(Math.floor(sid))}:${pad(Math.floor(sid % 1 * 60))}`],
    ['Día juliano', num(ms / DAY + 2440587.5, 2)], ['Tiempo Unix', '<span id="unix"></span>']]);
}

// ---------- Reloj mundial ----------
function renderWorld(ms) {
  const here = local(ms, place().tz), dayOf = d => Math.floor(d / DAY);
  $('cities').innerHTML = state.cities.map(name => {
    const c = cityByName(name), d = local(ms, c.tz), min = d.getUTCMinutes(), h = d.getUTCHours();
    const gap = (offsetOf(ms, c.tz) - offsetOf(ms, place().tz)) / HOUR, diff = dayOf(d) - dayOf(here), isDay = Astro.sunPos(ms, c.lat, c.lng).alt > -.833;
    const face = isDay ? '#f3f8f6' : '#082c34', ink = isDay ? INK : '#f3f8f6';
    const when = `${diff > 0 ? 'Mañana' : diff < 0 ? 'Ayer' : 'Hoy'}, ${gap ? `${gap > 0 ? '+' : '−'}${num(Math.abs(gap), gap % 1 ? 1 : 0)} h` : 'misma hora'}`;
    return `<li><svg viewBox="-50 -50 100 100" role="img" aria-label="${isDay ? 'De día' : 'De noche'}"><circle r="48" fill="${face}"/>${range(12, i => tick(i * 30, 39, 44, i % 3 ? 1.5 : 3.5, ink))}${tick(h * 30 + min / 2, -6, 23, 5, ink)}${tick(min * 6, -6, 36, 3, ink)}<circle r="4" fill="${RED}"/></svg>
      <div>${name}<b>${clockText(d)}</b><small>${when}, ${isDay ? 'de día' : 'de noche'}</small></div><button data-rm="${name}" aria-label="Quitar ${name}">×</button></li>`;
  }).join('');
}
function renderAddList() {
  $('add').innerHTML = '<option value="">Elige ciudad</option>' + CITIES.filter(c => !state.cities.includes(c.name)).map(c => `<option>${c.name}</option>`).join('');
}

// ---------- Sonido y avisos ----------
let audio = null, beeper = null, ringing = null;
function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio = audio || new Ctx();
  if (audio.state === 'suspended') audio.resume().catch(() => { /* se reintenta en el próximo toque */ });
}
function beep() {
  if (!audio || audio.state !== 'running') return;
  [0, .18, .36].forEach(delay => {
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + delay;
    osc.frequency.value = 880; gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(.35, t + .01); gain.gain.exponentialRampToValueAtTime(.0001, t + .14);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + .15);
  });
}
function ring(text, alarmName) {
  clearInterval(beeper);
  ringing = alarmName;
  $('ringText').textContent = text;
  $('snooze').hidden = alarmName === null;
  $('ring').hidden = false;
  beep(); beeper = setInterval(beep, 1000);
}
function stopRing() { clearInterval(beeper); $('ring').hidden = true; }

// ---------- Alarmas ----------
function renderAlarms() {
  $('alarms').replaceChildren(...state.alarms.map((a, i) => {
    const li = document.createElement('li'), time = document.createElement('b'), name = document.createElement('span'), toggle = document.createElement('button'), del = document.createElement('button');
    const [h, m] = a.time.split(':');
    li.className = a.on ? '' : 'off';
    time.textContent = clockText(new Date(Date.UTC(2000, 0, 1, h, m))); name.textContent = a.name;
    toggle.textContent = a.on ? 'Activa' : 'Apagada'; toggle.setAttribute('aria-pressed', a.on);
    toggle.onclick = () => { save({ alarms: state.alarms.map((x, j) => (j === i ? { ...x, on: !x.on } : x)) }); renderAlarms(); };
    del.textContent = '×'; del.setAttribute('aria-label', `Borrar alarma ${a.time}`);
    del.onclick = () => { save({ alarms: state.alarms.filter((_, j) => j !== i) }); renderAlarms(); };
    li.append(time, name, toggle, del);
    return li;
  }));
}
const addAlarm = alarm => { save({ alarms: [...state.alarms, alarm].sort((a, b) => a.time.localeCompare(b.time)) }); renderAlarms(); };
const MAX_CATCH_UP = 5;            // minutos perdidos si el navegador durmió la pestaña
let lastMinute = Math.floor(Date.now() / MIN);
function checkAlarms(ms) {
  const minute = Math.floor(ms / MIN);
  for (let m = Math.max(lastMinute + 1, minute - MAX_CATCH_UP); m <= minute; m++) {
    const time = local(m * MIN, place().tz).toISOString().slice(11, 16), due = state.alarms.filter(a => a.on && a.time === time);
    if (!due.length) continue;
    const name = due.map(a => a.name).filter(Boolean).join(', ');
    ring(`${name || 'Alarma'}, ${clockText(local(m * MIN, place().tz))}`, name);
    save({ alarms: state.alarms.filter(a => !(a.once && due.includes(a))) }); renderAlarms();
  }
  lastMinute = minute;
}

// ---------- Cronómetro y temporizador ----------
const swTime = ms => state.sw.acc + (state.sw.start === null ? 0 : Math.max(0, ms - state.sw.start));
function renderStopwatch() {
  const { start, laps } = state.sw, on = start !== null;
  $('swGo').textContent = on ? 'Parar' : swTime(0) ? 'Seguir' : 'Iniciar';
  $('swLap').disabled = !on; $('swReset').disabled = !on && !state.sw.acc;
  $('laps').innerHTML = laps.map((t, i) => `<li><span>Vuelta ${i + 1}</span>${stopwatchText(t - (laps[i - 1] || 0))}<b>${stopwatchText(t)}</b></li>`).reverse().join('');
}
const tmLeft = ms => (state.tm.end === null ? state.tm.left : Math.max(0, state.tm.end - ms));
function renderTimer() {
  const { end, left, total } = state.tm;
  $('tmGo').textContent = end !== null ? 'Pausar' : left < total && left > 0 ? 'Seguir' : 'Iniciar';
  $('tmGo').disabled = end === null && !total;
}
function setTimer(total) { save({ tm: { total, left: total, end: null } }); renderTimer(); }

// ---------- Bucle ----------
let lastSecond = 0, shownMinute = 0;
function renderHands(ms) {
  const d = local(ms, place().tz), sec = d.getUTCSeconds() + (state.sweep ? d.getUTCMilliseconds() / 1000 : 0);
  const min = d.getUTCMinutes() + sec / 60, hour = d.getUTCHours() + min / 60;
  turn('sH', sec * 6);
  ['mH', 'mS'].forEach(id => turn(id, min * 6)); ['hH', 'hS'].forEach(id => turn(id, hour * 30));
  turn('h24', hour * 15 + 180);
}
function renderSecond(ms) {
  const d = local(ms, place().tz), h = d.getUTCHours(), cells = s => [...s].map(c => `<b>${c}</b>`).join('');
  $('digital').innerHTML = `${cells(state.h12 ? String(h % 12 || 12) : pad(h))}<i>:</i>${cells(pad(d.getUTCMinutes()))}<i>:</i><span class="s" style="display:flex">${cells(pad(d.getUTCSeconds()))}</span>${state.h12 ? `<small>${h < 12 ? 'a. m.' : 'p. m.'}</small>` : ''}`;
  const minute = Math.floor(ms / MIN);
  if (minute !== shownMinute) { shownMinute = minute; renderMinute(ms); renderWorld(ms); }
  $('unix').textContent = Math.floor(ms / 1000);
  checkAlarms(ms);
  if (state.tm.end !== null && state.tm.end <= ms) { setTimer(state.tm.total); ring('Se acabó el tiempo', null); }
}
function update() {
  const ms = Date.now(), second = Math.floor(ms / 1000);
  if (second !== lastSecond) { lastSecond = second; renderSecond(ms); renderHands(ms); }
  $('tm').textContent = timerText(tmLeft(ms));
  $('sw').textContent = stopwatchText(swTime(ms));
  return ms;
}
function frame() { const ms = update(); if (state.sweep) renderHands(ms); requestAnimationFrame(frame); }
function refresh() { shownMinute = lastSecond = 0; update(); renderAlarms(); }
function renderOptions() {
  $('fmt').textContent = state.h12 ? 'Usar 24 horas' : 'Usar 12 horas';
  $('sweep').textContent = state.sweep ? 'Segundero a saltos' : 'Segundero continuo';
}

// ---------- Eventos ----------
$('place').innerHTML = CITIES.map(c => `<option>${c.name}</option>`).join('');
$('place').value = state.place;
$('place').onchange = e => { save({ place: e.target.value }); refresh(); };
$('fmt').onclick = () => { save({ h12: !state.h12 }); renderOptions(); refresh(); };
$('sweep').onclick = () => { save({ sweep: !state.sweep }); renderOptions(); };
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $('hero').requestFullscreen()).catch(() => { $('full').hidden = true; });
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
const moveMonth = shift => { monthShift = shift; renderCalendar(Date.now()); };
$('prev').onclick = () => moveMonth(monthShift - 1); $('next').onclick = () => moveMonth(monthShift + 1); $('today').onclick = () => moveMonth(0);
$('add').onchange = e => { if (!e.target.value) return; save({ cities: [...state.cities, e.target.value] }); renderAddList(); renderWorld(Date.now()); };
$('cities').onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; save({ cities: state.cities.filter(c => c !== b.dataset.rm) }); renderAddList(); renderWorld(Date.now()); };
$('alarmForm').onsubmit = e => {
  e.preventDefault();
  if (!/^\d\d:\d\d$/.test($('alarmTime').value)) return;
  addAlarm({ time: $('alarmTime').value, name: $('alarmName').value.trim(), on: true, once: false });
  $('alarmName').value = '';
};
$('stopRing').onclick = stopRing;
$('snooze').onclick = () => { addAlarm({ time: local(Date.now() + 5 * MIN, place().tz).toISOString().slice(11, 16), name: ringing || 'Pospuesta', on: true, once: true }); stopRing(); };
$('swGo').onclick = () => { const now = Date.now(), { sw } = state; save({ sw: sw.start === null ? { ...sw, start: now } : { ...sw, start: null, acc: swTime(now) } }); renderStopwatch(); };
$('swLap').onclick = () => { save({ sw: { ...state.sw, laps: [...state.sw.laps, swTime(Date.now())] } }); renderStopwatch(); };
$('swReset').onclick = () => { save({ sw: { start: null, acc: 0, laps: [] } }); renderStopwatch(); };
const showTimerInputs = () => { $('tmMin').value = Math.floor(state.tm.total / MIN); $('tmSec').value = state.tm.total / 1000 % 60; };
$('presets').innerHTML = [1, 5, 10, 25].map(m => `<button data-m="${m}">${m} min</button>`).join('');
$('presets').onclick = e => { if (e.target.dataset.m) { setTimer(e.target.dataset.m * MIN); showTimerInputs(); } };
const clamp = (el, max) => Math.min(max, Math.max(0, Math.floor(+el.value) || 0));
$('tmMin').oninput = $('tmSec').oninput = () => setTimer((clamp($('tmMin'), 999) * 60 + clamp($('tmSec'), 59)) * 1000);
$('tmGo').onclick = () => { const now = Date.now(), { tm } = state; save({ tm: tm.end === null ? { ...tm, end: now + tm.left } : { ...tm, left: tmLeft(now), end: null } }); renderTimer(); };
$('tmReset').onclick = () => setTimer(state.tm.total);
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);

drawDialFace(); renderOptions(); renderAddList(); renderStopwatch(); renderTimer(); showTimerInputs(); renderAlarms(); update();
const curveObserver = new ResizeObserver(() => drawCurve(Date.now())); curveObserver.observe($('curve'));
requestAnimationFrame(frame);
setInterval(update, 1000);         // las animaciones se detienen en segundo plano; las alarmas no
}
