const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const SEG7 = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g", C: "afed", F: "afeg" };
const seg7w = (h, text, lean = 0.08) => (String(text) || " ").split("").reduce((w, c) => w + (c === ":" ? 0.3 : 0.72) * h, (lean - 0.16) * h);   // the width that seg7 takes, to center it: x = (W - seg7w(h, text)) / 2
const seg7 = (x, y, h, text, lit, unlit, lean = 0.08) => { const s = String(text) || " ", w = seg7w(h, s, lean), k = h * 0.065, g = h * 0.018, on = [], off = []; let X = 0;   // 7-segment digits of height h: 0-9, colon, dash, blank. lit and unlit are fills (unlit: the lit color at 8 to 12%, or null). lean: 0 is upright. 1 Path for the lit bars and 1 for the unlit ones, up to 4 digits
  const six = (to, pts) => pts.forEach((q, i) => to.push([i ? "L" : "M", Math.round((q[0] + (h - q[1]) * lean) / w * 1e4) / 1e4, Math.round(q[1] / h * 1e4) / 1e4]));   // each bar has 6 corners
  const bar = (to, a, b, c, d) => six(to, a === c ? [[a, b + g], [a + k, b + g + k], [a + k, d - g - k], [a, d - g], [a - k, d - g - k], [a - k, b + g + k]] : [[a + g, b], [a + g + k, b - k], [c - g - k, b - k], [c - g, b], [c - g - k, b + k], [a + g + k, b + k]]);
  for (const c of s) { if (c === ":") { for (const m of [0.32 * h, 0.68 * h]) six(on, [[X, m - k], [X + 2 * k, m - k], [X + 2 * k, m], [X + 2 * k, m + k], [X, m + k], [X, m]]); X += 0.3 * h; continue; }
    const L = X + k, R = X + 0.56 * h - k, T = k, M = h / 2, B = h - k, at = { a: [L, T, R, T], b: [R, T, R, M], c: [R, M, R, B], d: [L, B, R, B], e: [L, M, L, B], f: [L, T, L, M], g: [L, M, R, M] };
    for (const n in at) bar((SEG7[c] || "").includes(n) ? on : off, ...at[n]); X += 0.72 * h; }
  const paint = (d, fill, acc) => (fill ? Array.from({ length: Math.ceil(d.length / 198) }, (_, i) => draw(d.slice(i * 198, i * 198 + 198), w, h, { fill, accentable: acc })) : null);   // a Path holds 200 steps: 33 bars
  return box(x, y, w, h, paint(off, unlit, false), paint(on, lit, true)); };

// The device: black body, gray green screens with a white frame, dark segments, an orange lamp.
const BODY = "#14141C", LCD = "#74867C", INK = "#0B0D0C", GHOST = "#0B0D0C14", WHITE = "#FFFFFF", DIM = "#FFFFFF99", LAMP = "#F2A33A", HOUR = 3600000, DAYMS = 86400000;
const lcd = (x, y, w, h, ...kids) => box(x, y, w, h, RoundedRectangle({ radius: 12, fill: LCD, width: w, height: h }), RoundedRectangle({ radius: 11, stroke: WHITE, lineWidth: 2, width: w - 2, height: h - 2, offset: { x: 1, y: 1 } }), kids);
const seg = (x, y, h, text, label = text) => ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading", label }, seg7(x, y, h, text, INK, GHOST));
const say = (s, o = {}) => Text(String(s), { font: 13, weight: "semibold", color: INK, lineLimit: 1, ...o });

const white = c => (c >= 71 && c <= 77) || c === 85 || c === 86;
const word = (c, day) => (c === 0 ? (day ? "Soleado" : "Despejado") : c <= 2 ? "Con nubes" : c === 3 ? "Nublado" : c <= 48 ? "Niebla" : c <= 57 ? "Llovizna" : white(c) ? "Nieve" : c >= 95 ? "Tormenta" : "Lluvia");
const iconOf = (c, day) => (c === 0 ? (day ? "sun" : "moon") : c <= 2 ? (day ? "cloud-sun" : "cloud-moon") : c === 3 ? "cloud" : c <= 48 ? "cloud-fog" : white(c) ? "cloud-snow" : c >= 95 ? "cloud-lightning" : "cloud-rain");
const small = (c, day, font = 17) => Icon(iconOf(c, day), { font, style: "bold", color: INK, label: word(c, day) });
// The large sky mark. A clear night is a moon of segments with 3 stars, as on a real screen.
const MOON = [["M", 0.62, 0.05], ["C", 0.28, 0, 0.02, 0.22, 0.02, 0.5], ["C", 0.02, 0.78, 0.28, 1, 0.62, 0.95], ["C", 0.36, 0.72, 0.36, 0.28, 0.62, 0.05], ["Z"]];
const sky = (c, day, s) => (c === 0 && !day ? ZStack({ align: "topLeading", width: s, height: s, label: word(c, day) }, draw(MOON, s, s, { stroke: INK, lineWidth: Math.max(3, s / 11), dash: [s / 4.4, 1.6] }),
  [[0.72, 0.3], [0.72, 0.62], [0.94, 0.46]].map(([x, y]) => Rectangle({ fill: INK, width: s / 9, height: s / 9, offset: { x: x * s - s / 18, y: y * s } }))) : ZStack({ width: s, height: s }, small(c, day, s / 1.2)));

