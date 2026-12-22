/* Dibujo del campo del microscopio y del perfil de la cámara. Solo lee el estado. */
(function () {
  const VIEW = 4.9, LIMBUS = 5.9;
  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function backdrop(n, c) {
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d'), s = n / 2 / VIEW, r = rng(c.seed), P = c.pupil * s;
    g.translate(n / 2, n / 2);
    const iris = g.createRadialGradient(0, 0, P, 0, 0, LIMBUS * s);
    iris.addColorStop(0, '#15303a'); iris.addColorStop(0.15, '#3f7480'); iris.addColorStop(1, '#244a57');
    g.fillStyle = iris; g.fillRect(-n, -n, 2 * n, 2 * n);
    for (let i = 0; i < 620; i++) {
      const a = r() * 6.2832, b = a + (r() - 0.5) * 0.08, p = P + r() * 0.3 * s, q = P + (0.4 + r() * 2.6) * s;
      g.strokeStyle = r() < 0.5 ? 'rgba(170,214,214,.22)' : 'rgba(6,24,32,.34)'; g.lineWidth = (0.4 + r()) * n / 700;
      g.beginPath(); g.moveTo(Math.cos(a) * p, Math.sin(a) * p); g.lineTo(Math.cos(b) * q, Math.sin(b) * q); g.stroke();
    }
    g.save(); g.beginPath(); g.arc(0, 0, P, 0, 7); g.clip();
    const f = g.createRadialGradient(-0.4 * s, 0.3 * s, 0, 0, 0, 4 * s);
    (c.white ? ['#ffffff', '#eceae0', '#bdb9a8'] : ['#ffc07a', '#f58237', '#a83b12']).forEach((k, i) => f.addColorStop(i / 2, k));
    g.fillStyle = f; g.fillRect(-n, -n, 2 * n, 2 * n);
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.2832, p = (0.8 + r() * 1.6) * s, q = p + (0.5 + r() * 1.8) * s;
      g.strokeStyle = c.white ? 'rgba(150,145,125,.2)' : 'rgba(120,40,8,.16)'; g.lineWidth = (0.02 + r() * 0.1) * s;
      g.beginPath(); g.moveTo(Math.cos(a) * p, Math.sin(a) * p); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); g.stroke();
    }
    g.restore();
    return cv;
  }

  function createRenderer(canvas, side) {
    const g = canvas.getContext('2d'), sg = side.getContext('2d');
    let n = 0, s = 1, back = null, shown = null;
    const circle = r => { g.beginPath(); g.arc(0, 0, r * s, 0, 7); };
    const trace = pts => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * s, p[1] * s)); };

    function prepare(c) {
      const want = Math.max(200, Math.min(1400, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))));
      if (want === n && shown === c) return;
      if (want !== n) canvas.width = canvas.height = want;
      n = want; s = n / 2 / VIEW; shown = c; back = backdrop(n, c);
    }

    /* Cápsula intacta como velo; la zona abierta se recorta con la regla par-impar. */
    function drawCapsule(st) {
      const { rexis, stained, kase } = st, visible = stained ? 1 : kase.white ? 0.16 : 0.55;
      g.beginPath(); g.arc(0, 0, kase.pupil * s, 0, 7);
      if (rexis) { st.opening.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * s, p[1] * s)); g.closePath(); }
      g.fillStyle = stained ? 'rgba(38,84,205,.46)' : kase.white ? 'rgba(214,216,205,.3)' : 'rgba(120,52,24,.26)'; g.fill('evenodd');
      if (!rexis) return;
      trace(rexis.path); g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = stained ? 'rgba(14,34,120,.9)' : `rgba(70,22,4,${visible})`; g.lineWidth = 0.075 * s; g.stroke();
      g.strokeStyle = `rgba(255,250,235,${visible})`; g.lineWidth = 0.028 * s; g.stroke();
    }

    function drawFlap(st) {
      if (!st.flap) return;
      const { stained, kase } = st, k = stained ? 1 : kase.white ? 0.3 : 0.7;
      g.save(); g.globalAlpha = st.flapAlpha;
      g.save(); g.translate(0.07 * s, 0.09 * s); trace(st.flap); g.fillStyle = `rgba(20,8,20,${0.25 * k})`; g.fill(); g.restore();
      trace(st.flap); const a = st.flap[0], b = st.flap[Math.floor(st.flap.length / 2)];
      const f = g.createLinearGradient(a[0] * s, a[1] * s, b[0] * s, b[1] * s + 1);
      const tone = stained ? ['rgba(30,66,190,.88)', 'rgba(104,150,248,.8)'] : [`rgba(255,214,180,${0.5 * k})`, `rgba(255,246,232,${0.75 * k})`];
      f.addColorStop(0, tone[0]); f.addColorStop(1, tone[1]); g.fillStyle = f; g.fill();
      g.strokeStyle = `rgba(255,255,255,${0.9 * k})`; g.lineWidth = 0.03 * s; g.stroke(); g.restore();
    }

    function drawLens() {
      g.lineCap = 'round'; g.lineWidth = 0.1 * s;
      for (const q of [0, Math.PI]) { g.save(); g.rotate(q + 0.5); g.strokeStyle = 'rgba(40,110,190,.75)'; g.beginPath(); g.arc(1.5 * s, 0, 2.6 * s, -1.6, -0.35); g.stroke(); g.restore(); }
      circle(Sim.OPTIC); g.fillStyle = 'rgba(210,238,255,.2)'; g.fill(); g.lineWidth = 0.05 * s; g.strokeStyle = 'rgba(235,250,255,.95)'; g.stroke();
    }

    function drawAids(st) {
      if (st.guide) {
        g.setLineDash([0.09 * s, 0.12 * s]); g.lineWidth = Math.max(1, 0.022 * s); g.strokeStyle = st.kase.white && !st.stained ? 'rgba(10,50,90,.75)' : 'rgba(255,255,255,.75)';
        circle(2.625); g.stroke(); g.setLineDash([]);
      }
      if (!st.arrow || !st.tipArrow) return;
      const [[x, y], [u, v]] = st.tipArrow, L = 0.75;
      for (const [w, c] of [[0.13, '#0a2a42'], [0.065, st.danger ? '#ff4b3a' : '#ffffff']]) {
        g.strokeStyle = c; g.lineWidth = w * s; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x * s, y * s); g.lineTo((x + u * L) * s, (y + v * L) * s);
        for (const q of [2.5, -2.5]) { g.moveTo((x + u * L) * s, (y + v * L) * s); g.lineTo((x + u * L + (u * Math.cos(q) - v * Math.sin(q)) * 0.24) * s, (y + v * L + (u * Math.sin(q) + v * Math.cos(q)) * 0.24) * s); }
        g.stroke();
      }
    }

    /* Instrumento que entra por la incisión, abajo a la derecha. */
    function drawTool(st) {
      const [x, y] = st.tool, a = Math.atan2(5.6 - y, 3.6 - x), open = st.closed ? 0.02 : 0.13;
      g.save(); g.translate(x * s, y * s); g.rotate(a); g.lineCap = 'round';
      const metal = g.createLinearGradient(0, -0.2 * s, 0, 0.2 * s); metal.addColorStop(0, '#fbfdff'); metal.addColorStop(0.5, '#9fb2c0'); metal.addColorStop(1, '#4a5c69');
      g.fillStyle = metal; g.strokeStyle = '#223440'; g.lineWidth = 0.02 * s;
      if (st.needle) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0.22 * s, -0.2 * s); g.lineTo(0.42 * s, -0.09 * s); g.lineTo(9 * s, -0.13 * s); g.lineTo(9 * s, 0.13 * s); g.lineTo(0.3 * s, 0.06 * s); g.closePath(); g.fill(); g.stroke(); }
      else for (const k of [-1, 1]) { g.beginPath(); g.moveTo(0, k * open * s); g.quadraticCurveTo(0.7 * s, k * (open + 0.16) * s, 1.7 * s, k * 0.05 * s); g.lineTo(9 * s, k * 0.02 * s); g.lineTo(9 * s, k * 0.2 * s); g.lineTo(1.7 * s, k * 0.18 * s); g.quadraticCurveTo(0.7 * s, k * (open + 0.28) * s, 0, k * (open + 0.05) * s); g.closePath(); g.fill(); g.stroke(); }
      g.restore();
    }

    function draw(st) {
      prepare(st.kase); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.translate(n / 2, n / 2);
      g.save(); circle(st.kase.pupil); g.clip();
      if (st.implant) drawLens();
      drawCapsule(st);
      if (st.runaway) { trace(st.runaway); g.strokeStyle = '#7d0d12'; g.lineWidth = 0.14 * s; g.stroke(); g.strokeStyle = '#ffe3d8'; g.lineWidth = 0.04 * s; g.stroke(); }
      if (st.cutLine) { trace(st.cutLine); g.lineCap = 'round'; g.strokeStyle = '#4a1606'; g.lineWidth = 0.09 * s; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 0.03 * s; g.stroke(); }
      g.restore();
      drawFlap(st);
      g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, r] of [[-0.9, -1.1, 0.17], [-0.45, -1.25, 0.1]]) { g.beginPath(); g.ellipse(x * s, y * s, r * s, r * 0.8 * s, 0.3, 0, 7); g.fill(); }
      drawAids(st); if (st.tool) drawTool(st);
      const v = g.createRadialGradient(0, 0, n * 0.36, 0, 0, n * 0.5); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,8,16,.7)'); g.fillStyle = v; g.fillRect(-n, -n, 2 * n, 2 * n);
    }

    /* Perfil: córnea arriba, cristalino abajo. Sin viscoelástico el cristalino se abomba. */
    function drawSide(ovd, white) {
      const k = Math.min(2, devicePixelRatio || 1), w = side.clientWidth, h = side.clientHeight;
      if (side.width !== Math.round(w * k)) { side.width = Math.round(w * k); side.height = Math.round(h * k); }
      sg.setTransform(k, 0, 0, k, 0, 0); sg.clearRect(0, 0, w, h);
      const base = h * 0.8, top = base - h * (0.1 + 0.62 * (1 - ovd)), cx = w / 2, half = Math.min(w * 0.42, 150);
      sg.fillStyle = 'rgba(150,215,245,.3)'; sg.beginPath(); sg.moveTo(cx - half, base); sg.quadraticCurveTo(cx, -h * 0.55, cx + half, base); sg.fill();
      sg.strokeStyle = '#e6f6ff'; sg.lineWidth = 4; sg.stroke();
      sg.fillStyle = white ? '#eceae0' : '#f58237'; sg.beginPath(); sg.moveTo(cx - half * 0.8, base); sg.quadraticCurveTo(cx, top, cx + half * 0.8, base); sg.quadraticCurveTo(cx, h * 1.25, cx - half * 0.8, base); sg.fill();
      sg.strokeStyle = '#2a5fe0'; sg.lineWidth = 3; sg.beginPath(); sg.moveTo(cx - half * 0.8, base); sg.quadraticCurveTo(cx, top, cx + half * 0.8, base); sg.stroke();
    }
    return { draw, drawSide, VIEW };
  }
  window.createRenderer = createRenderer;
})();
