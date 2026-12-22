// Glyph bitmaps: oled-font-5x7 (MIT, Suz Hinton). 5 bytes for each glyph, 1 for each column, the low bit on top.
const GLYPHS = "000000000000005f00000007000700147f147f14242a7f2a12231308646236495522500005030000001c2241000041221c00082a1c2a0808083e080800503000000808080808006060000020100804023e5149453e00427f400042615149462141454b311814127f1027454545393c4a49493001710905033649494936064949291e003636000000563600000008142241141414141441221408000201510906324979413e7e1111117e7f494949363e414141227f4141221c7f494949417f090901013e414151327f0808087f00417f41002040413f017f081422417f404040407f0204027f7f0408107f3e4141413e7f090909063e4151215e7f09192946464949493101017f01013f4040403f1f2040201f7f2018207f6314081463030478040361514945437d12127d003d4242423d3d4040403d00007f4141020408102041417f000004020102044040404040000102040020545454787f484444383844444420384444487f3854545418087e090102081454543c7f0804047800447d40002040443d00007f10284400417f40007c041804787c0804047838444444387c14141408081414187c7c080404084854545420043f4440203c4040207c1c2040201c3c4030403c44281028440c5050503c4464544c4420555455783a44443a003a40403a00000836410000007f00000041360800143e55412208082a1c08081c2a08080000070507";
const ORDER = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ[\\]^_`abcdefghijklmnopqrstuvwxyzäöü{|}€†‡°";
const ARTIST = "Lady Gaga", ALBUM = "MAYHEM", FIRST = "Perfect Celebrity";
const SONGS = "https://itunes.apple.com/lookup?id=1792666546&entity=song&country=br";

const P = (light, dark) => ({ light, dark });
const GROUND = P("#C3C3C3", "#3A3A3E"), FACE = P("#D6D6D6", "#55555B"), HI = P("#FFFFFF", "#8A8A92"), LO = P("#404040", "#121214");
const PAPER = P("#FFFFFF", "#1B1B1E"), INK = P("#000000", "#F2F2F2"), SOFT = P("#4A4A4A", "#B9B9C0"), BAR = P("#1A3BB0", "#16308C"), WHITE = "#FFFFFF";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });

// Pixel type: a text as ONE Dots. columnsOf gives its columns (1 byte each), without the empty edges of each glyph.
const glyphOf = c => { const plain = c.normalize("NFD")[0], i = Math.max(ORDER.indexOf(c), ORDER.indexOf(plain));
  if (i <= 0) return [0, 0];
  const g = Array.from({ length: 5 }, (_, k) => parseInt(GLYPHS.substr((i * 5 + k) * 2, 2), 16));
  return g.slice(g.findIndex(v => v), 5 - [...g].reverse().findIndex(v => v)); };
const boldOf = g => [...g, 0].map((v, i) => v | (g[i - 1] ?? 0));
const columnsOf = (text, bold) => [...String(text).replace(/[’‘]/g, "'")].flatMap((c, i) => [...(i ? [0] : []), ...(bold ? boldOf(glyphOf(c)) : glyphOf(c))]);
const px = (text, color, cell, maxW, { bold = false, label = String(text) } = {}) => {
  const cols = columnsOf(text, bold), c = Math.min(cell, maxW / cols.length);
  // One Dots takes 100 columns at most, so a long title is laid in parts, side by side.
  const n = Math.ceil(cols.length / 100), size = Math.ceil(cols.length / n), parts = Array.from({ length: n }, (_, i) => cols.slice(i * size, (i + 1) * size));
  return HStack({ spacing: 0, width: c * cols.length, height: c * 7, label }, parts.map(part => Dots({ data: Array.from({ length: 7 }, (_, r) => part.map(v => (v >> r & 1 ? 1 : null))).flat(),
    columns: part.length, gap: 0, shape: "square", color, width: c * part.length, height: c * 7 })));
};

// The parts of the window: a raised or a sunken plate, a key, a field.
const plate = (w, h, fill, raised) => ZStack({ width: w, height: h }, Rectangle({ fill, width: w, height: h }),
  draw([["M", 0, 1], ["L", 0, 0], ["L", 1, 0]], w, h, { stroke: raised ? HI : LO, lineWidth: 2 }), draw([["M", 0, 1], ["L", 1, 1], ["L", 1, 0]], w, h, { stroke: raised ? LO : HI, lineWidth: 2 }));
const face = (w, h, icon, label) => ZStack({ width: w, height: h }, plate(w, h, FACE, true), Icon(icon, { font: 17, style: icon === "arrow-clockwise" ? "bold" : "fill", color: INK, label }));
const key = (x, y, w, h, icon, label, action, args, off) => box(x, y, w, h, Button({ action, args, hidden: off }, face(w, h, icon, label)));
const playKey = (x, y, w, h, song) => box(x, y, w, h, song ? Link(song.url, face(w, h, "play", "Abrir " + song.title)) : ZStack({ hidden: true }, face(w, h, "play", "Abrir")));
const field = (x, y, w, h, text, arrow = true) => box(x, y, w, h, plate(w, h, PAPER, false),
  ZStack({ align: "leading", width: w, height: h, padding: { leading: 6 }, frameAlign: "leading" }, px(text, INK, 1.6, w - (arrow ? h + 10 : 12))),
  arrow ? box(w - h + 2, 2, h - 4, h - 4, plate(h - 4, h - 4, FACE, true), ZStack({ width: h - 4, height: h - 4 }, draw([["M", 0, 0], ["L", 1, 0], ["L", 0.5, 1], ["Z"]], 8, 5, { fill: INK }))) : null);
const cover = (x, y, w, h, song) => box(x, y, w, h, song ? Image(song.cover, { mode: "fill", media: true, width: w, height: h, label: "Portada de " + ALBUM })
  : ZStack({ width: w, height: h }, plate(w, h, PAPER, false), Icon("disc", { font: 48, style: "duotone", color: SOFT, label: "Disco" })));
const SIGNS = { min: [["M", 0, 0.95], ["L", 0.8, 0.95]], max: [["M", 0, 0.1], ["L", 1, 0.1], ["L", 1, 1], ["L", 0, 1], ["Z"]], close: [["M", 0, 0], ["L", 1, 1], ["M", 1, 0], ["L", 0, 1]] };
const sign = (x, y, name) => box(x, y, 17, 17, plate(17, 17, FACE, true), ZStack({ width: 17, height: 17 }, draw(SIGNS[name], 7, 7, { stroke: INK, lineWidth: 1.6 })));
const disc = ZStack({ width: 18, height: 18 }, Circle({ fill: "#E9EDF5", width: 18, height: 18 }), draw([["M", 0.5, 0.5], ["A", 0.5, 0.5, 0.5, 200, 250], ["Z"]], 18, 18, { fill: "#8FE3B0" }), draw([["M", 0.5, 0.5], ["A", 0.5, 0.5, 0.5, 20, 70], ["Z"]], 18, 18, { fill: "#F2A7C3" }), Circle({ fill: BAR, width: 5, height: 5 }));
const titleBar = (W, h, title, signs) => box(0, 0, W, h, Rectangle({ fill: BAR, width: W, height: h }),
  HStack({ spacing: 6, height: h, padding: { leading: 20, top: 4 } }, disc, px(title, WHITE, 1.7, W - (signs ? 190 : 64), { bold: true })),
  signs ? ["min", "max", "close"].map((n, i) => sign(W - 20 - 17 * (3 - i) - (i < 2 ? 2 : 0), (h - 17) / 2 + 2, n)) : null);
const clock = ms => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");

const now = ctx => { const { songs, i } = ctx.state; return { songs, i: Math.min(i, Math.max(0, songs.length - 1)), song: songs[Math.min(i, songs.length - 1)] }; };
const nameOf = (ctx, song) => (song ? song.title : ctx.loadError ? "Sin conexión" : "Cargando");
// The player as in medium: cover, 2 fields, the slider (the place of the track on the disc) and 5 keys.
const player = (ctx, W, y, keys = 5) => { const { songs, i, song } = now(ctx), x = 120, w = W - 16 - x, k = (w - 8 * (keys - 1)) / keys, ky = y + 70, sw = w - 42, at = song ? (sw - 10) * i / Math.max(1, songs.length - 1) : 0;
  const tag = (s, top) => box(x, top, 46, 22, ZStack({ align: "leading", width: 46, height: 22, frameAlign: "leading" }, px(s, INK, 1.15, 44)));
  return [cover(16, y, 94, 102, song), tag("Artista:", y), field(x + 46, y, w - 46, 22, song ? song.artist : ARTIST), tag("Pista:", y + 26), field(x + 46, y + 26, w - 46, 22, nameOf(ctx, song)),
    box(x, y + 52, sw, 14, ZStack({ align: "topLeading", width: sw, height: 14, label: song ? "Pista " + (i + 1) + " de " + songs.length : "Sin pista" }, Rectangle({ fill: LO, width: sw, height: 2, offset: { x: 0, y: 6 } }), box(at, 0, 10, 14, plate(10, 14, FACE, true)))),
    song ? box(x + sw, y + 50, 38, 18, ZStack({ align: "trailing", width: 38, height: 18, frameAlign: "trailing" }, Text(clock(song.ms), { font: 13, weight: "semibold", design: "monospaced", color: INK, lineLimit: 1 }))) : null,
    key(x, ky, k, 32, "rewind", "Pista anterior", "step", { by: -1 }, !song), key(x + k + 8, ky, k, 32, "fast-forward", "Pista siguiente", "step", { by: 1 }, !song),
    playKey(x + 2 * (k + 8), ky, k, 32, song), key(x + 3 * (k + 8), ky, k, 32, "stop", "Volver a la primera pista", "first", {}, !song || i === 0), keys > 4 ? key(x + 4 * (k + 8), ky, k, 32, "arrow-clockwise", "Actualizar", "refresh", {}) : null]; };
const trackList = (ctx, x, y, w, h, rows, again) => { const { songs, i } = now(ctx), rh = Math.floor((h - 40) / rows);
  if (!songs.length) return box(x, y, w, h, plate(w, h, PAPER, false), ZStack({ width: w, height: h }, px(nameOf(ctx), SOFT, 1.6, w - 40)));
  const row = (s, n) => { const on = n === i, ink = on ? WHITE : INK;
    return Link(s.url, HStack({ spacing: 8, height: rh, maxWidth: "infinity", padding: { horizontal: 8 }, background: on ? BAR : "clear" }, HStack({ width: 20, frameAlign: "leading" }, px(n + 1, on ? WHITE : SOFT, 1.5, 20)),
      HStack({ maxWidth: "infinity", frameAlign: "leading" }, px(s.title, ink, 1.6, w - 100)), px(clock(s.ms), on ? WHITE : SOFT, 1.5, 40))); };
  return box(x, y, w, h, plate(w, h, PAPER, false), box(4, 4, w - 8, h - 8, List({ id: "pistas", spacing: 0 }, Header({ height: 32, padding: { leading: 8, trailing: again ? 40 : 8 } }, HStack({ maxWidth: "infinity", frameAlign: "leading" }, Text(songs.length + " pistas", { font: 13, weight: "bold", design: "monospaced", color: INK, lineLimit: 1 }))), songs.map(row))), again ? key(w - 36, 4, 32, 32, "arrow-clockwise", "Actualizar", "refresh", {}) : null); };
const lengths = (ctx, x, y, w, h) => { const { songs, i } = now(ctx);
  return box(x, y, w, h, VStack({ align: "leading", spacing: 8, width: w, height: h }, px("Minutos por pista", INK, 1.6, w, { bold: true }),
    songs.length ? Chart({ type: "bar", data: songs.map((s, n) => ({ x: String(n + 1), y: Math.round(s.ms / 600) / 100 })), color: BAR, highlight: i, barWidth: 0.7, yAxis: false, axisColor: INK, maxWidth: "infinity", maxHeight: "infinity", label: "Minutos de cada pista" }) : Spacer())); };

widget = {
  layout: 2,
  initialState: { songs: [], i: -1 },
  refreshMinutes: 1440,
  async load(ctx) {
    const r = await fetch(SONGS);
    if (!r.ok) throw new Error("HTTP " + r.status + " for songs: " + (await r.text()).slice(0, 200));
    const seen = new Set(), songs = ((await r.json()).results ?? []).filter(s => s.wrapperType === "track" && s.trackName && s.trackViewUrl && !seen.has(s.trackName) && seen.add(s.trackName))
      .map(s => ({ title: s.trackName, artist: s.artistName ?? ARTIST, ms: s.trackTimeMillis ?? 0, url: s.trackViewUrl, cover: String(s.artworkUrl100 ?? "").replace(/^https:\/\/is\d-ssl/, "https://is1-ssl").replace("100x100bb", "400x400bb") }));
    if (!songs.length) throw new Error("no songs in the reply");
    const i = ctx.state.i >= 0 ? ctx.state.i : songs.findIndex(s => s.title === FIRST);
    return { songs, i: Math.min(Math.max(0, i), songs.length - 1) };
  },
  actions: {
    async step(ctx, { by }) { const n = ctx.state.songs.length; if (n) ctx.state.i = (Math.max(0, ctx.state.i) + by + n) % n; },
    async first(ctx) { ctx.state.i = 0; },
    async refresh(ctx) { Object.assign(ctx.state, await widget.load(ctx)); },
  },
  leftOut: { small: ["first", "refresh"] },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.family, { song } = now(ctx);
    const root = (...kids) => ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading", fullBleed: true, padding: 0, containerBackground: { linear: [GROUND, GROUND] }, color: INK, tint: P("#1A3BB0", "#8FA6FF") }, kids);
    if (f === "small") return root(titleBar(W, 34, song ? song.artist : ARTIST, false), cover(16, 42, 66, 72, song), playKey(90, 42, W - 106, 32, song),
      key(90, 82, W - 106, 32, "fast-forward", "Pista siguiente", "step", { by: 1 }, !song), field(16, 122, W - 32, 24, nameOf(ctx, song), false));
    if (f === "extraWide") { const half = Math.floor((W - 64) / 2); return root(titleBar(W, 36, "CD Player", true), player(ctx, half + 32, 46, 4), lengths(ctx, 20, 168, half - 4, H - 188), trackList(ctx, W - 16 - half, 46, half, H - 62, 6, true)); }
    const top = [titleBar(W, 36, "CD Player", true), player(ctx, W, f === "medium" ? H - 118 : 46)];
    if (f === "medium") return root(top);
    if (f === "large") return root(top, trackList(ctx, 16, 158, W - 32, H - 174, 4));
    return root(top, trackList(ctx, 16, 158, W - 32, 254, 6), lengths(ctx, 20, 426, W - 40, H - 446));
  },
};
