// Plataforma para entrenadores: cuentas, planes, límites, vencimiento, pagos y administración (Postgres en memoria)
import { crearDB, como } from './pg.mjs';
import assert from 'node:assert/strict';

const A = '11111111-1111-1111-1111-111111111111'; // dueño de la plataforma
const B = '22222222-2222-2222-2222-222222222222'; // entrenador cliente
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('ok -', n); };
const falla = async (p, re) => { let e = null; try { await p; } catch (x) { e = x; } assert.ok(e, 'debía fallar'); if (re) assert.match(e.message, re); return e; };
const hoy = (d = 0) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

const db = await crearDB();
await db.exec(`insert into auth.users values ('${A}','dueno@x.com'),('${B}','coach@y.com')`);
const q = (uid, sql, args = []) => como(db, uid, (tx) => tx.query(sql, args));
const rpc = async (uid, f, args = []) => (await q(uid, `select public.${f}(${args.map((_, i) => `$${i + 1}`).join(',')}) as r`, args)).rows[0].r;
const nuevoAses = (uid, nombre) => q(uid, `insert into asesorados (nombre) values ($1) returning *`, [nombre]);

await t('el primer coach que entra queda como dueño, sin límite', async () => {
  const c = await rpc(A, 'mi_cuenta');
  assert.equal(c.admin, true); assert.equal(c.plan, 'interno'); assert.equal(c.limite, null); assert.equal(c.vence, null); assert.equal(c.vigente, true);
});
await t('un coach nuevo arranca en prueba de 14 días con 10 asesorados', async () => {
  const c = await rpc(B, 'mi_cuenta');
  assert.equal(c.admin, false); assert.equal(c.plan, 'prueba'); assert.equal(c.limite, 10); assert.equal(c.vence, hoy(14)); assert.equal(c.activos, 0);
  assert.ok(c.venta.planes.length === 3 && c.venta.metodos.includes('PayPal'));
});
await t('solo el dueño administra', async () => {
  await falla(rpc(B, 'admin_cuentas'), /solo el administrador/);
  await falla(rpc(B, 'admin_actualizar_cuenta', [B, JSON.stringify({ limite: 999 })]), /solo el administrador/);
  await falla(q(null, `select public.mi_cuenta()`));
  const r = await q(B, `select * from cuentas`); assert.equal(r.rows.length, 1, 'cada coach ve solo su cuenta'); assert.equal(r.rows[0].coach_id, B);
  await falla(q(B, `update cuentas set limite = 999 where coach_id = $1`, [B]));
  await falla(q(B, `select * from pagos`));
});
await t('el límite de asesorados activos se cumple en la base (también al reactivar)', async () => {
  await rpc(A, 'admin_actualizar_cuenta', [B, JSON.stringify({ limite: 2 })]);
  const a1 = (await nuevoAses(B, 'Uno')).rows[0]; await nuevoAses(B, 'Dos');
  await falla(nuevoAses(B, 'Tres'), /limite del plan: 2/);
  await q(B, `update asesorados set archivado = true where id = $1`, [a1.id]);
  await nuevoAses(B, 'Tres');
  await falla(q(B, `update asesorados set archivado = false where id = $1`, [a1.id]), /limite del plan/);
  // editar uno existente (upsert) no cuenta como nuevo
  const tres = (await q(B, `select * from asesorados where nombre = 'Tres'`)).rows[0];
  await q(B, `insert into asesorados (id, nombre) values ($1, 'Tres editado') on conflict (id) do update set nombre = excluded.nombre`, [tres.id]);
});
let ases;
await t('vencido (pasada la gracia) no deja crear ni editar rutinas ni dar códigos; el asesorado sigue entrando', async () => {
  ases = (await q(B, `select * from asesorados where not archivado order by creado limit 1`)).rows[0];
  await q(B, `insert into programas (asesorado_id, nombre, dias) values ($1, 'Plan', '[]')`, [ases.id]);
  await rpc(A, 'admin_actualizar_cuenta', [B, JSON.stringify({ vence: hoy(-3), limite: 10 })]);
  assert.equal((await rpc(B, 'mi_cuenta')).vigente, true, 'dentro de los 5 días de gracia');
  await rpc(A, 'admin_actualizar_cuenta', [B, JSON.stringify({ vence: hoy(-10) })]);
  const c = await rpc(B, 'mi_cuenta'); assert.equal(c.vigente, false);
  await falla(nuevoAses(B, 'Cuatro'), /plan vencido/);
  await falla(q(B, `insert into programas (asesorado_id, nombre, dias) values ($1, 'Otro', '[]')`, [ases.id]), /plan vencido/);
  await falla(q(B, `update programas set nombre = 'x' where asesorado_id = $1`, [ases.id]), /plan vencido/);
  await falla(q(B, `insert into permisos (asesorado_id, codigo) values ($1, '123456')`, [ases.id]), /plan vencido/);
  await q(B, `update asesorados set notas = 'sigue editable' where id = $1`, [ases.id]);
  const pid = (await q(B, `select id from programas where asesorado_id = $1`, [ases.id])).rows[0].id;
  await q(B, `insert into sesiones (asesorado_id, programa_id, dia, fecha, series) values ($1, $2, 'Pierna', $3, '[{"ejercicio":"Sentadilla"}]')`, [ases.id, pid, hoy()]);
  const r = await rpc(null, 'atleta_cargar', [ases.token]); assert.ok(r, 'su asesorado sigue entrando');
});
await t('registrar un pago lo deja en el historial y renueva el plan', async () => {
  const p = await rpc(A, 'admin_registrar_pago', [B, JSON.stringify({ monto: '35', moneda: 'USDT', metodo: 'Binance Pay', referencia: 'abc', plan: 'pro', hasta: hoy(30), limite: 30 })]);
  assert.equal(Number(p.monto), 35); assert.equal(p.metodo, 'Binance Pay');
  const c = await rpc(B, 'mi_cuenta'); assert.equal(c.plan, 'pro'); assert.equal(c.limite, 30); assert.equal(c.vence, hoy(30)); assert.equal(c.vigente, true);
  await q(B, `insert into programas (asesorado_id, nombre, dias) values ($1, 'Otro', '[]')`, [ases.id]);
  assert.equal((await rpc(A, 'admin_pagos', [B])).length, 1);
  const l = await rpc(A, 'admin_cuentas'); const fb = l.find((x) => x.id === B);
  assert.equal(fb.email, 'coach@y.com'); assert.equal(fb.plan, 'pro'); assert.equal(Number(fb.activos), 2); assert.ok(fb.ultimo_pago);
  assert.ok(l.find((x) => x.id === A).admin);
});
await t('el coach completa su perfil; el dueño cambia WhatsApp de ventas y precios', async () => {
  const c = await rpc(B, 'cuenta_guardar_perfil', ['Coach Y', 'Colombia', '+57 300-123 4567']);
  assert.equal(c.nombre, 'Coach Y'); assert.equal(c.pais, 'Colombia'); assert.equal(c.whatsapp, '+573001234567');
  await rpc(A, 'admin_config', [JSON.stringify({ whatsapp: '+584121234567' })]);
  const v = (await rpc(B, 'mi_cuenta')).venta; assert.equal(v.whatsapp, '+584121234567'); assert.equal(v.planes.length, 3, 'lo demás se conserva');
  await falla(rpc(B, 'admin_config', [JSON.stringify({ whatsapp: 'x' })]));
});
console.log(`\n${ok} pruebas OK`);
