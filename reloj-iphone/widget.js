// Reloj Lunar: hora con segundos, fase de la Luna, Sol y calendario. Sin red: todo se calcula en el iPhone.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);   // a part with its own 0...1 room for Paths
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const moon = (x, y, d, k, lit, shade, waxing = true) => { const c = 0.276, t = (1 - 2 * Math.min(1, Math.max(0, k))) * 0.5, m = v => (waxing ? v : 1 - v);   // k: the lit share. k and waxing come from moonAt, below. The lit part is ONE Path, so that it keeps its form on a tinted or clear Home Screen
  return box(x, y, d, d, Circle({ fill: shade, width: d, height: d }), draw([["M", 0.5, 0], ["C", m(0.5 + c), 0, m(1), 0.5 - c, m(1), 0.5], ["C", m(1), 0.5 + c, m(0.5 + c), 1, 0.5, 1], ["C", m(0.5 + t * 0.5523), 1, m(0.5 + t), 0.5 + c, m(0.5 + t), 0.5], ["C", m(0.5 + t), 0.5 - c, m(0.5 + t * 0.5523), 0, 0.5, 0], ["Z"]], d, d, { fill: lit })); };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;                                           // month: 1 to 12. dayAt(2026, 11, 31) is Dec 1
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };   // each format is made 1 time: to make one is slow
const dayOf = (when, zone) => {   // NaN when there is no date: null, "", a text that is no date. Guard it, and show a dash
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;   // a day already
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};   // 1e9 to 4e9 are the seconds of 2001 to 2096. As ms they would be 5 weeks of 1970
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };   // weekday: 0 is Sunday
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));   // the weekday and the date from 1 number: "Sat, Nov 14"
const daysUntil = (when, now, zone) => dayOf(when, zone) - dayOf(now, zone);                                        // calendar days: 0 is today, 1 is tomorrow, below 0 is past
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);                                      // a forecast: daysFrom(dayOf(now, zone), 5)
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);         // the 7 days of the week that holds the day. firstWeekday: 0 Sunday, 1 Monday
const weekNumber = day => { const thursday = day - (partsOf(day).weekday + 6) % 7 + 3; return 1 + Math.floor((thursday - dayAt(partsOf(thursday).year, 1, 1)) / 7); };   // ISO 8601
const dayOfYear = day => day - dayAt(partsOf(day).year, 1, 1) + 1;
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };   // rows of 7 cells. Leave a cell empty, or faint, when inMonth is false
const weekdayLabels = (locale, firstWeekday = 0, width = "narrow") => daysFrom(3 + firstWeekday, 7).map(day => sayDay(day, locale, { weekday: width }));   // the head of the grid, in the same order
const moonPhase = k => {
  const T = k / 1236.85, E = 1 - 0.002516 * T, r = Math.PI / 180, q = Math.round((k % 1 + 1) % 1 * 4);
  const M = (2.5534 + 29.1053567 * k) * r, A = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * r, F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * r, O = (124.7746 - 1.56375588 * k) * r, s = Math.sin, c = Math.cos;
  const fix = q % 2 === 0
    ? (q ? -0.40614 : -0.4072) * s(A) + (q ? 0.17302 : 0.17241) * E * s(M) + (q ? 0.01614 : 0.01608) * s(2 * A) + (q ? 0.01043 : 0.01039) * s(2 * F) + (q ? 0.00734 : 0.00739) * E * s(A - M) - (q ? 0.00515 : 0.00514) * E * s(A + M) + (q ? 0.00209 : 0.00208) * E * E * s(2 * M)
      - 0.00111 * s(A - 2 * F) - 0.00057 * s(A + 2 * F) + 0.00056 * E * s(2 * A + M) - 0.00042 * s(3 * A) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F) - 0.00024 * E * s(2 * A - M) - 0.00017 * s(O)
    : -0.62801 * s(A) + 0.17172 * E * s(M) - 0.01183 * E * s(A + M) + 0.00862 * s(2 * A) + 0.00804 * s(2 * F) + 0.00454 * E * s(A - M) + 0.00204 * E * E * s(2 * M) - 0.0018 * s(A - 2 * F) - 0.0007 * s(A + 2 * F) - 0.0004 * s(3 * A)
      - 0.00034 * E * s(2 * A - M) + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F) - 0.00028 * E * E * s(A + 2 * M) + 0.00027 * E * s(2 * A + M) - 0.00017 * s(O)
      + (q === 1 ? 1 : -1) * (0.00306 - 0.00038 * E * c(M) + 0.00026 * c(A));
  return (2451550.09766 + 29.530588861 * k + 0.00015437 * T * T + fix - 2440587.5) * DAY - 70000;   // the tables give Terrestrial Time, which is about 70 s ahead of the clocks
};
const MOON_0 = 10962.76, MOON_MONTH = 29.530588861;   // the new moon of k = 0 (Jan 6 2000), in days since 1970, and the mean month in days: only to find the k near a moment
const MOON_NAMES = ["Luna nueva", "Luna creciente", "Cuarto creciente", "Gibosa creciente", "Luna llena", "Gibosa menguante", "Cuarto menguante", "Luna menguante"];
const nextMoonPhases = (now, n = 4) => { let k = Math.floor((now / DAY - MOON_0) / MOON_MONTH * 4) / 4 - 0.5; while (moonPhase(k) <= now) k += 0.25; return Array.from({ length: n }, (_, i) => ({ at: moonPhase(k + i / 4), name: MOON_NAMES[Math.round(((k + i / 4) % 1 + 1) % 1 * 4) % 4 * 2] })); };
const moonAt = (now, zone) => {
  const next = nextMoonPhases(now, 1)[0], q = MOON_NAMES.indexOf(next.name) / 2, k = Math.round((next.at / DAY - MOON_0) / MOON_MONTH * 4) / 4, before = moonPhase(k - 0.25);
  const turn = (((q - 1 + (now - before) / (next.at - before)) / 4) % 1 + 1) % 1, today = dayOf(now, zone);
  const name = dayOf(next.at, zone) === today ? next.name : dayOf(before, zone) === today ? MOON_NAMES[(q + 3) % 4 * 2] : MOON_NAMES[Math.floor(turn * 4) * 2 + 1];
  return { turn, lit: (1 - Math.cos(turn * 2 * Math.PI)) / 2, waxing: turn < 0.5, name };
};

