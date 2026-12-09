import React, { useEffect, useMemo, useState } from 'react';
import { Barra, Hoja, Campo, Ico, ir, useAviso } from '../ui/kit.jsx';
import { diasParaVencer, fLarga, fCorta, hoy, sumarMes, abrirWa, haceCuanto } from '../lib/util.js';

// Planes de la plataforma: lo que cada entrenador paga para usar la app con sus asesorados
export const NOMBRE_PLAN = { prueba: 'Prueba gratis', inicial: 'Inicial', pro: 'Pro', elite: 'Élite', fundador: 'Fundador', interno: 'Interno' };
const PLANES_ID = ['prueba', 'inicial', 'pro', 'elite', 'fundador', 'interno'];
const METODOS = ['PayPal', 'Binance Pay', 'Pago móvil', 'Zinli', 'Zelle', 'Transferencia', 'Efectivo', 'Otro'];
const MONEDAS = ['USD', 'USDT', 'EUR', 'VES', 'COP', 'MXN', 'PEN', 'CLP', 'ARS'];

// estado del plan en una palabra, para avisos y filtros
export function estadoPlan(c, activos = c?.activos ?? 0) {
  if (!c) return null;
  const n = c.vence ? diasParaVencer(c.vence) : null;
  if (c.vigente === false) return { k: 'vencido', n };
  if (n != null && n < 0) return { k: 'gracia', n, quedan: (c.gracia ?? 5) + n };
  if (c.plan === 'prueba') return { k: 'prueba', n };
  if (n != null && n <= 7) return { k: 'porvencer', n };
  if (c.limite != null && activos >= c.limite) return { k: 'lleno', n };
  return { k: 'ok', n };
}
const dias = (n) => (n === 1 ? '1 día' : `${n} días`);

// franja en el inicio del coach: solo aparece cuando hay algo que hacer
export function BannerPlan({ cuenta, activos, onAbrir }) {
  const e = estadoPlan(cuenta, activos);
  if (!e || e.k === 'ok') return null;
  const t = {
    vencido: [true, 'Tu plan venció', 'Renuévalo para crear asesorados y editar rutinas. Tus asesorados siguen entrenando.'],
    gracia: [true, `Tu plan venció el ${fCorta(cuenta.vence)}`, `Te ${e.quedan === 1 ? 'queda' : 'quedan'} ${dias(Math.max(0, e.quedan))} de gracia para renovar.`],
    prueba: [false, e.n > 0 ? `Prueba gratis · te ${e.n === 1 ? 'queda' : 'quedan'} ${dias(e.n)}` : 'Prueba gratis · termina hoy', `Hasta ${cuenta.limite ?? '∞'} asesorados. Elige tu plan cuando quieras.`],
    porvencer: [false, e.n === 0 ? 'Tu plan vence hoy' : `Tu plan vence en ${dias(e.n)}`, `Pagado hasta el ${fLarga(cuenta.vence)}.`],
    lleno: [false, `Usas ${activos} de ${cuenta.limite} asesorados`, 'Para sumar más, archiva uno o pasa a un plan mayor.'],
  }[e.k];
  return (
    <button className={`plan-banner ${t[0] ? 'rojo' : ''}`} onClick={onAbrir}>
      <div><b>{t[1]}</b><span>{t[2]}</span></div><Ico n="chev" s={18} />
    </button>
  );
}

function Uso({ activos, limite }) {
  const f = limite ? Math.min(1, activos / limite) : 0;
  return (
    <div className="plan-uso">
      <div className="plan-uso-t"><span className="tele">Asesorados activos</span><b className="num">{activos}{limite != null ? <small> / {limite}</small> : <small> · sin límite</small>}</b></div>
      {limite != null && <div className="plan-uso-b"><i style={{ width: `${f * 100}%` }} className={f >= 1 ? 'lleno' : f >= 0.8 ? 'casi' : ''} /></div>}
    </div>
  );
}

