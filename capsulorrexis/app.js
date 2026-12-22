(function () {
  const $ = id => document.getElementById(id);
  const CASES = [
    { name: 'Primera rexis', seed: 5, pupil: 3.9, drift: 1, leak: 0.012, ovd: 1, brief: 'Buen reflejo rojo, pupila amplia y cámara estable. Ideal para aprender a guiar y retomar el colgajo.' },
    { name: 'Cámara inestable', seed: 17, pupil: 3.8, drift: 1.1, leak: 0.045, ovd: 0.8, brief: 'El viscoelástico se escapa por la incisión. Vigila la cámara y rellena antes de seguir tirando.' },
    { name: 'Catarata blanca', seed: 23, pupil: 3.8, drift: 1.2, leak: 0.022, ovd: 0.55, white: true, brief: 'No hay reflejo rojo y el cristalino está a presión. Tiñe la cápsula y llena la cámara antes de puncionar.' },
    { name: 'Paciente joven', seed: 31, pupil: 3.9, drift: 1.7, leak: 0.02, ovd: 1, brief: 'Cápsula muy elástica: el desgarro busca la periferia. Tira más hacia el centro y retoma a menudo.' },
    { name: 'Pupila pequeña', seed: 47, pupil: 2.75, drift: 1.1, leak: 0.018, ovd: 1, brief: 'El iris está muy cerca del borde que necesitas. Si el desgarro se abre, dejas de verlo.' }
  ];
  const FILL = 0.35, WHITE_SAFE = 0.85, MIN_CUT = 1.3, MAX_CUT = 3, PUNCTURE_ZONE = 1.2, LAG = 0.07, JERK_PAUSE = 0.7, END_DELAY = 1.5;
  const REACH = { mouse: 0.8, touch: 2.2 }, BEST_KEY = 'capsulorrexis-mejores', LIMIT = 4.6;
  const view = createRenderer($('eye'), $('side'));
  let current = 0, phase, rexis, hold, ovd, stained, counts, pointer, tool, offset, puncture, rest, anchor, outcome, ended, lastJerk, wasFar, last = 0, shownReport, ovdLevel = 'low';

  const best = (() => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; } })();
  const saveBest = () => { try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* sin almacenamiento: solo se pierde el récord */ } };
  const kase = () => CASES[current], fmt = v => v.toFixed(1).replace('.', ',');
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const limit = ([x, y]) => { const r = Math.hypot(x, y), k = r > LIMIT ? LIMIT / r : 1; return [x * k, y * k]; };
  const say = text => { const p = document.createElement('span'); p.textContent = text; $('msg').replaceChildren(p); };
  const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };

  function showCases() {
    [...$('cases').children].forEach((b, i) => { b.setAttribute('aria-pressed', i === current); b.textContent = CASES[i].name + (best[i] ? ` · ${best[i]}` : ''); });
    $('brief').textContent = kase().brief;
  }
  function showReport(open) {
    $('report').hidden = !open;
    document.querySelectorAll('header,main,.learn,footer').forEach(e => { e.inert = open; });
  }
  function start(i, saved) {
    current = i; phase = 'cut'; rexis = null; ovd = kase().ovd; stained = false; counts = { jerks: 0, excursions: 0 };
    hold = null; pointer = [0.6, 0.6]; tool = pointer; offset = [0, 0]; puncture = null; rest = null; anchor = null; outcome = null; ended = 0; lastJerk = 0; wasFar = false; shownReport = false;
    if (saved) ({ phase, rexis, ovd, stained, counts, outcome, shownReport } = saved);
    if (saved) { ended = phase === 'done' ? END_DELAY : 0; wasFar = !!rexis && Math.hypot(...rexis.tip) > Sim.WARN_RADIUS - 0.15; }
    showReport(false); showCases();
    say(saved ? 'Caso recuperado.' : kase().ovd < 0.9 ? 'Rellena la cámara. Después pulsa cerca del centro y arrastra hacia fuera.' : 'Pulsa cerca del centro y arrastra hacia fuera hasta el círculo guía.');
  }

  const fold = () => Sim.foldMatrix(rexis, anchor, anchor && rest);
  const outline = () => [rexis.puncture, ...rexis.path];

  function press(kind) {
    if (phase === 'cut') {
      if (Math.hypot(...pointer) > PUNCTURE_ZONE) { say('Punciona más cerca del centro.'); return; }
      puncture = pointer; return;
    }
    if (phase !== 'tear' || hold) return;
    const map = fold(), pts = rexis.path.map(map);
    const { index, gap } = Sim.nearest(rexis, pts, pointer);
    if (gap > REACH[kind]) { say('Acerca la pinza al borde libre del colgajo, junto al desgarro.'); return; }
    hold = Sim.grasp(rexis, index); anchor = rexis.path[index]; rest = pts[index]; tool = rest; offset = [rest[0] - pointer[0], rest[1] - pointer[1]];
    say(hold.length > 1.5 ? 'Tomaste lejos del desgarro: tendrás poco control.' : 'Colgajo tomado. Llévalo por delante, siguiendo el círculo.');
  }
  function release() {
    if (puncture) { finishCut(); return; }
    if (hold) { hold = null; pointer = limit([pointer[0] + offset[0], pointer[1] + offset[1]]); offset = [0, 0]; say('Colgajo suelto. Vuelve a tomarlo cerca del desgarro.'); }
  }
  function finishCut() {
    const from = puncture, r = Math.hypot(...pointer); puncture = null;
    if (dist(from, pointer) < 0.8 || r < MIN_CUT) { say('Corte demasiado corto. Arrastra hasta el círculo guía.'); return; }
    if (kase().white && ovd < WHITE_SAFE) {
      const u = [pointer[0] / r, pointer[1] / r]; rexis = { ...Sim.openFlap(from, pointer, 1), status: 'lost', runaway: [[-u[0] * 4, -u[1] * 4], [u[0] * 4, u[1] * 4]] };
      end('flag', 'La cápsula se partió de lado a lado por la presión del cristalino.'); return;
    }
    const k = Math.min(1, MAX_CUT / r); rexis = Sim.openFlap(from, [pointer[0] * k, pointer[1] * k], $('clock').checked ? 1 : -1);
    phase = 'tear'; anchor = null; say('Primer colgajo listo. Tómalo por el borde, cerca de la flecha.');
  }
  function inject() {
    if (phase === 'done') return;
    if (hold || puncture) { say('Suelta el instrumento antes de inyectar.'); return; }
    ovd = Math.min(1, ovd + FILL); say(ovd > 0.95 ? 'Cámara llena y cristalino aplanado.' : 'Cámara más profunda.');
  }
  function dye() {
    if (phase === 'done' || stained) return;
    if (hold || puncture) { say('Suelta el instrumento antes de teñir.'); return; }
    stained = true; say('Cápsula teñida: ahora el borde se ve azul.');
  }
  function end(kind, message) { phase = 'done'; hold = null; outcome = kind; ended = 0; say(message); }

  function tear(dt, now) {
    const want = limit([pointer[0] + offset[0], pointer[1] + offset[1]]), k = 1 - Math.exp(-dt / LAG);
    tool = [tool[0] + (want[0] - tool[0]) * k, tool[1] + (want[1] - tool[1]) * k]; rest = tool;
    const before = rexis.rescues, r = Sim.pull(rexis, hold, tool, { ovd, drift: kase().drift, dt }); rexis = r.state; hold = r.hold;
    const far = Math.hypot(...rexis.tip) > Sim.WARN_RADIUS;
    if (r.speed > Sim.JERK_SPEED && now - lastJerk > JERK_PAUSE) { lastJerk = now; counts = { ...counts, jerks: counts.jerks + 1 }; say('Tirón brusco. Más despacio.'); }
    if (far && !wasFar) { counts = { ...counts, excursions: counts.excursions + 1 }; say('¡Se va a la periferia! Suelta, rellena la cámara y tira hacia atrás y al centro.'); }
    wasFar = wasFar ? Math.hypot(...rexis.tip) > Sim.WARN_RADIUS - 0.15 : far;
    if (rexis.rescues > before) say('Rescate en marcha: el desgarro vuelve hacia el centro.');
    if (rexis.status === 'closed') end('closed', 'Rexis completa.');
    if (rexis.status === 'lost') { const u = Math.hypot(...rexis.tip); rexis = { ...rexis, runaway: [rexis.tip, rexis.tip.map(v => v / u * 5)] }; end('lost', 'El desgarro llegó a la zónula.'); }
  }

  /* Dirección en la que avanzaría el desgarro con la tracción actual. */
  function arrow() {
    if (phase !== 'tear') return null;
    if (!hold || dist(tool, rexis.tip) < 0.1) return [rexis.tip, rexis.heading];
    const unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, p = unit([tool[0] - rexis.tip[0], tool[1] - rexis.tip[1]]), o = unit(rexis.tip);
    const push = Sim.outward(hold, { ovd, drift: kase().drift }, 0);
    return [rexis.tip, unit([p[0] + o[0] * push, p[1] + o[1] * push])];
  }
  function panel(dir) {
    const v = Math.round(ovd * 100); text('ovdOut', v + ' %'); $('ovdBar').style.width = v + '%'; $('ovdBar').className = ovd < 0.7 ? 'low' : '';
    const level = ovd < 0.6 ? 'low' : 'ok'; if (level === 'low' && ovdLevel === 'ok' && phase !== 'done') say('La cámara se está vaciando. Suelta y rellena.'); ovdLevel = level;
    text('depth', ovd < 0.5 ? 'Cristalino abombado: el desgarro huirá' : ovd < 0.85 ? 'La cámara se está vaciando' : 'Cámara profunda, cristalino aplanado');
    text('sTurn', rexis && outcome !== 'flag' ? Math.min(100, Math.floor(rexis.swept / Math.PI / 2 * 100)) + ' %' : '0 %');
    text('sSize', rexis ? fmt(Math.hypot(...rexis.tip) * 2) + ' mm' : '–'); text('sHold', hold ? fmt(hold.length) + ' mm' : '–');
    $('dye').disabled = stained; text('dye', stained ? 'Cápsula teñida' : 'Teñir con azul tripano');
    return dir;
  }
  function frame(now) {
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)); last = now;
    if (phase !== 'done') ovd = Math.max(0.1, ovd - kase().leak * dt);
    if (phase === 'tear' && hold) tear(dt, now / 1000); else tool = limit([pointer[0] + offset[0], pointer[1] + offset[1]]);
    if (phase === 'tear' && !hold && anchor) {
      const flat = Sim.foldMatrix(rexis)(anchor), k = 1 - Math.exp(-dt / 0.12); rest = [rest[0] + (flat[0] - rest[0]) * k, rest[1] + (flat[1] - rest[1]) * k];
    }
    if (phase === 'done') { ended += dt; if (ended > END_DELAY && !shownReport) report(); }
    const dir = panel(arrow()), closed = outcome === 'closed', gone = closed ? Math.min(1, ended / 1.1) : 0;
    const shape = rexis && outcome !== 'flag' ? outline() : null, map = shape && fold();
    const flap = shape && gone < 1 ? shape.map(map).map(([x, y]) => [x + gone * gone * 3.5, y + gone * gone * 5]) : null;
    view.draw({ kase: kase(), rexis: shape && rexis, opening: closed ? rexis.path : shape, stained, flap, flapAlpha: 1 - gone, implant: closed && ended > 0.7, runaway: rexis && rexis.runaway,
      cutLine: puncture && [puncture, pointer], guide: $('guide').checked, arrow: $('arrow').checked, tipArrow: dir, danger: dir && dir[1][0] * rexis.tip[0] + dir[1][1] * rexis.tip[1] > 0.3 * Math.hypot(...rexis.tip),
      tool: phase === 'done' ? null : tool, closed: !!hold, needle: phase === 'cut' });
    view.drawSide(ovd, kase().white); requestAnimationFrame(frame);
  }

  function tips(m) {
    if (outcome === 'flag') return ['Es el signo de la bandera argentina. En una catarata blanca, llena la cámara por encima del 85 % antes de puncionar.'];
    const t = [];
    if (outcome === 'lost') t.push('Cuando la flecha se ponga roja, para. Rellena, retoma cerca y tira hacia atrás y al centro.', 'Retoma el colgajo antes de que pase de 1,5 mm libres.');
    if (outcome === 'open') t.push('El círculo quedó sin cerrar. Sigue hasta el 100 % de avance.');
    if (outcome === 'closed') {
      if (m.diameter < 4.9) t.push('Quedó pequeña. Una rexis chica dificulta la cirugía y puede contraerse.');
      if (m.diameter > 5.6) t.push('Quedó grande. El borde puede no cubrir la óptica de 6 mm.');
      if (m.irregularity > 0.06) t.push('El borde es irregular. Haz avances cortos y mantén la pinza por delante del desgarro.');
      if (m.decentration > 0.35) t.push(`Está descentrada ${fmt(m.decentration)} mm. Compara con el círculo guía en cada cuarto.`);
      if (m.closure > 0.45) t.push('El final quedó muy por fuera del inicio y el borde hace un escalón. Vuelve al radio inicial en el último cuarto.');
      if (m.closure < -0.2) t.push('Cerraste por dentro del inicio y puede quedar un pico. Termina un poco por fuera.');
    }
    if (counts.excursions && outcome !== 'lost') t.push('El desgarro llegó a acercarse a la periferia. Corrige hacia el centro en cuanto la flecha apunte hacia fuera.');
    if (counts.jerks) t.push(`Hubo ${counts.jerks} ${counts.jerks === 1 ? 'tirón brusco' : 'tirones bruscos'}. La velocidad empuja el desgarro hacia fuera.`);
    if (rexis && rexis.rescues && outcome === 'closed') t.push('Buen rescate: recuperaste el desgarro antes de perderlo.');
    return t.length ? t : ['Rexis continua, centrada y del tamaño justo.'];
  }
  function report() {
    shownReport = true;
    const m = Sim.measure(rexis), r = outcome === 'flag' ? Sim.score(m, { jerks: 9, excursions: 9, status: 'lost' }) : Sim.score(m, { ...counts, status: outcome, progress: rexis.swept / Math.PI / 2 });
    const record = outcome === 'closed' && r.total > (best[current] || 0); if (record) { best[current] = r.total; saveBest(); }
    $('rTitle').textContent = outcome === 'flag' ? 'Bandera argentina' : outcome === 'lost' ? 'Desgarro radial' : outcome === 'open' ? 'Rexis incompleta' : r.total >= 85 ? 'Rexis excelente' : r.total >= 60 ? 'Rexis aceptable' : 'A practicar de nuevo';
    $('total').textContent = r.total; $('best').textContent = record ? '· nuevo récord' : `· tu récord es ${best[current] || 0}`;
    $('facts').textContent = outcome === 'closed' ? `Diámetro medio de ${fmt(m.diameter)} mm. Solapa al menos 0,1 mm una óptica de 6 mm en el ${Math.round(m.coverage * 100)} % del borde.` : 'Sin un borde continuo no hay puntos de tamaño, forma, centrado ni cierre.';
    $('bars').innerHTML = [['Tamaño', 'size', 30], ['Redondez', 'round', 25], ['Control', 'control', 20], ['Centrado', 'center', 15], ['Cierre', 'closure', 10]]
      .map(([n, k, max]) => `<div class="bar"><span>${n}</span><i><b style="width:${r.parts[k] / max * 100}%"></b></i><span>${r.parts[k]}/${max}</span></div>`).join('');
    $('tips').innerHTML = tips(m).map(t => `<li>${t}</li>`).join('');
    showCases(); showReport(true); $('rTitle').focus();
  }

  function bindPointer() {
    const c = $('eye'); let active = null;
    const at = e => { const b = c.getBoundingClientRect(), k = view.VIEW * 2 / b.width; return limit([(e.clientX - b.left - b.width / 2) * k, (e.clientY - b.top - b.height / 2) * k]); };
    c.addEventListener('pointerdown', e => {
      if (active !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (hold || puncture) release();
      active = e.pointerId; try { c.setPointerCapture(e.pointerId); } catch { /* el puntero ya se soltó */ }
      offset = [0, 0]; pointer = at(e); press(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    });
    c.addEventListener('pointermove', e => { if (active === null ? e.pointerType === 'mouse' && !hold && !puncture : active === e.pointerId) pointer = at(e); });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { if (active === e.pointerId) { active = null; release(); } });
    const move = (x, y) => () => { pointer = limit([pointer[0] + x, pointer[1] + y]); };
    const keys = { ArrowUp: move(0, -0.1), ArrowDown: move(0, 0.1), ArrowLeft: move(-0.1, 0), ArrowRight: move(0.1, 0), v: inject, t: dye };
    c.addEventListener('keydown', e => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.ctrlKey || e.metaKey || e.altKey || (key !== ' ' && !keys[key])) return;
      e.preventDefault(); if (key !== ' ') keys[key](); else if (!e.repeat) { if (hold || puncture) release(); else press('mouse'); }
    });
  }
  function boot(saved) {
    $('cases').innerHTML = CASES.map(() => '<button></button>').join('');
    [...$('cases').children].forEach((b, i) => b.addEventListener('click', () => start(i)));
    $('fill').addEventListener('click', inject); $('dye').addEventListener('click', dye);
    $('restart').addEventListener('click', () => start(current)); $('again').addEventListener('click', () => { start(current); $('eye').focus(); });
    $('next').addEventListener('click', () => { start((current + 1) % CASES.length); $('eye').focus(); });
    $('finish').addEventListener('click', () => {
      if (phase === 'done') { report(); return; }
      if (!rexis) { say('Todavía no has abierto la cápsula.'); return; }
      end('open', 'Caso terminado sin cerrar el círculo.'); report();
    });
    $('look').addEventListener('click', () => { showReport(false); say('Caso terminado. Pulsa Reiniciar para repetirlo.'); $('restart').focus(); });
    addEventListener('keydown', e => {
      if ($('report').hidden) return;
      if (e.key === 'Escape') { $('look').click(); return; }
      if (e.key !== 'Tab') return;
      const b = [...$('report').querySelectorAll('button')], i = b.indexOf(document.activeElement);
      e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    });
    bindPointer();
    if (saved && saved.aids) for (const k of ['guide', 'arrow', 'clock']) $(k).checked = saved.aids[k];
    const ok = saved && CASES[saved.current] && saved.phase; start(ok ? saved.current : 0, ok ? saved : null);
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ current, phase, rexis, ovd, stained, counts, outcome, shownReport, aids: { guide: $('guide').checked, arrow: $('arrow').checked, clock: $('clock').checked } }));
  if (hot && hot.ready) hot.ready(d => boot(d)); else boot(hot && hot.data);
})();