const AUTO = "Según mi iPhone";
const CITIES = { "Bogotá": ["America/Bogota", 4.71, -74.07], "Barranquilla": ["America/Bogota", 10.97, -74.8], "Cali": ["America/Bogota", 3.45, -76.53], "Cartagena": ["America/Bogota", 10.39, -75.48], "Medellín": ["America/Bogota", 6.24, -75.58],
  "Asunción": ["America/Asuncion", -25.26, -57.58], "Barcelona": ["Europe/Madrid", 41.39, 2.17], "Berlín": ["Europe/Berlin", 52.52, 13.4], "Buenos Aires": ["America/Argentina/Buenos_Aires", -34.6, -58.38], "Caracas": ["America/Caracas", 10.48, -66.9],
  "Chicago": ["America/Chicago", 41.88, -87.63], "Delhi": ["Asia/Kolkata", 28.61, 77.21], "Dubái": ["Asia/Dubai", 25.2, 55.27], "Guatemala": ["America/Guatemala", 14.63, -90.51], "Guayaquil": ["America/Guayaquil", -2.19, -79.89],
  "La Habana": ["America/Havana", 23.11, -82.37], "La Paz": ["America/La_Paz", -16.5, -68.15], "Lima": ["America/Lima", -12.05, -77.04], "Lisboa": ["Europe/Lisbon", 38.72, -9.14], "Londres": ["Europe/London", 51.51, -0.13],
  "Los Ángeles": ["America/Los_Angeles", 34.05, -118.24], "Madrid": ["Europe/Madrid", 40.42, -3.7], "Managua": ["America/Managua", 12.11, -86.24], "México": ["America/Mexico_City", 19.43, -99.13], "Miami": ["America/New_York", 25.76, -80.19],
  "Montevideo": ["America/Montevideo", -34.9, -56.16], "Nueva York": ["America/New_York", 40.71, -74.01], "Panamá": ["America/Panama", 8.98, -79.52], "París": ["Europe/Paris", 48.86, 2.35], "Pekín": ["Asia/Shanghai", 39.9, 116.41],
  "Quito": ["America/Guayaquil", -0.18, -78.47], "Roma": ["Europe/Rome", 41.9, 12.5], "San José": ["America/Costa_Rica", 9.93, -84.08], "San Juan": ["America/Puerto_Rico", 18.47, -66.11], "San Salvador": ["America/El_Salvador", 13.69, -89.22],
  "Santiago": ["America/Santiago", -33.45, -70.67], "Santo Domingo": ["America/Santo_Domingo", 18.49, -69.93], "São Paulo": ["America/Sao_Paulo", -23.55, -46.63], "Sídney": ["Australia/Sydney", -33.87, 151.21], "Tegucigalpa": ["America/Tegucigalpa", 14.07, -87.19],
  "Tokio": ["Asia/Tokyo", 35.68, 139.65], "Toronto": ["America/Toronto", 43.65, -79.38] };
