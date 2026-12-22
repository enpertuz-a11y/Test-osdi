(function () {
  const $ = id => document.getElementById(id);
  const CASES = [
    { name: 'Primer láser', seed: 11, pearls: 500, fibrosis: 0, threshold: 0.8, gap: 90, iolFactor: 1, tilt: [0, 0], z: 480, motion: 0.02,
      brief: 'Opacidad leve por perlas, LIO acrílica y paciente tranquilo. Ideal para aprender a juntar las miras.' },
    { name: 'Perlas densas', seed: 29, pearls: 1700, fibrosis: 0.1, threshold: 1, gap: 70, iolFactor: 1, tilt: [30, -20], z: 420, motion: 0.05,
      brief: 'Perlas de Elschnig en toda la pupila y cápsula algo inclinada. El foco cambia de un lado al otro.' },
    { name: 'Fibrosis', seed: 43, pearls: 250, fibrosis: 1, threshold: 1.9, gap: 60, iolFactor: 1, tilt: [-20, 25], z: 520, motion: 0.05,
      brief: 'Placa fibrosa gruesa. La energía habitual no la rompe: sube poco a poco y vigila el total.' },
    { name: 'LIO de silicona', seed: 57, pearls: 900, fibrosis: 0.25, threshold: 1, gap: 10, iolFactor: 1.4, tilt: [20, 30], z: 460, motion: 0.05,
      brief: 'La cápsula está pegada a una lente que se marca con facilidad. El desfase posterior y la energía baja son clave.' },
    { name: 'Paciente inquieto', seed: 71, pearls: 1100, fibrosis: 0.3, threshold: 1.1, gap: 60, iolFactor: 1, tilt: [-30, -25], z: 440, motion: 0.3,
      brief: 'El ojo se mueve. Espera la pausa antes de disparar o coloca la lente de contacto para estabilizarlo.' }
  ];
  const START = { focus: 250, energy: 1.2, offset: 0, lens: false, aid: true, guide: true, sound: true };
  const FIELDS = { focus: ['value', v => `${v} µm`], energy: ['value', v => `${v.toFixed(1).replace('.', ',')} mJ`], offset: ['value', v => v ? `+${v} µm` : '0 µm'], lens: ['checked'], aid: ['checked'], guide: ['checked'], sound: ['checked'] };
  const MESSAGES = {
    none: 'Sin efecto: la energía no alcanza para la ruptura óptica.', weak: 'La cápsula no cedió. Afina el foco o sube un poco la energía.',
    vitreous: 'Muy posterior: el pulso cayó en el vítreo.', iol: 'Muy anterior: el pulso cayó dentro de la LIO.',
    open: 'Ahí ya está abierto. Dispara sobre el borde que aún tiene tensión.', cut: 'Buen impacto. Sigue la línea de tensión.'
  };
  const EMPTY = { shots: 0, useful: 0, energy: 0, pits: 0, centralPits: 0, fragments: 0, opening: 0, offOptic: 0 };
  const STEPS_PER_SECOND = 360, MAX_SETTLE = 1800, REST_MOVE = 0.0006, RECHARGE = 220, BEST_KEY = 'capsulotomia-mejores';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = createRenderer($('eye'), $('side'));
  let set = START, current = 0, stats = EMPTY, mesh, grid, pits, floaters, aim = [0, -1.9], eye = [0, 0], zDrift = 0;
  let settling = false, pending = 0, flash = 0, flashAt = [0, 0], lastShot = 0, last = 0, clock = 0, audio, done = false;

  const best = (() => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; } })();
  const saveBest = () => { try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* sin almacenamiento: solo se pierde el récord */ } };
  const kase = () => CASES[current];
  const capsuleZ = (x, y) => kase().z + zDrift + kase().tilt[0] * x + kase().tilt[1] * y - 22 * (x * x + y * y);
  const hit = () => [aim[0] - eye[0], aim[1] - eye[1]];
  const say = text => { const p = document.createElement('span'); p.textContent = text; $('msg').replaceChildren(p); };
  const fmt = v => v.toFixed(1).replace('.', ',');

  function change(patch) {
    const next = { ...set, ...patch };
    for (const k of ['focus', 'energy', 'offset']) next[k] = Math.max(+$(k).min, Math.min(+$(k).max, next[k]));
    set = next;
    for (const [k, [prop, label]] of Object.entries(FIELDS)) { $(k)[prop] = set[k]; if (label) $(k + 'Out').textContent = label(set[k]); }
  }
  function showStats() {
    $('sOpen').textContent = fmt(stats.opening) + ' mm'; $('sShots').textContent = stats.shots;
    $('sEnergy').textContent = Math.round(stats.energy); $('sPits').textContent = stats.pits;
    $('chart').style.filter = `blur(${((1 - Sim.clearFraction(grid, Sim.CENTRAL)) * 6 + Math.min(2, stats.centralPits * 0.2)).toFixed(1)}px)`;
  }
  function showCases() {
    [...$('cases').children].forEach((b, i) => { b.setAttribute('aria-pressed', i === current); b.textContent = CASES[i].name + (best[i] ? ` · ${best[i]}` : ''); });
    $('brief').textContent = kase().brief;
  }
  function showReport(open) {
    $('report').hidden = !open;
    document.querySelectorAll('header,main,.learn,footer').forEach(e => { e.inert = open; });
  }
  /* Texto de la posición de la mira: la misma ayuda del corte lateral, legible por lector de pantalla. */
  function describeAim(error) {
    const near = Math.abs(error) < 25, text = !set.aid ? 'Ayuda de profundidad apagada'
      : near ? 'Mira sobre la cápsula' : `Mira ${Math.round(Math.abs(error) / 25) * 25} µm ${error < 0 ? 'por delante' : 'por detrás'}`;
    if ($('depth').textContent !== text) { $('depth').textContent = text; $('focus').setAttribute('aria-valuetext', `${set.focus} micras. ${text}`); }
  }
  function start(i, saved) {
    current = i; mesh = Sim.createMesh(); pits = []; floaters = []; stats = EMPTY; done = false; flash = 0; aim = [0, -1.9];
    if (saved) { mesh.pos.set(saved.pos); mesh.rest.set(saved.rest); mesh.alive.set(saved.alive); mesh.offOptic = saved.stats.offOptic; pits = saved.pits; stats = saved.stats; }
    grid = Sim.coverage(mesh); settling = true; view.setCase(kase()); showReport(false); change({}); showCases(); showStats();
    say(saved ? 'Caso recuperado.' : 'Junta las dos miras rojas con el foco y pon desfase posterior antes del primer disparo.');
  }

  function bang() {
    if (!set.sound) return;
    try {
      audio = audio || new AudioContext(); const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
      o.type = 'square'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.05);
      v.gain.setValueAtTime(0.07, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(v).connect(audio.destination); o.start(t); o.stop(t + 0.08);
    } catch { set = { ...set, sound: false }; $('sound').checked = false; }
  }
  function fire() {
    const now = performance.now();
    if (done || !$('report').hidden || now - lastShot < RECHARGE) return;
    lastShot = now; const [x, y] = hit();
    if (Math.hypot(x, y) > 3.4) { say('La mira está sobre el iris. Vuelve a la pupila.'); return; }
    const c = kase(), r = Sim.classifyShot({ d: set.focus + set.offset - capsuleZ(x, y), gap: c.gap, energy: set.energy, iolFactor: c.iolFactor, threshold: c.threshold, hasCapsule: Sim.covered(grid, x, y), lens: set.lens });
    const central = r.pit && Math.hypot(x, y) < Sim.CENTRAL;
    if (r.pit) pits = [...pits, [x, y, 0.04 + set.energy * 0.012]];
    if (r.radius) { Sim.cut(mesh, x, y, r.radius); settling = true; }
    if (r.kind !== 'none') { flash = calm ? 0.4 : 1; flashAt = [...aim]; }
    stats = { ...stats, shots: stats.shots + 1, energy: stats.energy + set.energy, useful: stats.useful + (r.kind === 'cut' ? 1 : 0), pits: stats.pits + (r.pit ? 1 : 0), centralPits: stats.centralPits + (central ? 1 : 0) };
    bang(); say(r.pit ? 'Marcaste la LIO. Lleva el foco más atrás o aumenta el desfase.' : MESSAGES[r.kind]); showStats();
  }

  function settle(steps) {
    let moved = 0; const before = mesh.version;
    for (let i = 0; i < steps; i++) moved = Sim.step(mesh);
    const free = Sim.releaseFragments(mesh), big = free.filter(f => f.area > 0.3).length;
    floaters = [...floaters, ...free.map(f => ({ polys: f.polys, age: 0 }))];
    if (big) { stats = { ...stats, fragments: stats.fragments + big }; say('Se soltó un fragmento libre hacia el vítreo.'); }
    if (mesh.offOptic > 0 && !stats.offOptic) say('El corte pasó el borde de la óptica: riesgo de paso de vítreo.');
    stats = { ...stats, offOptic: mesh.offOptic };
    settling = moved > REST_MOVE || mesh.tearing > 0;
    if (before !== mesh.version || !settling || Math.floor(clock * 60) % 6 === 0) {
      grid = Sim.coverage(mesh); stats = { ...stats, opening: Sim.openingDiameter(mesh, grid) }; showStats();
    }
  }
  /* Deriva lenta con sacudidas; la lente de contacto estabiliza el ojo. */
  function moveEye() {
    const a = kase().motion * (set.lens ? 0.3 : 1), t = clock, jerk = Math.max(0, Math.sin(t * 0.9)) ** 6;
    eye = [a * (Math.sin(t * 1.1) * 0.5 + jerk * Math.sin(t * 7) * 1.4), a * (Math.sin(t * 0.8 + 1) * 0.5 + jerk * Math.cos(t * 5))];
    zDrift = a * 160 * Math.sin(t * 0.6);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    moveEye(); const meshMoved = settling; pending = settling ? pending + dt * STEPS_PER_SECOND : 0;
    if (pending >= 1) { const n = Math.floor(pending); pending -= n; settle(n); }
    flash = Math.max(0, flash - dt * 5); floaters = floaters.map(f => ({ ...f, age: f.age + dt })).filter(f => f.age < 3);
    const h = hit(), st = { mesh, meshMoved, grid, pits, floaters, eye, aim, hit: h, flash, flashAt, capsuleZ, gap: kase().gap, focus: set.focus, offset: set.offset, aid: set.aid, guide: set.guide, aimError: set.focus - capsuleZ(...h) };
    view.draw(st); view.drawSide(st); describeAim(st.aimError); requestAnimationFrame(frame);
  }

  function tips(s) {
    const t = [];
    if (s.opening < 3.5) t.push('Apertura menor de 3,5 mm. Alarga los brazos de la cruz y corta los colgajos que aún tiran.');
    if (s.offOptic) t.push('El corte pasó el borde de la óptica. Quédate dentro del círculo guía.');
    if (s.centralPits) t.push(`${s.centralPits} de tus marcas en la LIO están en los 3 mm centrales. Usa 100 a 250 µm de desfase y empieza lejos del centro.`);
    else if (s.pits) t.push('Hubo marcas en la LIO, pero fuera del eje visual. Aumenta el desfase posterior.');
    if (s.energy > 80) t.push('Pasaste de 80 mJ. Usa menos disparos y aprovecha las líneas de tensión.');
    if (s.shots && s.useful / s.shots < 0.7) t.push('Muchos disparos no cortaron. Reenfoca hasta unir las miras cada vez que cambies de zona.');
    if (s.fragments) t.push('Quedó un fragmento libre. Evita cerrar el corte en círculo.');
    return t.length ? t : ['Técnica limpia: apertura útil, lente intacta y energía contenida.'];
  }
  function finish() {
    if (!stats.shots) { say('Todavía no has disparado.'); return; }
    /* La nota se calcula con los colgajos ya en reposo, no a mitad de la retracción. */
    for (let i = 0; settling && i < MAX_SETTLE; i += 30) settle(30);
    settling = false; mesh.version++; view.refresh();
    done = true; const r = Sim.score(stats), record = r.total > (best[current] || 0);
    if (record) { best[current] = r.total; saveBest(); }
    $('rTitle').textContent = r.total >= 85 ? 'Capsulotomía excelente' : r.total >= 60 ? 'Capsulotomía aceptable' : 'A practicar de nuevo';
    $('total').textContent = r.total; $('best').textContent = record ? '· nuevo récord' : `· tu récord es ${best[current] || 0}`;
    $('bars').innerHTML = [['Apertura', 'opening', 35], ['LIO intacta', 'lens', 25], ['Energía total', 'energy', 20], ['Puntería', 'aim', 10], ['Sin fragmentos', 'clean', 10]]
      .map(([n, k, max]) => `<div class="bar"><span>${n}</span><i><b style="width:${r.parts[k] / max * 100}%"></b></i><span>${r.parts[k]}/${max}</span></div>`).join('');
    $('tips').innerHTML = tips(stats).map(t => `<li>${t}</li>`).join('');
    showCases(); showReport(true); $('again').focus();
  }

  function bindAim() {
    const c = $('eye'), scale = () => view.VIEW * 2 / c.clientWidth; let touch = null;
    const limit = (x, y) => { const r = Math.hypot(x, y), k = r > 4 ? 4 / r : 1; return [x * k, y * k]; };
    c.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { if (e.button === 0) fire(); return; }
      if (touch) return;
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { const b = c.getBoundingClientRect(); aim = limit((e.clientX - b.left - b.width / 2) * scale(), (e.clientY - b.top - b.height / 2) * scale()); return; }
      if (!touch || touch.id !== e.pointerId) return;
      aim = limit(aim[0] + (e.clientX - touch.x) * scale(), aim[1] + (e.clientY - touch.y) * scale()); touch = { ...touch, x: e.clientX, y: e.clientY };
    });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { if (touch && touch.id === e.pointerId) touch = null; });
    c.addEventListener('wheel', e => { e.preventDefault(); change({ focus: set.focus + Math.sign(e.deltaY) * 15 }); }, { passive: false });
    const move = (x, y) => () => { aim = limit(aim[0] + x, aim[1] + y); };
    const keys = { ArrowUp: move(0, -0.08), ArrowDown: move(0, 0.08), ArrowLeft: move(-0.08, 0), ArrowRight: move(0.08, 0), w: () => change({ focus: set.focus + 15 }), s: () => change({ focus: set.focus - 15 }), e: () => change({ energy: +(set.energy + 0.1).toFixed(1) }), q: () => change({ energy: +(set.energy - 0.1).toFixed(1) }), ' ': fire };
    addEventListener('keydown', e => {
      const act = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!act || e.ctrlKey || e.metaKey || e.altKey || !$('report').hidden || document.activeElement !== c) return;
      e.preventDefault(); act();
    });
  }

  function boot(saved) {
    $('cases').innerHTML = CASES.map(() => '<button></button>').join('');
    [...$('cases').children].forEach((b, i) => b.addEventListener('click', () => start(i)));
    for (const k of Object.keys(FIELDS)) $(k).addEventListener('input', e => change({ [k]: FIELDS[k][0] === 'checked' ? e.target.checked : +e.target.value }));
    $('fire').addEventListener('click', fire); $('finish').addEventListener('click', finish);
    $('restart').addEventListener('click', () => start(current)); $('again').addEventListener('click', () => start(current));
    $('next').addEventListener('click', () => start((current + 1) % CASES.length));
    $('look').addEventListener('click', () => { showReport(false); say('Caso terminado. Pulsa Reiniciar para repetirlo.'); $('restart').focus(); });
    addEventListener('keydown', e => {
      if ($('report').hidden) return;
      if (e.key === 'Escape') { $('look').click(); return; }
      if (e.key !== 'Tab') return;
      const b = [...$('report').querySelectorAll('button')], i = b.indexOf(document.activeElement);
      e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    });
    bindAim(); if (saved && saved.set) set = { ...START, ...saved.set };
    start(saved && CASES[saved.current] ? saved.current : 0, saved && saved.pos ? saved : null);
    if (saved && saved.done) finish();
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ set, current, stats, pits, done, pos: [...mesh.pos], rest: [...mesh.rest], alive: [...mesh.alive] }));
  if (hot && hot.ready) hot.ready(d => boot(d)); else boot(hot && hot.data);
})();
