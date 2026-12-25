// Interfaz y estado. El estado es un objeto plano que se reemplaza, nunca se modifica.
{
const { DX, TX, PREGUNTAS, PRUEBAS, MIN_PREGUNTA, MIN_TOTAL, CASOS } = globalThis.Casos;
const R = globalThis.Reglas, Dib = globalThis.Dibujo;
const $ = id => document.getElementById(id);
const CLAVE_MEJOR = 'queratitis-mejor', RADIO_HAZ = 13, HAZ_INICIO = 190;
const NOMBRE_PARTE = { dx: 'Diagnóstico', tx: 'Tratamiento', prob: 'Probabilidad', pistas: 'Pistas clave' };
const CHULETA = [
  ['Hongo filamentoso', 'Traumatismo vegetal, corticoide previo', 'Borde plumoso, superficie seca, satélites', 'KOH; confocal si es profundo'],
  ['Levadura', 'Superficie enferma, injerto, corticoide crónico', 'Foco pequeño y bien delimitado', 'Gram o KOH'],
  ['Bacteria', 'Lentes de contacto, evolución en horas', 'Supuración y necrosis rápida', 'Gram y cultivo'],
  ['Nocardia', 'Tierra, evolución lenta', 'Puntos en corona', 'Gram y ácido-alcohol resistencia'],
  ['Acanthamoeba', 'Lentes de contacto y agua', 'Dolor desproporcionado, perineuritis, anillo', 'Confocal, PCR'],
  ['Herpes simple', 'Recurrencias en el mismo ojo', 'Dendrita con bulbos, sensibilidad baja', 'Clínica; PCR si hay duda'],
];

const vacio = { hechas: [], hallados: [], luz: 'd', haz: HAZ_INICIO, vista: 'ojo', p: 50, dx: null, tx: null, fase: 'juego', ultimo: null };
// El primer caso es siempre el clásico; el resto se baraja.
const barajar = xs => xs.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
const nueva = (ids = ['fusarium', ...barajar(CASOS.slice(1).map(c => c.id))]) => ({ ...vacio, orden: ids, i: 0, notas: [] });
let e = nueva();
const caso = () => CASOS.find(c => c.id === e.orden[e.i]);

function cambiar(d) { e = { ...e, ...d }; pintar(); }

function leerMejor() { try { return Number(localStorage.getItem(CLAVE_MEJOR)) || 0; } catch { return 0; } }
function guardarMejor(n) { try { localStorage.setItem(CLAVE_MEJOR, String(n)); } catch { /* sin almacenamiento: el récord solo dura esta partida */ } }

// ---- Escenario ----
let dibujado = '';
function pintarVista() {
  const c = caso(), lamina = e.vista !== 'ojo';
  const sello = [c.id, e.vista, e.luz].join();
  if (sello !== dibujado) {
    $('vista').innerHTML = lamina
      ? `<svg viewBox="-100 0 640 440" role="img" aria-label="${PRUEBAS[e.vista].nombre}: ${c.p[e.vista].t}">${Dib.micro(c.p[e.vista].m, e.vista)}</svg>`
      : `<svg id="haz" viewBox="0 0 640 420" role="img" aria-label="Ojo del paciente con la lámpara de hendidura">${Dib.ojo(c, e.luz)}<path id="sombra" fill-rule="evenodd" fill="#04061a" opacity=".5"/><path id="luz" fill="${e.luz === 'c' ? '#7f9bff' : '#fff'}" opacity=".2"/><g id="marcas"></g></svg>`;
    dibujado = sello;
  }
  $('mandos').hidden = lamina;
  if (!lamina) pintarHaz();
  document.querySelectorAll('[data-luz]').forEach(b => b.setAttribute('aria-pressed', b.dataset.luz === e.luz));
  $('haz-x').disabled = e.luz === 'd'; $('haz-x').value = e.haz;
  $('haz-l').textContent = e.luz === 'd' ? 'Elige hendidura o azul cobalto para explorar' : 'Mueve el haz por la córnea';
}
function pintarHaz() {
  const x = e.haz, w = RADIO_HAZ, k = (x - 320) * .16;
  const haz = `M${x - w} 60Q${x - w + k} 210 ${x - w} 365H${x + w}Q${x + w + k} 210 ${x + w} 60Z`;
  $('sombra').setAttribute('d', e.luz === 'd' ? '' : `M0 0H640V420H0Z${haz}`);
  $('luz').setAttribute('d', e.luz === 'd' ? '' : haz);
  const c = caso();
  $('marcas').innerHTML = c.h.map((h, n) => (e.hallados.includes(h.id) && (e.luz === 'd' || h.luz === e.luz)
    ? `<circle cx="${h.x}" cy="${h.y}" r="15" fill="#d3f34b" stroke="#10132a" stroke-width="2.5"/><text x="${h.x}" y="${h.y + 6.5}" text-anchor="middle" font-size="19" font-weight="800" fill="#10132a">${n + 1}</text>` : '')).join('');
}
function mover(x, salto = false) {
  if (e.luz === 'd') return;
  const haz = Math.max(190, Math.min(450, Math.round(x)));
  // Al arrastrar se registra todo lo que el haz cruzó; al tocar, solo lo que ilumina.
  const desde = salto ? haz : e.haz;
  const a = Math.min(desde, haz) - RADIO_HAZ, b = Math.max(desde, haz) + RADIO_HAZ;
  const nuevos = caso().h.filter(h => h.luz === e.luz && !e.hallados.includes(h.id) && h.x >= a && h.x <= b).map(h => h.id);
  if (nuevos.length && e.fase === 'juego') return cambiar({ haz, hallados: [...e.hallados, ...nuevos], ultimo: nuevos.at(-1) });
  e = { ...e, haz }; pintarHaz(); $('haz-x').value = haz;
}
function pintarAviso() {
  const c = caso();
  if (e.vista !== 'ojo') { $('aviso').innerHTML = `<b>${PRUEBAS[e.vista].nombre}</b>${c.p[e.vista].t}`; return; }
  const h = c.h.find(x => x.id === e.ultimo);
  $('aviso').innerHTML = h
    ? `<b>${c.h.indexOf(h) + 1}. ${h.n}</b>${h.t}`
    : `<b>Explora el ojo</b>Hay ${c.h.length} signos por descubrir. Alguno solo se ve con azul cobalto.`;
}
function pintarLaminas() {
  const c = caso(), con = e.hechas.filter(k => c.p[k]?.m);
  const boton = (v, t, on) => `<button id="v-${v}" data-vista="${v}" aria-pressed="${on}">${t}</button>`;
  $('laminas').innerHTML = (con.length ? boton('ojo', 'Ojo', e.vista === 'ojo') + con.map(k => boton(k, PRUEBAS[k].nombre, e.vista === k)).join('') : '')
    + (e.vista === 'ojo' ? c.h.map((h, n) => (e.hallados.includes(h.id) ? `<button id="s-${h.id}" data-signo="${h.id}" aria-pressed="${h.id === e.ultimo}">${n + 1}. ${h.n}</button>` : '')).join('') : '');
}

// ---- Ficha ----
const boton = (id, t, min) => {
  const hecho = e.hechas.includes(id);
  return `<button id="a-${id}" data-accion="${id}" ${R.puede(e.hechas, id) && e.fase === 'juego' ? '' : 'disabled'}>${t}<small>${hecho ? 'Hecho' : min + ' min'}</small></button>`;
};
function resultado(k) {
  const c = caso();
  if (k in PREGUNTAS) return [PREGUNTAS[k], c.r[k]];
  if (k === 'cultivo' && e.fase === 'juego') return [PRUEBAS[k].nombre, 'Muestra enviada. Tardará días: hay que decidir antes. Verás el resultado al cerrar el caso.'];
  return [PRUEBAS[k].nombre, c.p[k].t];
}
function lista(ks) {
  return ks.map(k => { const [t, d] = resultado(k); return `<div class="${k === e.hechas.at(-1) ? 'nuevo' : ''}"><dt>${t}</dt><dd>${d}</dd></div>`; }).reverse().join('');
}
function pintarFicha() {
  const c = caso(), queda = R.restante(e.hechas);
  $('paciente').innerHTML = `<h2>${c.quien}</h2><p class="queja">${c.queja}</p><p class="datos"><span>Agudeza visual <b>${c.av}</b></span><span>Evolución <b>${c.dias}</b></span></p>`;
  $('reloj').innerHTML = `<div><i style="width:${queda / MIN_TOTAL * 100}%"></i></div><span>Quedan ${queda} min</span>`;
  $('preguntas').innerHTML = Object.entries(PREGUNTAS).map(([k, t]) => boton(k, t, MIN_PREGUNTA)).join('');
  $('pruebas').innerHTML = Object.entries(PRUEBAS).map(([k, t]) => boton(k, t.nombre, t.min)).join('');
  $('r-preg').innerHTML = lista(e.hechas.filter(k => k in PREGUNTAS));
  $('r-prue').innerHTML = lista(e.hechas.filter(k => k in PRUEBAS));
}
function pintarDecision() {
  $('decide').hidden = e.fase !== 'juego';
  $('prob').value = e.p; $('prob-o').textContent = e.p + ' %';
  document.querySelectorAll('[name=dx],[name=tx]').forEach(i => { i.checked = e[i.name] === i.value; });
  const faltan = [!e.dx && 'un diagnóstico', !e.tx && 'un tratamiento'].filter(Boolean);
  $('confirmar').disabled = faltan.length > 0;
  $('falta').textContent = faltan.length ? `Falta elegir ${faltan.join(' y ')}.` : '';
}

// ---- Cierre del caso ----
const barra = (t, v, max, txt) => `<div class="bar"><span>${t}</span><div><i style="width:${v / max * 100}%"></i></div><b>${txt}</b></div>`;
function nombrePista(c, k) {
  return k.split('|').map(x => c.h.find(h => h.id === x)?.n || PREGUNTAS[x] || PRUEBAS[x].nombre).join(' o ');
}
function detallePista(c, k) {
  const [x] = k.split('|');
  return c.h.find(h => h.id === x)?.t || c.r[x] || c.p[x].t;
}
function pintarCierre() {
  $('cierre').hidden = e.fase !== 'cierre';
  if (e.fase !== 'cierre') return;
  const c = caso(), n = e.notas.at(-1), vistos = [...e.hechas, ...e.hallados], bien = e.dx === c.dx;
  const veredicto = bien ? `Correcto: ${DX[c.dx].toLowerCase()}` : `Era ${DX[c.dx].toLowerCase()}`;
  $('cierre').innerHTML = `<div class="cab"><div class="nota">${n.total}</div><div><h2>${veredicto.replace(/nocardia|acanthamoeba|\(candida/g, m => m.replace(/[a-z]/, l => l.toUpperCase()))}</h2><p>${bien ? '' : `Elegiste ${DX[e.dx]}. `}Cultivo: ${c.p.cultivo.t}</p></div></div>
  ${n.castigo ? '<p class="dano">El corticoide restó 20 puntos: sin tratar la causa, acelera el daño corneal.</p>' : ''}
  <div class="dos"><div><h3>Tu puntuación</h3>${Object.entries(n.partes).map(([k, v]) => barra(NOMBRE_PARTE[k], v, R.PESO[k], `${v}/${R.PESO[k]}`)).join('')}</div>
  <div><h3>Qué lo distingue</h3><p>${c.leccion}</p></div>
  <div><h3>Pistas clave</h3><ul class="pistas">${c.clave.map(k => { const si = R.cumplida(k, vistos); return `<li class="${si ? 'si' : ''}">${nombrePista(c, k)}${si ? '' : `<br><small>No la buscaste. ${detallePista(c, k)}</small>`}</li>`; }).join('')}</ul></div>
  <div><h3>Primer tratamiento</h3><p>${c.manejo}</p><h3 style="margin-top:18px">Cuidado con</h3><p>${c.trampa}</p></div></div>
  <button class="ir" id="siguiente">${e.i + 1 < e.orden.length ? 'Siguiente paciente' : 'Ver mi resultado'}</button>`;
}
function pintarFin() {
  const fin = e.fase === 'fin';
  $('fin').hidden = !fin; $('mesa').hidden = fin;
  if (!fin) return;
  const total = R.media(e.notas.map(n => n.total)), aciertos = e.notas.filter(n => n.dx === n.real).length;
  const si = R.media(e.notas.filter(n => R.esHongo(n.real)).map(n => n.p)), no = R.media(e.notas.filter(n => !R.esHongo(n.real)).map(n => n.p));
  const fallos = e.notas.filter(n => n.dx !== n.real).map(n => n.id);
  const perdidos = e.notas.filter(n => R.esHongo(n.real) && !R.esHongo(n.dx)).length, falsos = e.notas.filter(n => !R.esHongo(n.real) && R.esHongo(n.dx)).length;
  const consejo = perdidos && falsos ? `Dejaste escapar ${perdidos} y sobrediagnosticaste ${falsos}. Repasa la tabla de signos.`
    : perdidos ? `Se te ${perdidos > 1 ? 'escaparon' : 'escapó'} ${perdidos} hongo${perdidos > 1 ? 's' : ''}. Un raspado negativo o un aspecto bacteriano no lo descarta.`
    : falsos ? `Llamaste hongo a ${falsos} imitador${falsos > 1 ? 'es' : ''}. Fíjate en el grosor del filamento y en el contexto.`
    : 'Separaste bien los hongos de sus imitadores.';
  $('fin').innerHTML = `<div class="cab"><div class="nota">${total}</div><div><h2>${aciertos} de ${e.notas.length} diagnósticos correctos</h2><p>${consejo}</p>${e.orden.length === CASOS.length ? `<p>Tu mejor partida en este navegador: ${Math.max(leerMejor(), total)}</p>` : ''}</div></div>
  <div style="margin-top:26px"><h3>Probabilidad media de hongo que diste</h3>${si === null ? '' : barra('Cuando lo era', si, 100, si + ' %')}${no === null ? '' : barra('Cuando no lo era', no, 100, no + ' %')}</div>
  <div class="tabla"><table class="stack"><thead><tr><th>Paciente</th><th>Era</th><th>Elegiste</th><th class="n">Puntos</th></tr></thead><tbody>${e.notas.map(n => `<tr><td data-l="Paciente">${CASOS.find(c => c.id === n.id).quien}</td><td data-l="Era">${DX[n.real]}</td><td data-l="Elegiste" class="${n.dx === n.real ? '' : 'err'}">${DX[n.dx]}</td><td data-l="Puntos" class="n">${n.total}</td></tr>`).join('')}</tbody></table></div>
  <div class="bot"><button class="ir" data-jugar="todos">Jugar otra vez</button>${fallos.length ? `<button data-jugar="${fallos.join()}">Repetir los fallados (${fallos.length})</button>` : ''}</div>`;
}
function pintarPasos() {
  $('pasos').innerHTML = e.orden.map((_, n) => `<li class="${n < e.notas.length ? (e.notas[n].dx === e.notas[n].real ? 'ok' : '') : n === e.i ? 'hoy' : ''}" aria-label="Caso ${n + 1}${n < e.notas.length ? (e.notas[n].dx === e.notas[n].real ? ', acertado' : ', fallado') : n === e.i ? ', actual' : ''}">${n < e.notas.length && e.notas[n].dx !== e.notas[n].real ? '×' : n + 1}</li>`).join('');
}
function pintar() {
  const foco = document.activeElement?.id;
  pintarPasos(); pintarVista(); pintarAviso(); pintarLaminas(); pintarFicha(); pintarDecision(); pintarCierre(); pintarFin();
  // Los botones se vuelven a crear: se devuelve el foco del teclado al mismo o al siguiente disponible.
  if (/^[vs]-/.test(foco)) $(foco)?.focus({ preventScroll: true });
  if (foco?.startsWith('a-')) { const b = $(foco); (b.disabled ? b.parentElement.querySelector('button:not(:disabled)') : b)?.focus({ preventScroll: true }); }
}

// ---- Acciones ----
function irA(id) {
  $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  if ($(id).tabIndex === -1) $(id).focus({ preventScroll: true });
}
function hacer(id) {
  if (e.fase !== 'juego' || !R.puede(e.hechas, id)) return;
  cambiar({ hechas: [...e.hechas, id], ...(caso().p[id]?.m ? { vista: id } : {}) });
}
function confirmar() {
  if (e.fase !== 'juego' || !e.dx || !e.tx) return;
  const c = caso(), nota = { id: c.id, real: c.dx, dx: e.dx, p: e.p, ...R.puntuar(c, e) };
  cambiar({ fase: 'cierre', notas: [...e.notas, nota] });
  irA('cierre');
}
function siguiente() {
  if (e.i + 1 < e.orden.length) { cambiar({ ...vacio, i: e.i + 1 }); irA('mesa'); return; }
  cambiar({ fase: 'fin' });
  if (e.orden.length === CASOS.length) guardarMejor(Math.max(leerMejor(), R.media(e.notas.map(n => n.total))));
  irA('fin');
}
function empezar(ids) { e = nueva(ids); pintar(); scrollTo(0, 0); }

document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.luz) cambiar({ luz: d.luz, haz: HAZ_INICIO });
  else if (d.accion) hacer(d.accion);
  else if (d.vista) cambiar({ vista: d.vista });
  else if (d.signo) { const h = caso().h.find(x => x.id === d.signo); cambiar({ ultimo: h.id, luz: h.luz, haz: h.x }); }
  else if (d.jugar) empezar(d.jugar === 'todos' ? undefined : d.jugar.split(','));
  else if (b.id === 'siguiente') siguiente();
  else if (b.id === 'reiniciar') empezar();
});
$('decide').addEventListener('submit', ev => { ev.preventDefault(); confirmar(); });
$('decide').addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'prob') e = { ...e, p: Number(t.value) }; else e = { ...e, [t.name]: t.value };
  pintarDecision();
});
$('haz-x').addEventListener('input', ev => mover(Number(ev.target.value)));
let arrastra = false;
const desdePuntero = (ev, salto) => { const r = $('vista').getBoundingClientRect(); mover((ev.clientX - r.left) / r.width * 640, salto); };
$('vista').addEventListener('pointerdown', ev => { if (e.vista === 'ojo') { arrastra = true; desdePuntero(ev, true); } });
addEventListener('pointermove', ev => { if (arrastra) desdePuntero(ev); });
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { arrastra = false; }));

const opciones = (nombre, o) => Object.entries(o).map(([k, t]) => `<label><input type="radio" name="${nombre}" id="${nombre}-${k}" value="${k}">${t}</label>`).join('');
$('o-dx').innerHTML = opciones('dx', DX); $('o-tx').innerHTML = opciones('tx', TX);
$('chuleta').innerHTML = CHULETA.map(f => `<tr>${f.map((t, i) => `<td data-l="${['Causa', 'Terreno', 'Signo', 'Prueba'][i]}">${t}</td>`).join('')}</tr>`).join('');

// Conserva la partida si la página se actualiza mientras alguien juega.
const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => e);
function arrancar(d) {
  const valido = Array.isArray(d?.orden) && d.orden.length && d.orden.every(id => CASOS.some(c => c.id === id)) && d.orden[d.i];
  if (valido) e = { ...nueva(), ...d };
  pintar();
}
if (hot?.ready) hot.ready(arrancar); else arrancar(hot?.data);
}
