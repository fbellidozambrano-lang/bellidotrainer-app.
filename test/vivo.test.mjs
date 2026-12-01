// En vivo, avisos de valores raros y mensajes de mérito.
import assert from 'node:assert/strict';
import { crearDB } from './pg.mjs';
import { fakeSupabase } from './fakeSupabase.mjs';
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = String(v); }, removeItem(k) { delete this._[k]; } };
const { crearStoreNube, crearStoreLocal } = await import('../src/data/store.js');
const { revisarSerie } = await import('../src/lib/validar.js');
const { merito } = await import('../src/lib/merito.js');
const { hoy } = await import('../src/lib/util.js');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('ok -', n); };

await t('avisa valores incongruentes y deja pasar los normales', async () => {
  const ej = { repMin: 8, repMax: 12 }; const h = { maxPeso: 60, maxE1: 76 };
  assert.equal(revisarSerie({ peso: '60', reps: '10', rpe: '8' }, ej, h), null);
  assert.equal(revisarSerie({ peso: '62,5', reps: '8', rpe: '' }, ej, h), null);
  assert.match(revisarSerie({ peso: '600', reps: '10' }, ej, h).texto, /no es realista/);
  assert.match(revisarSerie({ peso: '95', reps: '8' }, ej, h).texto, /máximo aquí es 60/);
  assert.match(revisarSerie({ peso: '6', reps: '10' }, ej, h).texto, /muy poco/);
  assert.match(revisarSerie({ peso: '60', reps: '100' }, ej, h).texto, /demasiado/);
  assert.match(revisarSerie({ peso: '60', reps: '40' }, ej, h).texto, /rango/);
  assert.match(revisarSerie({ peso: '60', reps: '10', rpe: '15' }, ej, h).texto, /1 a 10/);
  assert.match(revisarSerie({ peso: '6o', reps: '10' }, ej, h).texto, /números/);
  assert.match(revisarSerie({ peso: '60', reps: '', hecha: true }, ej, h).texto, /Falta/);
  assert.equal(revisarSerie({ peso: '20', reps: '10' }, ej, {}), null); // sin historial no molesta
  assert.match(revisarSerie({ seg: '2000' }, { tipo: 'tiempo' }, {}).texto, /15 minutos/);
});
await t('mensajes de mérito: técnicos, variados y estables', async () => {
  for (const k of ['record', 'volumen', 'fuerza', 'constancia', 'composicion']) { const m = merito(k, 'x'); assert.ok(m.length > 40, k); assert.equal(m, merito(k, 'x')); }
  assert.ok(new Set(['a', 'b', 'c', 'd', 'e'].map((s) => merito('record', s))).size > 1); assert.equal(merito('otro'), '');
});
for (const modo of ['nube', 'local']) {
  await t(`${modo}: el coach ve en vivo lo que registra el asesorado`, async () => {
    let st, entrar = async () => {}, salir = async () => {};
    if (modo === 'nube') { const db = await crearDB(); await db.exec(`insert into auth.users values ('11111111-1111-1111-1111-111111111111','c@bt.com')`); st = crearStoreNube({ url: 'x', key: 'y' }, fakeSupabase(db)); entrar = () => st.auth.entrar('c@bt.com', 'x'); salir = () => st.auth.salir(); await entrar(); }
    else { localStorage._ = {}; st = crearStoreLocal(); }
    const a = await st.guardarAsesorado({ id: crypto.randomUUID(), nombre: 'Leo Vivo', token: 'v'.repeat(32), datos: {} });
    const c = await st.nuevoCodigo(a.id); await salir();
    assert.equal(await st.atletaProgreso(a.token, { dia: 'Pierna' }), false); // sin abrir no manda nada
    await st.atletaAbrir(a.token, c.codigo);
    assert.equal(await st.atletaProgreso(a.token, { dia: 'Pierna', hechas: 3, total: 12, ejercicios: [{ ejercicio: 'Sentadilla', series: [{ peso: '80', reps: '8', hecha: true }] }] }), true);
    await entrar(); let v = await st.entrenandoAhora();
    assert.equal(v.length, 1); assert.equal(v[0].asesoradoId, a.id); assert.equal(v[0].progreso.hechas, 3); assert.ok(v[0].progresoAt); assert.equal(v[0].usado, null);
    // el coach ajusta el entreno abierto y el teléfono del asesorado lo recibe
    const aj = { v: 1, diaId: 'd1', ejercicios: { e1: { series: 4, pesoSugerido: '85 kg' } }, nuevos: [], quitar: [] };
    await st.ajustarVivo(v[0].id, aj); await salir();
    assert.deepEqual(await st.atletaAjustes(a.token), aj);
    assert.equal(await st.atletaAjustes('x'.repeat(32)), null, 'otro enlace no ve nada');
    await salir(); const d = await st.atletaCargar(a.token);
    await st.atletaGuardarSesion(a.token, { id: crypto.randomUUID(), fecha: hoy(), dia: 'Pierna', series: [{ ejercicio: 'Sentadilla', serie: 1, peso: 80, reps: 8 }], permiso: d.acceso.permiso });
    await entrar(); v = await st.entrenandoAhora(); assert.ok(v[0].usado, 'debía quedar como terminado');
    await salir(); assert.equal(await st.atletaAjustes(a.token), null, 'terminado el entreno, ya no hay ajustes'); await entrar();
    // editar a mano una sesión ya guardada
    const ses = (await st.cargarTodo()).sesiones[0];
    await st.guardarSesion({ ...ses, fecha: ses.fecha, series: [{ ejercicio: 'Sentadilla', serie: 1, peso: 82.5, reps: 8 }, { ejercicio: 'Sentadilla', serie: 2, peso: 82.5, reps: 7 }] });
    const e = (await st.cargarTodo()).sesiones.find((x) => x.id === ses.id); assert.equal(e.series.length, 2); assert.equal(e.series[0].peso, 82.5); assert.equal(e.origen, 'asesorado');
  });
}

