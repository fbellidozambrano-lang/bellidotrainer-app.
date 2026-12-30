// "Tu año": cálculo del resumen anual con datos sintéticos
import assert from 'node:assert/strict';
import { calcularWrapped, anioWrapped, MINIMO_ENTRENOS } from '../src/lib/wrapped.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok -', n); };

const S = (ejercicio, grupo, peso, reps) => ({ ejercicio, grupo, peso, reps, serie: 1 });
const ses = (fecha, series, minutos = 60) => ({ id: fecha + series.length, fecha, dia: 'Día', minutos, series });
// 2025: una sentadilla de 100 × 5 (base para récords)
const base = [ses('2025-12-15', [S('Sentadilla', 'Cuádriceps', 100, 5)])];
// 2026: lunes por medio de enero a marzo con sentadilla que sube y press banca
const a2026 = [];
['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02', '2026-03-02', '2026-03-09', '2026-03-10'].forEach((f, i) => {
  a2026.push(ses(f, [S('Sentadilla', 'Cuádriceps', 90 + i * 5, 5), S('Sentadilla', 'Cuádriceps', 90 + i * 5, 5), S('Press banca', 'Pecho', 60, 8)], i === 7 ? 600 : 60));
});

t('el año que se celebra: en enero y febrero, el anterior', () => {
  assert.equal(anioWrapped('2026-12-29'), 2026); assert.equal(anioWrapped('2027-01-15'), 2026); assert.equal(anioWrapped('2027-03-01'), 2027);
});
t(`con menos de ${MINIMO_ENTRENOS} entrenos en el año no hay resumen`, () => {
  assert.equal(calcularWrapped([...base, ...a2026.slice(0, 3)], 2026, '2026-12-29'), null);
});
const w = calcularWrapped([...base, ...a2026], 2026, '2026-12-29');
t('totales del año (sin contar 2025)', () => {
  assert.equal(w.entrenos, 8); assert.equal(w.series, 24);
  assert.equal(w.kg, a2026.reduce((t, s) => t + s.series.reduce((u, x) => u + x.peso * x.reps, 0), 0));
  assert.equal(w.horas, 7, 'la sesión con 600 minutos (tope) no se cuenta');
  assert.equal(w.primero, '2026-01-05');
});
t('mes, día y racha', () => {
  assert.equal(w.mes.nombre, 'enero'); assert.equal(w.mes.n, 4);
  assert.equal(w.dia.nombre, 'lunes');
  assert.equal(w.rachaMax, 5, '5 lunes seguidos de enero a febrero');
  assert.equal(w.semanasActivas, 7);
});
t('ejercicio del año y grupos', () => {
  assert.equal(w.ejercicioTop.nombre, 'Sentadilla'); assert.equal(w.ejercicioTop.series, 16);
  assert.equal(w.gruposTop[0].nombre, 'Cuádriceps'); assert.equal(w.gruposTop[0].pct, 67);
});
t('progreso y récords contra lo de antes', () => {
  assert.equal(w.progreso[0].nombre, 'Sentadilla'); assert.equal(w.progreso[0].desde.peso, 90); assert.equal(w.progreso[0].hasta.peso, 125);
  assert.equal(w.progreso[0].pct, 39);
  // 100 kg en 2025; récords en 2026 desde 105 kg en adelante: 105, 110, 115, 120, 125 → 5
  assert.equal(w.records, 5);
  assert.equal(w.pesada.peso, 125); assert.equal(w.pesada.nombre, 'Sentadilla');
  assert.ok(!w.progreso.some((p) => p.nombre === 'Press banca'), 'sin subida no aparece');
});
t('perfil con motivo', () => { assert.ok(w.perfil.titulo && w.perfil.motivo); });
t('sin minutos registrados no inventa horas', () => {
  const x = calcularWrapped(a2026.map((s) => ({ ...s, minutos: null })), 2026, '2026-12-29');
  assert.equal(x.horas, null);
});
console.log(`\n${ok} pruebas OK`);