const MAIN = { "America/New_York": "Nueva York", "Europe/Madrid": "Madrid", "America/Guayaquil": "Quito" };   // de varias ciudades con la misma zona
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const placeOf = ctx => {
  const { option } = settingsOf(ctx), name = CITIES[option] ? option : MAIN[ctx.timeZone] || Object.keys(CITIES).find(c => CITIES[c][0] === ctx.timeZone);
  return name ? { name, zone: CITIES[name][0], lat: CITIES[name][1], lng: CITIES[name][2], away: CITIES[name][0] !== ctx.timeZone } : { name: null, zone: ctx.timeZone, lat: 0, lng: 0, away: false };
};
// Salida y puesta del Sol en ms para un día del calendario (fórmulas de NOAA). null: ese día no sale o no se pone.
const sunTimes = (day, lat, lng) => {
  const r = Math.PI / 180, s = x => Math.sin(x * r), c = x => Math.cos(x * r);
  const at = side => {
    let ms = (day + 0.5 - lng / 360) * DAY;
    for (let i = 0; i < 3; i++) {
      const T = (ms / DAY - 10957.5) / 36525, L = 280.46646 + 36000.76983 * T, M = 357.52911 + 35999.05029 * T, e = 23.4393 - 0.013 * T;
      const lon = L + 1.9146 * s(M) + 0.02 * s(2 * M) - 0.0057, ra = Math.atan2(c(e) * s(lon), c(lon)) / r, dec = Math.asin(s(e) * s(lon)) / r;
      const eq = ((L - 0.0057 - ra) % 360 + 540) % 360 - 180, cosH = (s(-0.833) - s(lat) * s(dec)) / (c(lat) * c(dec));
      if (Math.abs(cosH) > 1) return null;
      ms = (day + 0.5 - (lng + eq - side * Math.acos(cosH) / r) / 360) * DAY;
    }
    return ms;
  };
  return { rise: at(-1), set: at(1) };
};
const hms = (now, zone) => { const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: zone, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(new Date(now))) p[type] = +value; return p; };
const cap = s => s[0].toUpperCase() + s.slice(1);

const P = (light, dark) => ({ light, dark }), LIT = "#FFF3CF", SHADE = { color: "#FFFFFF", opacity: 0.2 }, LEFT = { maxWidth: "infinity", frameAlign: "leading" }, NUM = { monospacedDigit: true };
const { t, second, root: base } = system({ ground: P("#0B6170", "#0A323B"), ink: "#FFFFFF", gray: "#FFFFFFCC", accent: LIT });

