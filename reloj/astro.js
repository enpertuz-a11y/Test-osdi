// Posición del Sol y la Luna (series abreviadas de Jean Meeus, «Astronomical Algorithms»).
// Todas las horas son milisegundos UTC; todos los ángulos, grados.
const Astro = (() => {
  const RAD = Math.PI / 180, DAY = 86400000, MIN = 60000;
  const DELTA_T = 69000;            // TT − UT aproximado para esta década
  const HORIZON = -0.833;           // refracción + semidiámetro
  const EARTH_RADIUS = 6378.14;
  const SCAN_STEP = 10 * MIN;
  const sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD);
  const mod = (x, n) => ((x % n) + n) % n;
  const wrap = d => mod(d + 180, 360) - 180;
  const century = ms => ((ms + DELTA_T) / DAY - 10957.5) / 36525;

  // [coeficiente, D, M, M', F]
  const LON = [[6.288774,0,0,1,0],[1.274027,2,0,-1,0],[.658314,2,0,0,0],[.213618,0,0,2,0],[-.185116,0,1,0,0],
    [-.114332,0,0,0,2],[.058793,2,0,-2,0],[.057066,2,-1,-1,0],[.053322,2,0,1,0],[.045758,2,-1,0,0],
    [-.040923,0,1,-1,0],[-.03472,1,0,0,0],[-.030383,0,1,1,0],[.015327,2,0,0,-2],[-.012528,0,0,1,2],
    [.01098,0,0,1,-2],[.010675,4,0,-1,0],[.010034,0,0,3,0],[.008548,4,0,-2,0],[-.007888,2,1,-1,0],
    [-.006766,2,1,0,0],[-.005163,1,0,-1,0]];
  const LAT = [[5.128122,0,0,0,1],[.280602,0,0,1,1],[.277693,0,0,1,-1],[.173237,2,0,0,-1],[.055413,2,0,-1,1],
    [.046271,2,0,-1,-1],[.032573,2,0,0,1],[.017198,0,0,2,1]];
  const DIST = [[-20905.355,0,0,1,0],[-3699.111,2,0,-1,0],[-2955.968,2,0,0,0],[-569.925,0,0,2,0],[48.888,0,1,0,0],
    [246.158,2,0,-2,0],[-152.138,2,-1,-1,0],[-170.733,2,0,1,0],[-204.586,2,-1,0,0],[-129.62,0,1,-1,0],
    [108.743,1,0,0,0],[104.755,0,1,1,0]];

  function sun(ms) {
    const T = century(ms);
    const L0 = 280.46646 + 36000.76983 * T, M = 357.52911 + 35999.05029 * T;
    const C = (1.914602 - .004817 * T) * sin(M) + .019993 * sin(2 * M) + .000289 * sin(3 * M);
    const U = T + 1;                // siglos desde 1900: perturbaciones de Venus, Júpiter y la Luna
    const P = .00134 * cos(153.23 + 22518.7541 * U) + .00154 * cos(216.57 + 45037.5082 * U)
      + .002 * cos(312.69 + 32964.3577 * U) + .00178 * sin(350.74 + 445267.1142 * U)
      + .00179 * sin(231.19 + 20.2 * U);
    const lon = mod(L0 + C + P - .00569 - .00478 * sin(125.04 - 1934.136 * T), 360);
    return { lon, lat: 0, L0: mod(L0, 360) };
  }

  function moon(ms) {
    const T = century(ms);
    const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
    const Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
    const sum = (rows, fn) => rows.reduce((s, [c, d, m, p, f]) => s + c * fn(d * D + m * M + p * Mp + f * F), 0);
    const lon = mod(218.3164477 + 481267.88123421 * T + sum(LON, sin), 360);
    const lat = sum(LAT, sin), dist = 385000.56 + sum(DIST, cos);
    const elong = mod(lon - sun(ms).lon, 360);
    const illum = (1 - cos(elong) * cos(lat)) / 2;
    return { lon, lat, dist, elong, illum };
  }

  const obliquity = ms => 23.43929 - .0130042 * century(ms);
  function equatorial(ms, { lon, lat }) {
    const e = obliquity(ms);
    const ra = Math.atan2(sin(lon) * cos(e) - Math.tan(lat * RAD) * sin(e), cos(lon)) / RAD;
    const dec = Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / RAD;
    return { ra: mod(ra, 360), dec };
  }
  const siderealDeg = (ms, lng) => mod(280.46061837 + 360.98564736629 * (ms / DAY - 10957.5) + lng, 360);
  function horizontal(ms, body, lat, lng) {
    const { ra, dec } = equatorial(ms, body), H = siderealDeg(ms, lng) - ra;
    const alt = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / RAD;
    const az = mod(Math.atan2(sin(H), cos(H) * sin(lat) - Math.tan(dec * RAD) * cos(lat)) / RAD + 180, 360);
    return { alt, az };
  }
  const sunPos = (ms, lat, lng) => horizontal(ms, sun(ms), lat, lng);
  function moonPos(ms, lat, lng) {
    const m = moon(ms), h = horizontal(ms, m, lat, lng);
    return { az: h.az, alt: h.alt - Math.asin(EARTH_RADIUS / m.dist * cos(h.alt)) / RAD };
  }

  function bisect(fn, lo, hi) {
    const up = fn(hi) > 0;
    let a = lo, b = hi;
    while (b - a > 500) { const mid = (a + b) / 2; if ((fn(mid) > 0) === up) b = mid; else a = mid; }
    return Math.round((a + b) / 2);
  }
  // Primer cruce ascendente y descendente de una altitud entre dos instantes.
  function crossings(altAt, start, end, h0) {
    const fn = t => altAt(t) - h0;
    let rise = null, set = null, prev = fn(start);
    for (let t = start; t < end; t += SCAN_STEP) {
      const next = Math.min(t + SCAN_STEP, end), value = fn(next);
      if (prev <= 0 && value > 0 && rise === null) rise = bisect(fn, t, next);
      if (prev > 0 && value <= 0 && set === null) set = bisect(fn, t, next);
      prev = value;
    }
    return { rise, set };
  }
  function sunDay(start, end, lat, lng) {
    const altAt = t => sunPos(t, lat, lng).alt;
    const { rise, set } = crossings(altAt, start, end, HORIZON);
    const civil = crossings(altAt, start, end, -6), golden = crossings(altAt, start, end, 6);
    const middle = (start + end) / 2;
    const noon = middle - wrap(siderealDeg(middle, lng) - equatorial(middle, sun(middle)).ra) / 360 * DAY;
    return { rise, set, dawn: civil.rise, dusk: civil.set, goldenEnd: golden.rise, goldenStart: golden.set,
      noon, noonAlt: altAt(noon), alwaysUp: rise === null && set === null && altAt(noon) > HORIZON };
  }
  const moonDay = (start, end, lat, lng) => crossings(t => moonPos(t, lat, lng).alt, start, end, HORIZON);

  function nextAngle(angleAt, target, ms, step, limit) {
    const fn = t => wrap(angleAt(t) - target);
    for (let t = ms; t < ms + limit; t += step) {
      const a = fn(t), b = fn(t + step);
      if (a <= 0 && b > 0 && b - a < 180) return bisect(fn, t, t + step);
    }
    return null;
  }
  const nextPhase = (ms, target) => nextAngle(t => moon(t).elong, target, ms, DAY, 32 * DAY);
  function prevPhase(ms, target) {
    for (const back of [15, 31]) {
      const found = nextPhase(ms - back * DAY, target);
      if (found !== null && found <= ms) return found;
    }
    return null;
  }
  const nextSeason = ms => [0, 90, 180, 270]
    .map(angle => ({ angle, at: nextAngle(t => sun(t).lon, angle, ms, 5 * DAY, 370 * DAY) }))
    .reduce((a, b) => (b.at < a.at ? b : a));

  // Minutos que el sol verdadero va por delante del reloj medio.
  const equationOfTime = ms => {
    const s = sun(ms);
    return wrap(s.L0 - .0057183 - equatorial(ms, s).ra) * 4;
  };

  const PHASES = ['Luna nueva', 'Luna creciente', 'Cuarto creciente', 'Gibosa creciente',
    'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Luna menguante'];
  const HALF_DAY_ARC = 6.1;         // la elongación avanza unos 12,2° al día
  function phaseName(elong) {
    const quarter = Math.round(elong / 90);
    if (Math.abs(elong - quarter * 90) <= HALF_DAY_ARC) return PHASES[(quarter % 4) * 2];
    return PHASES[Math.floor(elong / 90) * 2 + 1];
  }

  function isoWeek(y, m, d) {
    const date = Date.UTC(y, m - 1, d), weekday = (new Date(date).getUTCDay() + 6) % 7;
    const thursday = date + (3 - weekday) * DAY, year = new Date(thursday).getUTCFullYear();
    return { year, week: 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)) };
  }

  return { sun, moon, sunPos, moonPos, sunDay, moonDay, nextPhase, prevPhase, nextSeason,
    equationOfTime, siderealDeg, phaseName, isoWeek };
})();
if (typeof module !== 'undefined') module.exports = Astro;