const { aplicarAjustes, conCambio, diferencia, fusionarFilas, firmaEj, cambioDeEjercicio } = await import('../src/lib/vivo.js');
await t('ajustes en vivo: cambiar, agregar y quitar ejercicios sobre el día', async () => {
  const dia = { id: 'd1', nombre: 'Pierna', ejercicios: [{ id: 'a', ejercicio: 'Sentadilla', series: 3, pesoSugerido: '80 kg' }, { id: 'b', ejercicio: 'Prensa', series: 3 }] };
  assert.equal(aplicarAjustes(dia, null), dia);
  let aj = conCambio(null, { base: dia.ejercicios[0], nuevo: { ...dia.ejercicios[0], series: 4, pesoSugerido: '85 kg' }, id: 'a' });
  assert.equal(aj.v, 1); assert.deepEqual(aj.ejercicios.a, { series: 4, pesoSugerido: '85 kg' }, 'solo viaja lo que cambió');
  aj = conCambio(aj, { nuevo: { ejercicio: 'Zancadas', series: 2 }, id: 'n1', esNuevo: true });
  aj = conCambio(aj, { id: 'b', quitar: true });
  const d = aplicarAjustes(dia, aj);
  assert.deepEqual(d.ejercicios.map((e) => e.ejercicio), ['Sentadilla', 'Zancadas']); assert.equal(d.ejercicios[0].series, 4); assert.ok(d.ejercicios[0].ajustado && d.ejercicios[1].ajustado);
  assert.deepEqual(aplicarAjustes(d, aj).ejercicios.map((e) => e.id), ['a', 'n1'], 'aplicarlo dos veces da lo mismo');
  assert.equal(aj.v, 3);
  // volver a lo original borra el cambio
  const aj2 = conCambio(aj, { base: dia.ejercicios[0], nuevo: dia.ejercicios[0], id: 'a' }); assert.equal(aj2.ejercicios.a, undefined);
  // quitar uno agregado en vivo lo saca de los nuevos
  assert.equal(conCambio(aj, { id: 'n1', quitar: true }).nuevos.length, 0);
  assert.deepEqual(diferencia({ series: 3, nota: '' }, { series: 3, nota: 'Pausa' }), { nota: 'Pausa' });
});
await t('ajustes en vivo: lo hecho o escrito a mano se queda, lo demás toma lo nuevo', async () => {
  const viejas = [{ peso: '80', reps: '8', hecha: true }, { peso: '80', reps: '8', tocada: true }, { peso: '80', reps: '8' }];
  const nuevas = [{ peso: '85', reps: '6' }, { peso: '85', reps: '6' }, { peso: '85', reps: '6' }, { peso: '85', reps: '6' }];
  const f = fusionarFilas(viejas, nuevas);
  assert.equal(f.length, 4); assert.equal(f[0].peso, '80'); assert.equal(f[1].peso, '80'); assert.equal(f[2].peso, '85'); assert.equal(f[3].peso, '85');
  assert.equal(fusionarFilas([{ hecha: true, peso: '1' }, { peso: '2' }, { peso: '3' }], [{ peso: '9' }]).length, 1 + 0, 'menos series: se van las que no se hicieron');
  assert.notEqual(firmaEj({ series: 3 }), firmaEj({ series: 4 })); assert.equal(firmaEj({ series: 3, nota: 'x' }), firmaEj({ series: 3, nota: 'y' }), 'la nota no rearma filas');
  assert.ok(cambioDeEjercicio({ ejercicio: 'Sentadilla' }, { ejercicio: 'Prensa' })); assert.ok(!cambioDeEjercicio({ ejercicio: 'Prensa ' }, { ejercicio: 'prensa' }));
});
console.log(`\n${ok} pruebas OK`);