const factsOf = ctx => {
  const place = placeOf(ctx), { zone, lat } = place, now = ctx.now, today = dayOf(now, zone), h12 = ctx.units?.hours === 12, south = lat < 0;
  const time = ms => formatOf("es", { timeZone: zone, hour: h12 ? "numeric" : "2-digit", minute: "2-digit", hourCycle: h12 ? "h12" : "h23" }).format(new Date(ms)).replace(/\s/g, "\u00A0");
  const noon = day => { const utc = (day + 0.5) * DAY, back = ((hms(utc, zone).hour - 12 + 36) % 24 - 12); return utc - back * 3600000; };   // mediodía local
  // La Luna se lee en momentos fijos del día, los de `timeline`: así el dibujo no cambia entre dos entradas.
  const hourNow = hms(now, zone).hour, slot = [18, 12, 7, 0].find(h => h <= hourNow), midnight = noon(today) - DAY / 2;
  const sun = place.name ? sunTimes(today, place.lat, place.lng) : { rise: null, set: null }, m = moonAt(midnight + slot * 3600000, zone), phases = nextMoonPhases(midnight, 4);
  const next = name => phases.find(p => p.name === name).at, inDays = at => { const n = daysUntil(at, now, zone); return n === 0 ? "hoy" : n === 1 ? "mañana" : "en " + n + " días"; };
  const disc = (d, day) => { const x = day === undefined || day === today ? m : moonAt(noon(day), zone); return ZStack({ width: d, height: d, label: x.name }, moon(0, 0, d, x.lit, LIT, SHADE, x.waxing !== south)); };
  return { place, zone, now, today, h12, sun, m, phases, time, inDays, disc, full: next("Luna llena"), other: phases.find(p => p.name === (m.name === "Luna llena" ? "Luna nueva" : "Luna llena")), fresh: next("Luna nueva"), lit: Math.round(m.lit * 100) + "\u00A0%", half: hourNow < 12 ? "a.\u00A0m." : "p.\u00A0m.",
    year: dayAt(partsOf(today).year + 1, 1, 1) - dayAt(partsOf(today).year, 1, 1) };
};
// La hora con segundos: un contador vivo que parte de la medianoche (o de las 12). iOS no escribe el «0:» de la primera hora,
// así que entre las 0:00 y la 1:00, en 24 horas, queda el reloj vivo de horas y minutos.
const clock = (f, font) => {
  const { hour, minute, second: sec } = hms(f.now, f.zone), h = f.h12 ? hour % 12 || 12 : hour, o = { font, weight: "bold", color: "#FFFFFF", lineLimit: 1, minScale: 0.7, accentable: true, ...NUM };
  if (h === 0) return Text(f.time(f.now), { ...o, liveClock: f.zone });
  return Text({ ...o, date: Math.floor(f.now / 1000) * 1000 - (h * 3600 + minute * 60 + sec) * 1000, style: "timer", fixedSize: font < 48 ? undefined : true, textAlign: "leading" });
};
const row = (name, value, height) => HStack({ height, spacing: 8 }, second(name, 15, { ...LEFT, minScale: 0.8 }), t(value, 15, "semibold", { ...NUM, layoutPriority: 1 }));
const sunSpan = f => (!f.place.name ? "Elige tu ciudad" : f.sun.rise === null ? "Sin salida hoy" : f.time(f.sun.rise) + " – " + f.time(f.sun.set));
const phaseLine = (f, d) => HStack({ spacing: 16, height: d, maxWidth: "infinity", frameAlign: "leading" }, f.disc(d), VStack({ align: "leading", spacing: 6, ...LEFT }, t(f.m.name, 20, "semibold"), second(f.lit + " iluminada")));
const head = f => VStack({ align: "leading", spacing: 2, height: 78, ...LEFT }, second((f.place.away ? f.place.name + ", " : "") + (f.place.away ? sayDay(f.today, "es") : cap(sayDay(f.today, "es", { weekday: "long", day: "numeric", month: "long" })))),
  HStack({ spacing: 8, align: "baseline" }, clock(f, 48), f.h12 ? second(f.half) : null));
const when = (f, at) => sayDay(dayOf(at, f.zone), "es", { weekday: "short", day: "numeric", month: "short" }) + ", " + f.time(at);
const facts = (f, h) => [row(f.place.name ? "Sol en " + f.place.name : "Sol", sunSpan(f), h), row("Luna llena", when(f, f.full), h), row("Semana " + weekNumber(f.today), "Día " + dayOfYear(f.today) + " de " + f.year, h)];
const month = (f, W, rh, d) => {
  const { year, month: mo } = partsOf(f.today), w = W / 7, cell = { width: w, height: rh };
  return VStack({ spacing: 0 }, HStack({ spacing: 0, height: 20 }, weekdayLabels("es", 1).map(x => second(x, 13, { width: w }))),
    monthGrid(year, mo, 1).map(week => HStack({ spacing: 0 }, week.map(({ day, n, inMonth }) => !inMonth ? Spacer(cell) : HStack({ ...cell, spacing: 3, cornerRadius: 8, background: day === f.today ? { color: "#000000", opacity: 0.25 } : undefined }, t(n, 13, day === f.today ? "bold" : "regular", NUM), f.disc(d, day))))));
};
const weeksIn = f => { const { year, month: mo } = partsOf(f.today); return monthGrid(year, mo, 1).length; };