const pick = (list, at) => list.filter(e => e.at <= at).pop() ?? list[0];
const view = ctx => { const w = ctx.state.w; if (!w) return null;
  const t = ctx.now, h = pick(w.hours, t), fresh = t - h.at < HOUR && t - w.at >= HOUR / 2, day = w.days.some(d => t >= d.rise && t < d.set), next = key => w.days.map(d => d[key]).find(v => v > t);
  const rise = next("rise"), set = next("set"), first = !rise || set < rise ? "set" : "rise", id = first === "rise" ? rise : set, which = ctx.state.flipFor === id ? (first === "rise" ? "set" : "rise") : first;
  return { temp: fresh ? h.temp : w.temp, code: fresh ? h.code : w.code, day, today: pick(w.days, t), hours: w.hours.filter(e => e.at > t), days: w.days.filter(d => d.at > t), id, which, sun: which === "rise" ? rise : set, zone: w.zone, unit: w.unit }; };
const zoned = (ctx, zone, ms, o) => new Intl.DateTimeFormat(o.weekday ? "es" : "en-US", { ...o, timeZone: zone }).format(new Date(ms));
const clock = (ctx, v) => { const s = zoned(ctx, v.zone, v.sun, ctx.units.hours === 12 ? { hour: "numeric", minute: "2-digit", hour12: true } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); return s.replace(/[^\d:]/g, ""); };
const hourOf = (ctx, zone, ms) => (ctx.units.hours === 12 ? zoned(ctx, zone, ms, { hour: "numeric", hour12: true }).replace(/\s/g, "").toLowerCase() : zoned(ctx, zone, ms, { hour: "2-digit", hourCycle: "h23" }) + "h");
const deg = v => Math.round(v) + "°";

// The main screen: the temperature in segments, its unit, the mark of the sky. more: words between them.
const tempScreen = (ctx, v, x, y, w, h, size, more) => { if (!v) return lcd(x, y, w, h, ZStack({ width: w, height: h }, say(ctx.loadError || ctx.state.err ? "Sin ubicación" : "Buscando", { font: 15 })));
  const n = String(Math.round(v.temp)), big = n.length > 2 && w < 170 ? size * 0.8 : size, left = 13, tw = seg7w(big, n), top = (h - big) / 2, mark = Math.min(h - 20, size * 1.05), c = big * 0.42;
  return lcd(x, y, w, h, seg(left, top, big, n, "Temperatura"), box(left + tw + 5, top, 6, 6, Rectangle({ stroke: INK, lineWidth: 2, width: 5, height: 5 })), ZStack({ align: "topLeading", hidden: false }, seg7(left + tw + 13, top, c, v.unit, INK, null)),
    more ? box(left + tw + 44, 0, w - left - tw - 44 - mark - 22, h, VStack({ align: "leading", spacing: 8, width: w - left - tw - 44 - mark - 22, height: h, frameAlign: "leading" }, more)) : null,
    box(w - mark - 12, (h - mark) / 2, mark, mark, sky(v.code, v.day, mark))); };
// The sun screen: the horizon, an arrow for up or down, the time. Beside it 1 key with both names and the lamp.
const sunScreen = (ctx, v, x, y, w, h) => { const size = Math.min((w - 14) / 3.1, h * 0.36), s = v ? clock(ctx, v) : "", tw = seg7w(size, s), ih = h - size - 22;
  return lcd(x, y, w, h, v ? [box(0, 7, w, ih, HStack({ spacing: 4, width: w, height: ih }, Icon("sun-horizon", { font: ih < 34 ? 17 : 28, style: "bold", color: INK }), Icon(v.which === "rise" ? "arrow-up" : "arrow-down", { font: 17, style: "bold", color: INK }))),
    seg((w - tw) / 2, h - size - 9, size, s, "Hora del sol")] : ZStack({ width: w, height: h }, Icon("sun-horizon", { font: 28, style: "bold", color: INK }))); };