// "Tu plan": uso, vencimiento, planes con precio, cómo pagar y perfil del entrenador
export function HojaPlan({ cuenta, activos, usuario, store, onCuenta, onCerrar }) {
  const avisar = useAviso();
  const [p, setP] = useState({ nombre: cuenta.nombre || '', pais: cuenta.pais || '', whatsapp: cuenta.whatsapp || '' });
  const [elegido, setElegido] = useState(() => (cuenta.venta?.planes || []).find((x) => x.id === cuenta.plan)?.id || (cuenta.venta?.planes || [])[1]?.id || '');
  const [ocupado, setOcupado] = useState(false);
  const e = estadoPlan(cuenta, activos);
  const planes = cuenta.venta?.planes || [];
  const pl = planes.find((x) => x.id === elegido);
  const cambioPerfil = p.nombre !== (cuenta.nombre || '') || p.pais !== (cuenta.pais || '') || p.whatsapp !== (cuenta.whatsapp || '');
  const correo = String(usuario?.email || '').includes('@') ? usuario.email : '';
  const pedir = () => {
    const quien = p.nombre.trim() || correo || 'un entrenador';
    const accion = cuenta.plan === pl.id && e.k !== 'vencido' && e.k !== 'gracia' ? 'renovar' : 'activar';
    abrirWa(cuenta.venta.whatsapp, `Hola, soy ${quien}. Quiero ${accion} el plan ${pl.nombre} (hasta ${pl.limite} asesorados, ${pl.precio} USD al mes).${correo ? ` Mi correo en la app: ${correo}.` : ''}`);
  };
  async function guardarPerfil() {
    setOcupado(true);
    try { onCuenta(await store.guardarPerfil(p.nombre, p.pais, p.whatsapp)); avisar('Perfil guardado'); }
    catch (x) { avisar(x.message, 'error'); } finally { setOcupado(false); }
  }
  return (
    <Hoja titulo="Tu plan" onCerrar={onCerrar}>
      <div className="plan-cab">
        <span className={`plan-chip ${cuenta.plan}`}>{NOMBRE_PLAN[cuenta.plan] || cuenta.plan}</span>
        <span className={e.k === 'vencido' || e.k === 'gracia' ? 'alerta' : ''}>{cuenta.vence ? (e.k === 'vencido' || e.k === 'gracia' ? `Venció el ${fLarga(cuenta.vence)}` : `${cuenta.plan === 'prueba' ? 'Termina' : 'Pagado hasta'} el ${fLarga(cuenta.vence)}`) : 'Sin vencimiento'}</span>
      </div>
      <Uso activos={activos} limite={cuenta.limite} />
      {e.k === 'vencido' && <p className="aviso rojo" style={{ marginTop: 12 }}>Con el plan vencido no puedes crear asesorados, editar rutinas ni dar códigos. Tus asesorados siguen entrando y todo lo registrado se guarda.</p>}

      {planes.length > 0 && cuenta.plan !== 'interno' && <>
        <div className="sec" style={{ marginTop: 18 }}><h2>Planes</h2><span>por mes</span></div>
        <div className="plan-lista">{planes.map((x) => (
          <button key={x.id} className={`plan-op ${elegido === x.id ? 'on' : ''}`} onClick={() => setElegido(x.id)} aria-pressed={elegido === x.id}>
            <div><b>{x.nombre}</b><span>Hasta {x.limite} asesorados{x.id === cuenta.plan ? ' · tu plan' : ''}</span></div>
            <strong className="num">{x.precio != null && x.precio !== '' ? `$${x.precio}` : '—'}</strong>
          </button>))}</div>
        {cuenta.venta?.metodos && <p className="ayuda" style={{ marginTop: 10 }}><b>Formas de pago:</b> {cuenta.venta.metodos}</p>}
        {pl && (cuenta.venta?.whatsapp
          ? <button className="btn oro full" style={{ marginTop: 12 }} onClick={pedir}><Ico n="wa" s={18} />Pedir el plan {pl.nombre} por WhatsApp</button>
          : <p className="ayuda" style={{ marginTop: 10 }}>Para activar tu plan, escríbele a quien te dio acceso a la app.</p>)}
        <p className="ayuda" style={{ marginTop: 8 }}>Al confirmar tu pago se activa tu plan; no tienes que hacer nada más en la app.</p>
      </>}

      <div className="sec" style={{ marginTop: 18 }}><h2>Tu perfil</h2></div>
      <Campo l="Tu nombre o el de tu negocio"><input className="in" value={p.nombre} onChange={(x) => setP({ ...p, nombre: x.target.value })} maxLength={80} /></Campo>
      <div className="dos">
        <Campo l="País"><input className="in" value={p.pais} onChange={(x) => setP({ ...p, pais: x.target.value })} maxLength={40} /></Campo>
        <Campo l="WhatsApp"><input className="in" inputMode="tel" value={p.whatsapp} onChange={(x) => setP({ ...p, whatsapp: x.target.value })} placeholder="+58 412 1234567" /></Campo>
      </div>
      <button className="btn full" disabled={!cambioPerfil || ocupado} onClick={guardarPerfil}>Guardar perfil</button>
    </Hoja>
  );
}

