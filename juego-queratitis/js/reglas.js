// Reglas puras del juego: tiempo y puntuación. Sin DOM.
{
const D = globalThis.Casos || require('./casos.js');
const PESO = { dx: 40, tx: 20, prob: 20, pistas: 20 };
const CASTIGO_CORTICOIDE = 20;

const esHongo = dx => dx === 'fil' || dx === 'lev';

const costo = id => (id in D.PREGUNTAS ? D.MIN_PREGUNTA : D.PRUEBAS[id].min);
const gastado = hechas => hechas.reduce((s, id) => s + costo(id), 0);
const restante = hechas => D.MIN_TOTAL - gastado(hechas);
const puede = (hechas, id) => !hechas.includes(id) && costo(id) <= restante(hechas);

// Una clave 'a|b' se cumple con cualquiera de las dos.
const cumplida = (clave, vistos) => clave.split('|').some(k => vistos.includes(k));

function puntuar(caso, r) {
  const vistos = [...r.hechas, ...r.hallados];
  const y = esHongo(caso.dx) ? 1 : 0;
  const mismoGrupo = esHongo(caso.dx) && esHongo(r.dx);
  const partes = {
    dx: r.dx === caso.dx ? PESO.dx : mismoGrupo ? PESO.dx / 2 : 0,
    tx: caso.tx.includes(r.tx) ? PESO.tx : caso.medio.includes(r.tx) ? PESO.tx / 2 : 0,
    prob: Math.round(PESO.prob * (1 - (r.p / 100 - y) ** 2)),
    pistas: Math.round(PESO.pistas * caso.clave.filter(k => cumplida(k, vistos)).length / caso.clave.length),
  };
  const castigo = r.tx === 'cort' ? CASTIGO_CORTICOIDE : 0;
  const suma = Object.values(partes).reduce((a, b) => a + b, 0);
  return { partes, castigo, total: Math.max(0, suma - castigo) };
}

const media = xs => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

const api = { PESO, esHongo, costo, restante, puede, cumplida, puntuar, media };
globalThis.Reglas = api;
if (typeof module !== 'undefined') module.exports = api;
}
