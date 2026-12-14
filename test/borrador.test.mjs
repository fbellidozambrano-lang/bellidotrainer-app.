// Entreno que quedó abierto en el teléfono: cuándo se retoma, cuándo se descarta y cuándo se pregunta
import assert from 'node:assert/strict';
import { estadoBorrador, seriesBorrador } from '../src/lib/borrador.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok -', n); };
const H = 3600e3; const ahora = Date.parse('2026-12-11T13:00:00Z');
const vacio = { reg: { a: [{ peso: 60, reps: 8 }, { peso: 60, reps: 8 }] } };
const conSeries = { reg: { a: [{ peso: 60, reps: 8, hecha: true }, { peso: 60, reps: 8 }], b: [{ peso: 20, reps: 12, tocada: true }] } };

t('sin borrador no hay nada que hacer', () => assert.equal(estadoBorrador(null, ahora, '2026-12-11'), 'nada'));
t('abierto hoy hace un rato, sin series: se retoma', () => assert.equal(estadoBorrador({ ...vacio, fecha: '2026-12-11', inicio: ahora - H, t: ahora - H }, ahora, '2026-12-11'), 'seguir'));
t('abierto otro día sin series (caso Gabriel): se descarta y empieza de cero', () => {
  assert.equal(estadoBorrador({ ...vacio, fecha: '2026-12-08', inicio: ahora - 3 * 24 * H, t: ahora - 3 * 24 * H }, ahora, '2026-12-11'), 'descartar');
  assert.equal(estadoBorrador({ ...vacio, fecha: '2026-12-10', inicio: ahora - 2 * H, t: ahora - 2 * H }, ahora, '2026-12-11'), 'descartar', 'aunque sea de anoche');
});
t('a medias y hace más de 6 horas: se pregunta', () => assert.equal(estadoBorrador({ ...conSeries, fecha: '2026-12-08', inicio: ahora - 72 * H, t: ahora - 71 * H }, ahora, '2026-12-11'), 'preguntar'));
t('a medias y reciente (aunque cruce la medianoche): se retoma', () => assert.equal(estadoBorrador({ ...conSeries, fecha: '2026-12-10', inicio: ahora - 2 * H, t: ahora - 1 * H }, ahora, '2026-12-11'), 'seguir'));
t('cuenta las series anotadas', () => assert.equal(seriesBorrador(conSeries), 2));
console.log(`\n${ok} pruebas OK`);