// ---------------------------------------------------------------------
//  Panel del dueño de la plataforma: entrenadores, planes, pagos y precios
// ---------------------------------------------------------------------
const FILTROS = [['todos', 'Todos'], ['prueba', 'Prueba'], ['pagando', 'Pagando'], ['porvencer', 'Por vencer'], ['vencido', 'Vencidos']];
function filtra(c, f) {
  const e = estadoPlan(c); if (f === 'todos') return true;
  if (f === 'prueba') return c.plan === 'prueba' && c.vigente;
  if (f === 'pagando') return !['prueba', 'interno'].includes(c.plan) && c.vigente;
  if (f === 'porvencer') return c.vigente && c.vence && (e.k === 'porvencer' || e.k === 'gracia' || (c.plan === 'prueba' && e.n <= 3));
  if (f === 'vencido') return !c.vigente;
  return true;
}

function HojaCuenta({ c, store, cfg, onCambio, onCerrar }) {
  const avisar = useAviso();
  const [f, setF] = useState({ plan: c.plan, limite: c.limite ?? '', vence: c.vence || '', notas: c.notas || '' });
  // dentro de la gracia se renueva desde su fecha (sin regalar días); ya vencido, desde hoy
  const base = c.vence && diasParaVencer(c.vence) >= -(cfg?.gracia_dias ?? 5) ? c.vence : hoy();
  const precio = (id) => (cfg?.planes || []).find((x) => x.id === id);
  const planPago = ['prueba', 'interno'].includes(c.plan) ? 'pro' : c.plan;
  const [pago, setPago] = useState(null);
  const [historial, setHistorial] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { store.admin.pagos(c.id).then(setHistorial, () => setHistorial([])); }, [c.id, store]);
  const cambio = f.plan !== c.plan || String(f.limite) !== String(c.limite ?? '') || f.vence !== (c.vence || '') || f.notas !== (c.notas || '');
  async function guardar() {
    setOcupado(true);
    try { await store.admin.actualizar(c.id, { plan: f.plan, limite: f.limite === '' ? null : Number(f.limite), vence: f.vence || null, notas: f.notas }); avisar('Cuenta actualizada'); onCambio(); }
    catch (x) { avisar(x.message, 'error'); } finally { setOcupado(false); }
  }
  async function registrar() {
    setOcupado(true);
    try {
      await store.admin.pago(c.id, { ...pago, limite: pago.limite === '' ? null : Number(pago.limite) });
      avisar(`Pago registrado: activo hasta el ${fCorta(pago.hasta)}`); setPago(null); onCambio();
    } catch (x) { avisar(x.message, 'error'); } finally { setOcupado(false); }
  }
  const ponerPlan = (id) => { const p = precio(id); setF((x) => ({ ...x, plan: id, limite: id === 'interno' ? '' : p ? p.limite : x.limite })); };
  const abrirPago = () => { const p = precio(planPago); setPago({ monto: p?.precio ?? '', moneda: 'USD', metodo: 'PayPal', referencia: '', plan: planPago, limite: p?.limite ?? c.limite ?? '', hasta: sumarMes(base), nota: '' }); };
  return (
    <Hoja titulo={c.nombre || c.email || 'Entrenador'} onCerrar={onCerrar}
      acciones={pago ? <><button className="btn" onClick={() => setPago(null)}>Volver</button><button className="btn oro" disabled={ocupado || !pago.hasta || pago.monto === ''} onClick={registrar}>Registrar pago</button></>
        : <><button className="btn" onClick={onCerrar}>Cerrar</button><button className="btn oro" disabled={!cambio || ocupado} onClick={guardar}>Guardar</button></>}>
      {pago ? <>
        <p className="ayuda" style={{ marginTop: 0, marginBottom: 12 }}>El pago queda en su historial y su plan se activa hasta la fecha que pongas.</p>
        <div className="dos">
          <Campo l="Monto"><input className="in" inputMode="decimal" value={pago.monto} onChange={(x) => setPago({ ...pago, monto: x.target.value })} /></Campo>
          <Campo l="Moneda"><select className="in" value={pago.moneda} onChange={(x) => setPago({ ...pago, moneda: x.target.value })}>{MONEDAS.map((m) => <option key={m}>{m}</option>)}</select></Campo>
        </div>
        <Campo l="Método"><select className="in" value={pago.metodo} onChange={(x) => setPago({ ...pago, metodo: x.target.value })}>{METODOS.map((m) => <option key={m}>{m}</option>)}</select></Campo>
        <Campo l="Referencia"><input className="in" value={pago.referencia} onChange={(x) => setPago({ ...pago, referencia: x.target.value })} placeholder="N.º de operación o correo" /></Campo>
        <div className="dos">
          <Campo l="Plan"><select className="in" value={pago.plan} onChange={(x) => { const p = precio(x.target.value); setPago({ ...pago, plan: x.target.value, limite: p ? p.limite : pago.limite, monto: p ? p.precio : pago.monto }); }}>
            {PLANES_ID.filter((id) => id !== 'prueba').map((id) => <option key={id} value={id}>{NOMBRE_PLAN[id]}</option>)}</select></Campo>
          <Campo l="Asesorados"><input className="in" inputMode="numeric" value={pago.limite} onChange={(x) => setPago({ ...pago, limite: x.target.value.replace(/\D/g, '') })} placeholder="sin límite" /></Campo>
        </div>
        <Campo l="Activo hasta"><input className="in" type="date" value={pago.hasta} onChange={(x) => setPago({ ...pago, hasta: x.target.value })} /></Campo>
        <div className="chips" style={{ marginTop: -4, marginBottom: 12 }}>
          {[[1, '1 mes'], [3, '3 meses'], [12, '1 año']].map(([m, t]) => <button key={m} type="button" className="chip" onClick={() => { let v = base; for (let i = 0; i < m; i++) v = sumarMes(v); setPago({ ...pago, hasta: v }); }}>{t}</button>)}
        </div>
        <Campo l="Nota"><input className="in" value={pago.nota} onChange={(x) => setPago({ ...pago, nota: x.target.value })} /></Campo>
      </> : <>
        <div className="plan-cab"><span className={`plan-chip ${c.plan}`}>{NOMBRE_PLAN[c.plan] || c.plan}</span><span>{c.email}</span></div>
        <div className="kpis" style={{ marginTop: 12 }}>
          <div className="kpi"><b className="num">{c.activos}{c.limite != null ? `/${c.limite}` : ''}</b><span>asesorados</span></div>
          <div className="kpi"><b className="num">{c.sesiones30 ?? '—'}</b><span>entrenos 30 días</span></div>
          <div className="kpi"><b className="num">{c.ultima ? haceCuanto(String(c.ultima).slice(0, 10)) : '—'}</b><span>último entreno</span></div>
        </div>
        {(c.pais || c.whatsapp) && <p className="ayuda" style={{ marginTop: 10 }}>{[c.pais, c.whatsapp].filter(Boolean).join(' · ')}</p>}
        <div className="fila-btn" style={{ marginTop: 12 }}>
          <button className="btn oro" onClick={abrirPago}><Ico n="mas" s={18} />Registrar pago</button>
          {c.whatsapp && <button className="btn" onClick={() => abrirWa(c.whatsapp, `Hola ${c.nombre || ''}`.trim() + ', ')}><Ico n="wa" s={18} />WhatsApp</button>}
        </div>
        <div className="sec" style={{ marginTop: 18 }}><h2>Plan</h2></div>
        <div className="chips">{PLANES_ID.map((id) => <button key={id} type="button" className={`chip ${f.plan === id ? 'on' : ''}`} onClick={() => ponerPlan(id)}>{NOMBRE_PLAN[id]}</button>)}</div>
        <div className="dos" style={{ marginTop: 12 }}>
          <Campo l="Asesorados activos"><input className="in" inputMode="numeric" value={f.limite} onChange={(x) => setF({ ...f, limite: x.target.value.replace(/\D/g, '') })} placeholder="sin límite" /></Campo>
          <Campo l="Vence"><input className="in" type="date" value={f.vence} onChange={(x) => setF({ ...f, vence: x.target.value })} /></Campo>
        </div>
        <Campo l="Notas (solo tú)"><textarea className="in" rows={2} value={f.notas} onChange={(x) => setF({ ...f, notas: x.target.value })} /></Campo>
        <div className="sec"><h2>Pagos</h2><span>{historial ? historial.length : '…'}</span></div>
        {historial?.length ? <div className="lista">{historial.map((h) => (
          <div key={h.id} className="item"><div className="item-t"><strong className="num">{Number(h.monto).toLocaleString('es', { maximumFractionDigits: 2 })} {h.moneda}</strong>
            <span>{[fCorta(String(h.creado).slice(0, 10)), h.metodo, h.plan && NOMBRE_PLAN[h.plan], h.hasta && `hasta ${fCorta(h.hasta)}`].filter(Boolean).join(' · ')}{h.referencia ? ` · ${h.referencia}` : ''}</span></div></div>))}</div>
          : <p className="ayuda">{historial ? 'Sin pagos registrados.' : 'Cargando…'}</p>}
      </>}
    </Hoja>
  );
}

