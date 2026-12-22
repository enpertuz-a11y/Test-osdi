/* Dibujo: vista de lámpara de hendidura y corte lateral. Solo lee el estado. */
(function () {
  const VIEW = 4.35, PUPIL = 3.45, TEX = 768, UV = 3.8;
  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const newCanvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

  /* Textura de la opacidad: perlas de Elschnig y bandas de fibrosis. */
  function pcoTexture({ seed, pearls, fibrosis }) {
    const c = newCanvas(TEX), g = c.getContext('2d'), r = rng(seed);
    g.fillStyle = `rgba(92,38,26,${0.42 + fibrosis * 0.25})`; g.fillRect(0, 0, TEX, TEX);
    const clusters = Array.from({ length: 16 }, () => [r() * TEX, r() * TEX, 50 + r() * 100]);
    for (let i = 0; i < pearls; i++) {
      const [cx, cy, s] = clusters[Math.floor(r() * clusters.length)], a = r() * 7, k = Math.sqrt(r()) * s;
      const x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k, q = 4 + r() * r() * 17;
      const f = g.createRadialGradient(x - q * 0.3, y - q * 0.3, q * 0.1, x, y, q);
      f.addColorStop(0, 'rgba(255,214,176,.55)'); f.addColorStop(0.55, 'rgba(190,88,56,.28)'); f.addColorStop(0.9, 'rgba(48,14,10,.62)'); f.addColorStop(1, 'rgba(48,14,10,0)');
      g.fillStyle = f; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill();
    }
    g.lineCap = 'round';
    for (let i = 0; i < 24 + fibrosis * 150; i++) {
      const x = r() * TEX, y = r() * TEX, a = 0.5 + (r() - 0.5) * 1.1, l = 60 + r() * 240, b = (r() - 0.5) * 60;
      g.strokeStyle = r() < 0.6 ? `rgba(238,200,172,${0.08 + fibrosis * 0.2})` : `rgba(40,12,8,${0.12 + fibrosis * 0.2})`;
      g.lineWidth = 1 + r() * (2 + fibrosis * 9);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + b, y + Math.sin(a) * l / 2 - b, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return c;
  }

  function irisImage(n) {
    const c = newCanvas(n), g = c.getContext('2d'), s = n / 2 / VIEW, r = rng(77);
    g.translate(n / 2, n / 2);
    const f = g.createRadialGradient(0, 0, PUPIL * s, 0, 0, 6 * s);
    f.addColorStop(0, '#2a110a'); f.addColorStop(0.12, '#6d3a20'); f.addColorStop(1, '#3a1c12');
    g.fillStyle = f; g.fillRect(-n, -n, 2 * n, 2 * n);
    for (let i = 0; i < 520; i++) {
      const a = r() * 6.2832, b = a + (r() - 0.5) * 0.07, p = (PUPIL + 0.05 + r() * 0.3) * s, q = (PUPIL + 0.5 + r() * 2.4) * s;
      g.strokeStyle = r() < 0.5 ? 'rgba(214,142,86,.22)' : 'rgba(24,8,5,.32)'; g.lineWidth = (0.4 + r()) * n / 700;
      g.beginPath(); g.moveTo(Math.cos(a) * p, Math.sin(a) * p); g.lineTo(Math.cos(b) * q, Math.sin(b) * q); g.stroke();
    }
    return c;
  }

  /* Capa de la membrana. WebGL con textura; si no existe, triángulos planos. */
  function membraneLayer(n, onLost) {
    const c = newCanvas(n); c.addEventListener('webglcontextlost', onLost);
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true });
    if (!gl) {
      const g = c.getContext('2d'), k = n / 2 / VIEW;
      return { canvas: c, texture() {}, draw(m) {
        g.clearRect(0, 0, n, n); g.fillStyle = g.strokeStyle = 'rgb(120,55,38)'; g.beginPath();
        m.tris.forEach((t, i) => { if (m.alive[i]) t.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](n / 2 + m.pos[v * 2] * k, n / 2 + m.pos[v * 2 + 1] * k)); });
        g.fill(); g.stroke();
      } };
    }
    const prog = gl.createProgram();
    [[gl.VERTEX_SHADER, `attribute vec2 p,h;varying vec2 u;void main(){u=h/${(UV * 2).toFixed(1)}+.5;gl_Position=vec4(p.x,-p.y,0.,${VIEW});}`],
     [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}']]
      .forEach(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); });
    gl.linkProgram(prog); gl.useProgram(prog);
    const attr = name => { const b = gl.createBuffer(), l = gl.getAttribLocation(prog, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); return b; };
    const pb = attr('p'), hb = attr('h'), ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.viewport(0, 0, n, n); gl.clearColor(0, 0, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    return { canvas: c,
      texture(img) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      },
      draw(m) {
        const idx = []; m.tris.forEach((t, i) => { if (m.alive[i]) idx.push(...t); });
        gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, hb); gl.bufferData(gl.ARRAY_BUFFER, m.home, gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.DYNAMIC_DRAW);
        gl.clear(gl.COLOR_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      } };
  }

  function createRenderer(canvas, side) {
    const g = canvas.getContext('2d'), sg = side.getContext('2d');
    let n = 0, s = 1, iris, layer, tex, edges = null, dirty = true;
    const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };

    function resize() {
      const want = Math.max(200, Math.min(1400, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))));
      if (want === n) return;
      n = canvas.width = canvas.height = want; s = n / 2 / VIEW;
      iris = irisImage(n); layer = membraneLayer(n, () => { n = 0; }); if (tex) layer.texture(tex); dirty = true;
    }
    function setCase(c) { tex = pcoTexture(c); if (layer) layer.texture(tex); dirty = true; }

    function rebuild(m) {
      layer.draw(m); edges = new Path2D();
      for (const e of m.edges) {
        if (e.tris.length < 2 || e.tris.reduce((a, k) => a + m.alive[k], 0) !== 1) continue;
        edges.moveTo(m.pos[e.a * 2] * s, m.pos[e.a * 2 + 1] * s); edges.lineTo(m.pos[e.b * 2] * s, m.pos[e.b * 2 + 1] * s);
      }
      dirty = false;
    }

    function drawEye(st) {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, PUPIL * s);
      f.addColorStop(0, '#ffa765'); f.addColorStop(0.55, '#f2693a'); f.addColorStop(1, '#a62c18');
      g.drawImage(iris, -n / 2, -n / 2);
      g.save(); circle(0, 0, PUPIL * s); g.clip(); g.fillStyle = f; g.fillRect(-n, -n, 2 * n, 2 * n);
      for (const q of st.floaters) {
        g.globalAlpha = Math.max(0, 1 - q.age / 3); g.fillStyle = '#54200f'; g.beginPath();
        q.polys.forEach(p => p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, (y + q.age * q.age * 0.35) * s))); g.fill();
      }
      g.globalAlpha = 1; g.drawImage(layer.canvas, -n / 2, -n / 2);
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = 'rgba(60,18,10,.7)'; g.lineWidth = 0.07 * s; g.stroke(edges);
      g.strokeStyle = 'rgba(255,226,196,.85)'; g.lineWidth = 0.025 * s; g.stroke(edges);
      drawLens(st); g.restore();
      if (st.guide) {
        g.strokeStyle = 'rgba(185,243,255,.6)'; g.lineWidth = Math.max(1, 0.018 * s); g.setLineDash([0.08 * s, 0.12 * s]);
        g.beginPath(); g.moveTo(0, -2 * s); g.lineTo(0, 2 * s); g.moveTo(-2 * s, 0); g.lineTo(2 * s, 0); g.stroke();
        circle(0, 0, 2 * s); g.stroke(); g.setLineDash([]);
      }
    }
    function drawLens(st) {
      g.strokeStyle = 'rgba(255,225,205,.5)'; g.lineWidth = 0.03 * s; circle(0, 0, Sim.OPTIC * s); g.stroke();
      g.strokeStyle = 'rgba(60,16,8,.35)'; circle(0, 0, (Sim.OPTIC + 0.05) * s); g.stroke();
      g.strokeStyle = 'rgba(255,220,195,.3)'; g.lineWidth = 0.09 * s; g.beginPath(); g.ellipse(0.05 * s, 0, 2.62 * s, 2.5 * s, 0.4, 0, 7); g.stroke();
      for (const [x, y, q] of st.pits) {
        g.fillStyle = 'rgba(50,14,8,.75)'; circle(x * s, y * s, q * s); g.fill();
        g.fillStyle = 'rgba(255,248,235,.95)'; circle((x - q * 0.25) * s, (y - q * 0.25) * s, q * s * 0.5); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-1.15 * s, -2.35 * s, 0.13 * s, 0.3 * s, 0.3, 0, 7); g.fill();
    }

    function draw(st) {
      resize(); if (st.meshMoved || dirty) rebuild(st.mesh);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.translate(n / 2, n / 2);
      g.save(); g.translate(st.eye[0] * s, st.eye[1] * s); drawEye(st); g.restore();
      const v = g.createRadialGradient(0, 0, n * 0.34, 0, 0, n * 0.5);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.72)'); g.fillStyle = v; g.fillRect(-n, -n, 2 * n, 2 * n);
      const [ax, ay] = st.aim, sep = st.aimError * 0.0011, r = (0.055 + Math.abs(st.aimError) * 0.00016) * s;
      for (const d of [-sep, sep]) {
        const x = (ax + d) * s, y = ay * s, b = g.createRadialGradient(x, y, 0, x, y, r * 2);
        b.addColorStop(0, '#fff'); b.addColorStop(0.3, '#ff2b3c'); b.addColorStop(0.55, 'rgba(255,0,40,.75)'); b.addColorStop(1, 'rgba(255,0,40,0)');
        g.fillStyle = b; circle(x, y, r * 2); g.fill();
      }
      if (st.flash > 0) {
        const x = st.flashAt[0] * s, y = st.flashAt[1] * s, q = 0.75 * s, b = g.createRadialGradient(x, y, 0, x, y, q);
        g.globalAlpha = st.flash; b.addColorStop(0, '#fff'); b.addColorStop(0.25, '#b9f3ff'); b.addColorStop(1, 'rgba(120,220,255,0)');
        g.fillStyle = b; circle(x, y, q); g.fill(); g.globalAlpha = 1;
      }
    }

    /* Corte vertical a la altura horizontal de la mira: izquierda anterior, derecha posterior. */
    function drawSide(st) {
      const k = Math.min(2, devicePixelRatio || 1), w = side.clientWidth, h = side.clientHeight;
      if (side.width !== Math.round(w * k)) { side.width = Math.round(w * k); side.height = Math.round(h * k); }
      sg.setTransform(k, 0, 0, k, 0, 0); sg.clearRect(0, 0, w, h);
      if (!st.aid) { sg.fillStyle = '#e3b8a6'; sg.font = '14px "Red Hat Text",sans-serif'; sg.textAlign = 'center'; sg.fillText('Ayuda apagada', w / 2, h / 2); return; }
      const X = z => z / 1000 * w, Y = y => h / 2 + y / 3.3 * h / 2, [ax, ay] = st.hit;
      sg.fillStyle = '#79a9b8'; sg.beginPath(); sg.moveTo(0, 0);
      for (let y = -3; y <= 3; y += 0.1) sg.lineTo(X(st.capsuleZ(ax, y) - st.gap), Y(y));
      sg.lineTo(0, h); sg.fill();
      sg.fillStyle = '#ffe1cd';
      for (let y = -3.3; y <= 3.3; y += 0.05) if (Sim.covered(st.grid, ax, y)) sg.fillRect(X(st.capsuleZ(ax, y)) - 1.5, Y(y), 3, h / 120);
      sg.strokeStyle = 'rgba(255,60,70,.8)'; sg.lineWidth = 1; sg.beginPath();
      for (const o of [-26, 26]) { sg.moveTo(0, Y(ay) + o * st.focus / 500); sg.lineTo(X(st.focus), Y(ay)); } sg.stroke();
      sg.fillStyle = '#ff2b3c'; sg.beginPath(); sg.arc(X(st.focus), Y(ay), 4, 0, 7); sg.fill();
      sg.fillStyle = '#b9f3ff'; sg.beginPath(); sg.arc(X(st.focus + st.offset), Y(ay), 4, 0, 7); sg.fill();
      sg.font = '13px "Red Hat Text",sans-serif'; sg.textAlign = 'left'; sg.fillStyle = '#06222a'; sg.fillText('LIO', 6, 17);
      sg.textAlign = 'right'; sg.fillStyle = '#ff8c8f'; sg.fillText('mira', w - 6, 17); sg.fillStyle = '#b9f3ff'; sg.fillText('láser', w - 6, h - 8);
    }
    return { draw, drawSide, setCase, refresh() { dirty = true; }, VIEW };
  }
  window.createRenderer = createRenderer;
})();