widget = {
  layout: 2,
  settings: { option: { title: "Ciudad", type: "list", choices: [AUTO, ...Object.keys(CITIES)], default: AUTO } },
  initialState: {}, refreshMinutes: 180,
  // La cifra cambia de base a medianoche, a la 1, a las 12 y a las 13; la Luna y la fecha se rehacen a la vez.
  timeline(ctx) {
    const { zone } = placeOf(ctx), { minute, second: sec } = hms(ctx.now, zone), hour0 = ctx.now - (minute * 60 + sec) * 1000 - ctx.now % 1000;
    return Array.from({ length: 37 }, (_, i) => hour0 + (i + 1) * 3600000).filter(at => [0, 1, 7, 12, 13, 18].includes(hms(at, zone).hour)).map(at => ({ at, state: {} }));
  },
  render(ctx) {
    const f = factsOf(ctx), W = ctx.width - 40, H = ctx.height - 40, root = { ...base, spacing: 0, align: "leading", frameAlign: "topLeading" }, gap = Spacer({ minLength: 0 });
    const shortDate = sayDay(f.today, "es", { weekday: "short", day: "numeric", month: "short" });
    if (ctx.family === "small") return VStack(root, HStack({ spacing: 10, height: 40 }, f.disc(40), t(f.lit, 20, "semibold", LEFT)), t(f.m.name, 13, "semibold", { padding: { top: 6 }, minScale: 0.85 }), gap,
      clock(f, 28), second((f.place.away ? f.place.name : shortDate) + (f.h12 ? ", " + f.half : ""), 13, { padding: { top: 4 }, minScale: 0.8 }));
    if (ctx.family === "medium") {
      const right = { align: "trailing", spacing: 4 };
      return VStack(root, HStack({ spacing: 8, align: "top", height: 62 }, VStack({ align: "leading", spacing: 2, ...LEFT }, second(cap(shortDate) + (f.h12 ? ", " + f.half : "")), clock(f, 34)),
        VStack(right, t(f.place.name || "Sol", 13, "semibold"), second(f.place.name ? "Sale " + (f.sun.rise === null ? "—" : f.time(f.sun.rise)) : "Elige tu", 13), second(f.place.name ? "Se pone " + (f.sun.set === null ? "—" : f.time(f.sun.set)) : "ciudad", 13))), gap,
        HStack({ spacing: 12, height: 48 }, f.disc(48), VStack({ align: "leading", spacing: 6, ...LEFT }, t(f.m.name, 15, "semibold"), second(f.lit + " iluminada", 13)), VStack(right, second(f.other.name, 13), t(f.inDays(f.other.at), 13, "semibold"))));
    }
    if (ctx.family === "extraWide") {
      const w = (W - 32) / 2, rows = weeksIn(f);
      return HStack({ ...root, spacing: 32, align: "top" }, VStack({ align: "leading", spacing: 0, width: w, height: H }, head(f), gap, phaseLine(f, 80), gap, facts(f, 32), row("Luna nueva", when(f, f.fresh), 32)),
        VStack({ align: "leading", spacing: 0, width: w, height: H }, t(cap(sayDay(f.today, "es", { month: "long", year: "numeric" })), 15, "semibold", { height: 28 }), month(f, w, (H - 48) / rows, 22)));
    }
    if (ctx.family === "extraLarge") { const rows = weeksIn(f); return VStack(root, head(f), gap, phaseLine(f, 72), gap, month(f, W, 192 / rows, 20), gap, facts(f, 28), row("Luna nueva", when(f, f.fresh), 28)); }
    const nights = daysFrom(f.today + 1, 7);
    return VStack(root, head(f), gap, phaseLine(f, 72), gap, HStack({ spacing: 0, height: 50 }, nights.map((day, i) => [i ? Spacer({ minLength: 0 }) : null, VStack({ spacing: 4, width: 30 }, f.disc(28, day), second(sayDay(day, "es", { weekday: "narrow" }), 13))])), gap, facts(f, 26));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const f = factsOf(ctx); return VStack({ spacing: 2 }, Icon("moon", { font: 20, style: "fill", label: "Luna" }), Text(f.lit, { font: 13, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const f = factsOf(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT }, Text(f.m.name + ", " + f.lit, { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 }), Text(f.other.name + " " + f.inDays(f.other.at), { font: 15, lineLimit: 1, minScale: 0.6 }), Text("Sol " + sunSpan(f), { font: 15, lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const f = factsOf(ctx); return Text(f.m.name + ", " + f.lit); },
  },
};