function HojaConfig({ cfg, store, onCambio, onCerrar }) {
  const avisar = useAviso();
  const [f, setF] = useState(() => ({ whatsapp: cfg.whatsapp || '', metodos: cfg.metodos || '', prueba_dias: cfg.prueba_dias ?? 14, gracia_dias: cfg.gracia_dias ?? 5, planes: (cfg.planes || []).map((p) => ({ ...p })) }));
  const [ocupado, setOcupado] = useState(false);
  const pl = (i, k, v) => setF((x) => ({ ...x, planes: x.planes.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }));
  async function guardar() {
    setOcupado(true);
    try {
      const datos = { ...f, prueba_dias: Number(f.prueba_dias) || 14, gracia_dias: Number(f.gracia_dias) || 0, planes: f.planes.map((p) => ({ ...p, limite: Number(p.limite) || 0, precio: p.precio === '' ? null : Number(p.precio) })) };
      onCambio(await store.admin.config(datos)); avisar('Precios y datos de venta guardados'); onCerrar();
    } catch (x) { avisar(x.message, 'error'); } finally { setOcupado(false); }
  }
  return (
    <Hoja titulo="Precios y venta" onCerrar={onCerrar} acciones={<><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn oro" disabled={ocupado} onClick={guardar}>Guardar</button></>}>
      <Campo l="Tu WhatsApp de ventas" ayuda="A este número escriben los entrenadores para activar o renovar."><input className="in" inputMode="tel" value={f.whatsapp} onChange={(x) => setF({ ...f, whatsapp: x.target.value })} placeholder="+58 412 1234567" /></Campo>
      <Campo l="Formas de pago que aceptas"><textarea className="in" rows={2} value={f.metodos} onChange={(x) => setF({ ...f, metodos: x.target.value })} /></Campo>
      <div className="dos">
        <Campo l="Días de prueba"><input className="in" inputMode="numeric" value={f.prueba_dias} onChange={(x) => setF({ ...f, prueba_dias: x.target.value.replace(/\D/g, '') })} /></Campo>
        <Campo l="Días de gracia"><input className="in" inputMode="numeric" value={f.gracia_dias} onChange={(x) => setF({ ...f, gracia_dias: x.target.value.replace(/\D/g, '') })} /></Campo>
      </div>
      <div className="sec"><h2>Planes</h2><span>USD al mes</span></div>
      {f.planes.map((p, i) => (
        <div key={p.id} className="plan-cfg">
          <Campo l="Nombre"><input className="in" value={p.nombre} onChange={(x) => pl(i, 'nombre', x.target.value)} /></Campo>
          <Campo l="Asesorados"><input className="in" inputMode="numeric" value={p.limite} onChange={(x) => pl(i, 'limite', x.target.value.replace(/\D/g, ''))} /></Campo>
          <Campo l="Precio"><input className="in" inputMode="decimal" value={p.precio ?? ''} onChange={(x) => pl(i, 'precio', x.target.value.replace(/[^0-9.]/g, ''))} /></Campo>
        </div>))}
      <p className="ayuda">Los cambios de precio se ven al instante en “Tu plan” de cada entrenador. A quien ya pagó no le cambia nada hasta que renueve.</p>
    </Hoja>
  );
}

export default function Admin({ store }) {
  const [lista, setLista] = useState(null); const [cfg, setCfg] = useState(null); const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('todos'); const [q, setQ] = useState('');
  const [abierta, setAbierta] = useState(null); const [verCfg, setVerCfg] = useState(false);
  const cargar = React.useCallback(async () => {
    try { setError(''); const [l, c] = await Promise.all([store.admin.cuentas(), store.admin.config()]); setLista(l); setCfg(c); }
    catch (x) { setError(x.message); }
  }, [store]);
  useEffect(() => { cargar(); }, [cargar]);
  const precio = useMemo(() => Object.fromEntries((cfg?.planes || []).map((p) => [p.id, Number(p.precio) || 0])), [cfg]);
  const res = useMemo(() => {
    const l = lista || []; const pagando = l.filter((c) => filtra(c, 'pagando'));
    return { total: l.filter((c) => c.plan !== 'interno').length, prueba: l.filter((c) => filtra(c, 'prueba')).length, pagando: pagando.length,
      mensual: pagando.reduce((s, c) => s + (precio[c.plan] || 0), 0), vencidos: l.filter((c) => !c.vigente).length };
  }, [lista, precio]);
  const vistas = (lista || []).filter((c) => filtra(c, filtro) && (!q || `${c.nombre} ${c.email} ${c.pais}`.toLowerCase().includes(q.toLowerCase())));
  const c = abierta && (lista || []).find((x) => x.id === abierta);
  return (
    <div className="pantalla">
      <Barra volver={{ fn: () => ir('ajustes'), texto: 'Ajustes' }} titulo="Plataforma" sub="Entrenadores y pagos"
        derecha={<button className="ico-b" aria-label="Precios y venta" onClick={() => setVerCfg(true)} disabled={!cfg}><Ico n="ajustes" /></button>} />
      {error && <div className="aviso rojo"><span>{error}</span></div>}
      {!lista && !error && <p className="ayuda" style={{ marginTop: 20 }}>Cargando…</p>}
      {lista && <>
        <div className="kpis admin-kpis">
          <div className="kpi"><b className="num">{res.total}</b><span>entrenadores</span></div>
          <div className="kpi"><b className="num">{res.pagando}</b><span>pagando</span></div>
          <div className="kpi"><b className="num">{res.prueba}</b><span>en prueba</span></div>
        </div>
        <div className="tarj admin-mrr"><span className="tele">Ingreso mensual estimado</span><b className="num">${res.mensual.toLocaleString('es')}</b>
          <span className="ayuda">Suma del precio de lista de cada plan activo pagado.{res.vencidos ? ` ${res.vencidos} ${res.vencidos === 1 ? 'vencido' : 'vencidos'}.` : ''}</span></div>
        <input className="in" style={{ marginTop: 12 }} placeholder="Buscar por nombre, correo o país" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" style={{ marginTop: 10, flexWrap: 'nowrap', overflowX: 'auto' }}>{FILTROS.map(([k, t]) => <button key={k} className={`chip ${filtro === k ? 'on' : ''}`} onClick={() => setFiltro(k)}>{t}</button>)}</div>
        <div className="lista" style={{ marginTop: 10 }}>
          {vistas.map((x) => { const e = estadoPlan(x); return (
            <button key={x.id} className="item admin-c" onClick={() => setAbierta(x.id)}>
              <div className="item-t"><strong>{x.nombre || x.email || 'Sin nombre'}{x.admin ? ' · tú' : ''}</strong>
                <span>{x.nombre && x.email ? `${x.email} · ` : ''}{x.activos}{x.limite != null ? `/${x.limite}` : ''} asesorados{x.ultima ? ` · entrenó ${haceCuanto(String(x.ultima).slice(0, 10))}` : ''}</span></div>
              <div className="admin-d"><span className={`plan-chip ${x.plan}`}>{NOMBRE_PLAN[x.plan] || x.plan}</span>
                <small className={e.k === 'vencido' || e.k === 'gracia' ? 'alerta' : e.k === 'porvencer' ? 'oro-t' : ''}>{x.vence ? (x.vigente ? `${diasParaVencer(x.vence) < 0 ? 'venció' : 'hasta'} ${fCorta(x.vence)}` : `venció ${fCorta(x.vence)}`) : 'no vence'}</small></div>
            </button>); })}
          {!vistas.length && <p className="ayuda">Nadie en este filtro.</p>}
        </div>
        <p className="ayuda" style={{ marginTop: 14 }}>Cada entrenador que crea su cuenta entra en prueba gratis. Cuando te pague, ábrelo y toca <b>Registrar pago</b>: su plan se activa al instante.</p>
      </>}
      {c && <HojaCuenta key={c.id + (c.vence || '') + c.plan} c={c} cfg={cfg} store={store} onCambio={() => { cargar(); }} onCerrar={() => setAbierta(null)} />}
      {verCfg && cfg && <HojaConfig cfg={cfg} store={store} onCambio={setCfg} onCerrar={() => setVerCfg(false)} />}
    </div>
  );
}