const lamps = (v, x, y, w, h, names, font = 15) => { const line = (key, name) => { const on = v?.which === key; return HStack({ spacing: 4, height: h / 2, width: w, frameAlign: "leading" }, Circle({ fill: LAMP, width: 6, height: 6, hidden: !on }), Text(name, { font, weight: on ? "semibold" : "regular", color: on ? WHITE : DIM, lineLimit: 1 })); };
  return box(x, y, w, h, Button({ action: "flip", hidden: !v, label: "Cambiar entre alba y ocaso" }, VStack({ align: "leading", spacing: 0, width: w, height: h }, line("set", names[0]), line("rise", names[1])))); };
const hoursScreen = (ctx, v, x, y, w, h, n) => { const cw = (w - 16) / n, size = 15;
  return lcd(x, y, w, h, v ? HStack({ spacing: 0, width: w, height: h }, v.hours.slice(0, n).map(e => VStack({ spacing: 6, width: cw }, say(hourOf(ctx, v.zone, e.at), { fixedSize: true }), ZStack({ height: 21 }, small(e.code, dayAt(ctx, e.at))), digits(e.temp, size)))) : ZStack({ width: w, height: h }, say("Próximas horas"))); };
const dayAt = (ctx, at) => ctx.state.w.days.some(d => at >= d.rise && at < d.set);
const digits = (value, size) => { const s = String(Math.round(value)), w = seg7w(size, s); return ZStack({ align: "topLeading", width: w, height: size, label: "Temperatura de esa hora o día" }, seg7(0, 0, size, s, INK, null)); };
const daysScreen = (ctx, v, x, y, w, h, n) => { if (!v) return lcd(x, y, w, h, ZStack({ width: w, height: h }, say("Próximos días"))); const rh = (h - 16) / n;
  return lcd(x, y, w, h, box(12, 8, w - 24, h - 16, VStack({ spacing: 0, width: w - 24 }, v.days.slice(0, n).map(d => HStack({ spacing: 8, height: rh, width: w - 24 }, say(zoned(ctx, v.zone, d.at + DAYMS / 2, { weekday: "long" }).replace(/^./, c => c.toUpperCase()), { font: 15, maxWidth: "infinity", frameAlign: "leading" }),
    HStack({ width: 32 }, small(d.code, true)), HStack({ spacing: 4, width: 60, frameAlign: "trailing" }, Icon("arrow-down", { font: 17, style: "bold", color: INK, label: "Mínima" }), digits(d.lo, 15)), HStack({ spacing: 4, width: 60, frameAlign: "trailing" }, Icon("arrow-up", { font: 17, style: "bold", color: INK, label: "Máxima" }), digits(d.hi, 15))))))); };
const head = (ctx, x, y, w) => box(x, y, w, 32, HStack({ spacing: 8, width: w, height: 32 }, Text(ctx.state.place || "Aquí", { font: 15, weight: "semibold", color: WHITE, lineLimit: 1, minScale: 0.8, padding: { leading: 4 }, maxWidth: "infinity", frameAlign: "leading" }),
  Button({ action: "refresh" }, Icon("arrow-clockwise", { font: 17, color: DIM, label: "Actualizar", width: 32, height: 32, frameAlign: "trailing", padding: { trailing: 4 } }))));
const range = v => v && [say(word(v.code, v.day), { font: 15 }), say("Máx " + deg(v.today.hi)), say("Mín " + deg(v.today.lo))];

