// Rutina en casa generada desde la rutina de cada asesorado.
import assert from 'node:assert/strict';
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = String(v); }, removeItem(k) { delete this._[k]; } };
const { CASA, diaCasa, programaCasa, gruposDelDia } = await import('../src/data/casa.js');
const { GRUPOS } = await import('../src/data/constants.js');
const { crearStoreLocal } = await import('../src/data/store.js');
const { hoy, nuevoPrograma, clonarDias, quitarSugeridos } = await import('../src/lib/util.js');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('ok -', n); };
const ej = (ejercicio, grupo) => ({ id: ejercicio, ejercicio, grupo });

await t('cada grupo muscular de la app tiene su ejercicio casero', async () => { GRUPOS.forEach((g) => assert.ok(CASA[g], g)); });
await t('día de pierna → estímulo para cada grupo de ese día, sin repetir y corto', async () => {
  const d = { id: 'd1', nombre: 'Pierna', ejercicios: [ej('Sentadilla', 'Cuádriceps'), ej('Prensa', 'Cuádriceps'), ej('Extensión', 'Cuádriceps'), ej('Curl femoral', 'Isquiotibiales'), ej('Hip thrust', 'Glúteo'), ej('Gemelos', 'Gemelos')] };
  const c = diaCasa(d);
  assert.deepEqual(c.grupos, ['Cuádriceps', 'Isquiotibiales', 'Glúteo', 'Gemelos']);
  assert.equal(c.ejercicios.length, 4); assert.equal(c.ejercicios[0].ejercicio, 'Sentadilla búlgara con el pie en el sofá');
  assert.ok(c.minutos >= 10 && c.minutos <= 30, `${c.minutos} min`); assert.ok(c.ejercicios.every((e) => e.pesoSugerido && e.nota));
  assert.equal(new Set(c.ejercicios.map((e) => e.ejercicio)).size, c.ejercicios.length);
});
await t('día con muchos grupos se queda en máximo 6 ejercicios; día con pocos suma core', async () => {
  const todos = { id: 'x', nombre: 'Full', ejercicios: GRUPOS.map((g) => ej(g, g)) }; assert.equal(diaCasa(todos).ejercicios.length, 6);
  const brazos = diaCasa({ id: 'b', nombre: 'Brazos', ejercicios: [ej('Curl', 'Bíceps'), ej('Press francés', 'Tríceps')] });
  assert.deepEqual(brazos.grupos, ['Bíceps', 'Tríceps', 'Core']);
});
await t('con la rutina bloqueada usa los grupos que manda el servidor; sin nada, el nombre del día', async () => {
  assert.deepEqual(gruposDelDia({ nombre: 'Día 1', grupos: ['Pecho', 'Tríceps', 'Pecho'] }), ['Pecho', 'Tríceps']);
  assert.ok(gruposDelDia({ nombre: 'Torso A', grupos: [] }).includes('Espalda alta'));
  assert.ok(gruposDelDia({ nombre: 'Día X' }).includes('Glúteo'));
  const p = programaCasa({ id: 'p', nombre: 'Plan 3 días', dias: [{ id: 'a', nombre: 'Pierna' }, { id: 'b', nombre: 'Empuje' }, { id: 'c', nombre: 'Tracción' }] });
  assert.equal(p.dias.length, 3); assert.equal(p.dias[1].ejercicios[0].ejercicio, 'Flexiones de pecho'); assert.equal(p.dias[2].nombre, 'Tracción en casa');
});
await t('el entreno en casa se guarda sin código y no bloquea la rutina', async () => {
  const st = crearStoreLocal(); const a = await st.guardarAsesorado({ id: 'a1', nombre: 'Eva Casa', token: 'e'.repeat(32), datos: {} });
  const pr = nuevoPrograma(a.id, 2); pr.dias[0].ejercicios = [{ id: 'e1', ejercicio: 'Sentadilla', grupo: 'Cuádriceps' }]; await st.guardarPrograma(pr);
  const d = await st.atletaCargar(a.token); assert.equal(d.acceso.abierto, false); assert.deepEqual(d.programas[0].dias[0].grupos, ['Cuádriceps']);
  const c = diaCasa(d.programas[0].dias[0]);
  await st.atletaGuardarCasa(a.token, { id: crypto.randomUUID(), fecha: hoy(), dia: c.nombre, programaNombre: 'En casa', series: [{ ejercicio: c.ejercicios[0].ejercicio, serie: 1, peso: 0, reps: 12 }] });
  const all = await st.cargarTodo(); assert.equal(all.sesiones[0].origen, 'casa');
});
await t('la rutina en casa que arma el coach reemplaza a la automática y se copia con el programa', async () => {
  const d = { id: 'd9', nombre: 'Pierna', ejercicios: [ej('Sentadilla', 'Cuádriceps')], casa: [{ id: 'x1', ejercicio: 'Zancadas con mochila', grupo: 'Cuádriceps', series: 4, repMin: 12, repMax: 15, descanso: 45 }, { id: 'x2', ejercicio: 'Puente de glúteo', grupo: 'Glúteo', series: 3, repMin: 15, repMax: 20 }] };
  const c = diaCasa(d); assert.equal(c.personalizada, true); assert.deepEqual(c.ejercicios.map((e) => e.ejercicio), ['Zancadas con mochila', 'Puente de glúteo']);
  assert.equal(c.ejercicios[0].series, 4); assert.ok(c.minutos > 0); assert.equal(new Set(c.ejercicios.map((e) => e.id)).size, 2);
  assert.ok(!diaCasa({ ...d, casa: [] }).personalizada, 'vacía → vuelve la automática');
  const [k] = clonarDias([d]); assert.equal(k.casa.length, 2); assert.notEqual(k.casa[0].id, 'x1'); assert.equal(k.casa[0].ejercicio, 'Zancadas con mochila');
  assert.equal(clonarDias([{ ...d, casa: undefined }])[0].casa, undefined);
});
await t('la rutina en casa del coach le llega al asesorado aunque su rutina esté bloqueada', async () => {
  const st = crearStoreLocal(); const a = await st.guardarAsesorado({ id: 'a2', nombre: 'Ana Casa', token: 'f'.repeat(32), datos: {} });
  const pr = nuevoPrograma(a.id, 1); pr.dias[0].ejercicios = [{ id: 'e1', ejercicio: 'Press banca', grupo: 'Pecho' }]; pr.dias[0].casa = [{ id: 'c1', ejercicio: 'Flexiones con mochila', grupo: 'Pecho', series: 4, repMin: 8, repMax: 12 }];
  await st.guardarPrograma(pr); const d = await st.atletaCargar(a.token); assert.equal(d.acceso.abierto, false);
  assert.ok(!d.programas[0].dias[0].ejercicios?.length, 'la rutina del gym sigue bloqueada');
  assert.equal(diaCasa(d.programas[0].dias[0]).ejercicios[0].ejercicio, 'Flexiones con mochila');
});
await t('al enviar la sesión se quitan el peso y las reps sugeridos de lo que hizo (local)', async () => {
  const st = crearStoreLocal(); const a = await st.guardarAsesorado({ id: 'a9', nombre: 'Gabo', token: 'g'.repeat(32), datos: {}, sinCodigo: true });
  const pr = nuevoPrograma(a.id, 1); pr.dias[0].nombre = 'Pierna'; pr.dias[0].ejercicios = [{ id: 'x', ejercicio: 'Sentadilla', pesoSugerido: '85 kg', repsSugeridas: '6' }, { id: 'y', ejercicio: 'Prensa', pesoSugerido: '200 kg' }];
  await st.guardarPrograma(pr);
  await st.atletaGuardarSesion(a.token, { id: 's1', programaId: pr.id, dia: 'Pierna', fecha: hoy(), series: [{ ejercicio: 'Sentadilla', serie: 1, peso: 85, reps: 6 }] });
  const d = await st.atletaCargar(a.token); const ej = d.programas[0].dias[0].ejercicios;
  assert.ok(!ej[0].pesoSugerido && !ej[0].repsSugeridas); assert.equal(ej[1].pesoSugerido, '200 kg');
  assert.equal(quitarSugeridos(null, {}), null); assert.deepEqual(quitarSugeridos([pr], { programaId: pr.id, dia: 'Pierna', fecha: '2020-01-01', series: [{ ejercicio: 'Prensa' }] }), [pr], 'sesión vieja no toca');
});
console.log(`\n${ok} pruebas OK`);
