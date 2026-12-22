// node render.cjs --at 1,5,9 out.jpg   |   node render.cjs salida.mp4
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const FPS = 30, N = 4, root = __dirname, type = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf' };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(root, path.normalize(q.url === '/' ? '/index.html' : q.url)); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const b = await chromium.launch(), open = async () => { const p = await b.newPage(); p.on('pageerror', e => { console.error(e); process.exit(1); }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); const dur = await p.evaluate(() => window.ready); return [p, dur]; };
  const shot = async (p, t) => Buffer.from((await p.evaluate(t => { seek(t); return cv.toDataURL('image/jpeg', .94); }, t)).slice(23), 'base64');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cornea-'));
  if (process.argv[2] === '--at') {
    const ts = process.argv[3].split(',').map(Number), ps = await Promise.all([0, 1, 2, 3].map(open));
    await Promise.all(ps.map(async ([p], k) => { for (let i = k; i < ts.length; i += 4) fs.writeFileSync(`${tmp}/${String(i).padStart(3, '0')}.jpg`, await shot(p, ts[i])); }));
    const cols = Math.min(6, ts.length); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${tmp}/%03d.jpg`, '-vf', `scale=${+(process.argv[5] || 330)}:-1,tile=${cols}x${Math.ceil(ts.length / cols)}:padding=6`, '-frames:v', '1', process.argv[4]]);
  } else {
    const parts = await Promise.all(Array.from({ length: N }, async (_, k) => {
      const [p, dur] = await open(), total = Math.round(dur * FPS), a = Math.floor(total * k / N), z = Math.floor(total * (k + 1) / N), f = `${tmp}/${k}.mp4`;
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-threads', '1', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', f], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let i = a; i < z; i++) if (!ff.stdin.write(await shot(p, i / FPS))) await new Promise(r => ff.stdin.once('drain', r));
      ff.stdin.end(); const code = await new Promise(r => ff.on('close', r)); if (code) throw new Error('ffmpeg ' + code); return f;
    }));
    fs.writeFileSync(`${tmp}/l.txt`, parts.map(f => `file '${f}'`).join('\n'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${tmp}/l.txt`, '-i', `${root}/audio/mezcla.wav`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', process.argv[2]]);
  }
  fs.rmSync(tmp, { recursive: true }); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