widget = {
  layout: 2,
  initialState: { w: null, place: "", err: "", flipFor: 0 },
  refreshMinutes: 30,
  async load(ctx) {
    let here;
    try { here = await location.current({ maxAge: 600, place: true }); } catch (e) { if (!ctx.state.w) throw e; ctx.state.w = null; ctx.state.place = ""; ctx.state.err = "location"; return; }
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + here.latitude.toFixed(2) + "&longitude=" + here.longitude.toFixed(2)
      + "&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset"
      + "&forecast_days=7&timezone=auto&timeformat=unixtime&temperature_unit=" + ctx.units.temperature);
    if (!r.ok) throw new Error("HTTP " + r.status + " for the forecast: " + (await r.text()).slice(0, 200));
    const d = await r.json(), D = d.daily, h = d.hourly;
    ctx.state.w = { zone: d.timezone, unit: ctx.units.temperature === "fahrenheit" ? "F" : "C", at: ctx.now, temp: d.current.temperature_2m, code: d.current.weather_code,
      hours: h.time.map((t, i) => ({ at: t * 1000, temp: h.temperature_2m[i], code: h.weather_code[i] ?? 3 })).filter(e => e.temp != null && e.at > ctx.now - 2 * HOUR).slice(0, 48),
      days: D.time.map((t, i) => ({ at: t * 1000, hi: D.temperature_2m_max[i], lo: D.temperature_2m_min[i], code: D.weather_code[i] ?? 3, rise: D.sunrise[i] * 1000, set: D.sunset[i] * 1000 })) };
    ctx.state.place = here.place?.city ?? here.place?.name ?? ""; ctx.state.err = "";
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    async flip(ctx) { const v = view(ctx); if (v) ctx.state.flipFor = ctx.state.flipFor === v.id ? 0 : v.id; },
  },
  leftOut: { small: ["refresh"] },
  // The next hours, and the moments of sunrise and sunset: the sky, the arrow and the time change by themselves.
  timeline(ctx) { const next = Math.ceil((ctx.now + 1000) / HOUR) * HOUR, end = next + 5 * HOUR, suns = (ctx.state.w?.days ?? []).flatMap(d => [d.rise, d.set]).filter(t => t > ctx.now && t < end).map(t => t + 1000);
    return [...Array.from({ length: 6 }, (_, i) => next + i * HOUR), ...suns].sort((a, b) => a - b).map(at => ({ at, state: {} })); },
  lockScreen: {
    circular: ctx => { const v = view(ctx); return VStack({ spacing: 0 }, Icon(v ? iconOf(v.code, v.day) : "cloud-sun", { font: 17, style: "fill", label: v ? word(v.code, v.day) : "Clima" }), Text(v ? deg(v.temp) + v.unit : "Clima", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const v = view(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(v ? deg(v.temp) + v.unit + " " + word(v.code, v.day) : "Clima", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(v ? "Máx " + deg(v.today.hi) + " Mín " + deg(v.today.lo) : "Sin datos", { font: 15, lineLimit: 1 }), v ? Text((v.which === "rise" ? "Alba " : "Ocaso ") + clock(ctx, v), { font: 15, color: "secondary", lineLimit: 1 }) : null); },
    inline: ctx => { const v = view(ctx); return Text(v ? deg(v.temp) + v.unit + " " + word(v.code, v.day) : "Clima", { lineLimit: 1 }); },
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.family, v = view(ctx), full = W - 32, SHORT = ["Ocaso", "Alba"], LONG = ["Puesta de sol", "Salida del sol"];
    const root = (...kids) => ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading", fullBleed: true, padding: 0, containerBackground: { linear: [BODY, BODY] }, color: WHITE, tint: LAMP }, kids);
    if (f === "small") return root(tempScreen(ctx, v, 16, 16, full, 58, 32), sunScreen(ctx, v, 16, 82, 62, 64), lamps(v, 84, 82, 60, 64, SHORT));
    if (f === "medium") { const x = 160, w = W - 16 - x; return root(tempScreen(ctx, v, 16, 16, 134, 58, 32), sunScreen(ctx, v, 16, 82, 62, 64), lamps(v, 84, 82, 66, 64, SHORT), head(ctx, x, 16, w), hoursScreen(ctx, v, x, 56, w, 90, 4)); }
    if (f === "extraWide") { const w = Math.floor((W - 64) / 2), x = W - 16 - w; return root(tempScreen(ctx, v, 16, 16, w, 160, 72, range(v)), sunScreen(ctx, v, 16, 188, 170, H - 204), lamps(v, 200, 188, w - 184, H - 204, LONG, 17),
      head(ctx, x, 16, w), hoursScreen(ctx, v, x, 56, w, 96, 6), daysScreen(ctx, v, x, 164, w, H - 180, 5)); }
    const top = [head(ctx, 16, 16, full), tempScreen(ctx, v, 16, 56, full, 96, 56, range(v)), sunScreen(ctx, v, 16, 160, 130, 72), lamps(v, 158, 160, full - 142, 72, LONG), hoursScreen(ctx, v, 16, 240, full, 102, 6)];
    return f === "large" ? root(top) : root(top, daysScreen(ctx, v, 16, 350, full, H - 366, 5));
  },
};
