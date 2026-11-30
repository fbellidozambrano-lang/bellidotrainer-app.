// Diario de alimentación de un día: contador de calorías, macros, agua, sal y micronutrientes,
// y las comidas con lo que se fue agregando. Lo usan el asesorado (para registrar) y el coach (para ver).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Confirmar, Hoja, Ico, Interruptor, useAviso } from '../../ui/kit.jsx';
import { POR_CODIGO } from '../../lib/nutricion/catalogo.js';
import { nutrientesDe, receta as calcReceta, salAnadida, totalesDia, sumar, escalarRegistro } from '../../lib/nutricion/calculo.js';
import { colorProteina } from '../../lib/nutricion/plan.js';
import { uuid, fCorta, hoy, aFecha, fechaLocal, diasEntre } from '../../lib/util.js';
import { objetivosDelDia, tipoDelDia, DIAS_SEMANA } from '../../lib/nutricion/objetivos.js';
import Buscador from './Buscador.jsx';
import { Anillo, BarraMeta, NOMBRE_FUENTE, nombresComidas, nombresDatos, n0, n1, nCant } from './comunes.jsx';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const moverDia = (f, n) => { const d = aFecha(f); d.setDate(d.getDate() + n); return fechaLocal(d); };
// se puede planificar hasta 30 días hacia adelante (el servidor acepta hasta 31 por la diferencia horaria)
export const DIAS_PLAN = 30;
const nombreDia = (f) => { const d = diasEntre(f, hoy()); return d === 0 ? 'Hoy' : d === 1 ? 'Ayer' : d === -1 ? 'Mañana' : `${DIAS[aFecha(f).getDay()][0].toUpperCase()}${DIAS[aFecha(f).getDay()].slice(1)}`; };

// registro a partir de una o varias partes {alimento_id, nombre, gramos}
export function registroDe({ fecha, comida, tipo, nombre, partes, fichas, extra = {} }) {
  const res = []; const sinFicha = [];
  partes.forEach((p) => { const f = fichas[p.alimento_id]; if (!f || !(p.gramos > 0)) { sinFicha.push(p.nombre); return; } const r = nutrientesDe(f, p.gramos); res.push({ nutrientes: { ...r.valores, ...r.principales }, desconocidos: r.desconocidos }); });
  const s = sumar(res); const desconocidos = Object.keys(s.faltan);
  if (sinFicha.length) ['kcal', 'proteina', 'carbohidratos', 'grasa'].forEach((k) => { if (!desconocidos.includes(k)) desconocidos.push(k); });
  return { id: uuid(), fecha, comida, tipo, nombre, gramos: partes.reduce((t, p) => t + (Number(p.gramos) || 0), 0), alimento_id: partes.length === 1 ? partes[0].alimento_id : null,
    nutrientes: s.nutrientes, desconocidos, detalle: { partes: partes.map((p) => ({ alimento_id: p.alimento_id, nombre: p.nombre, gramos: p.gramos, fuente: fichas[p.alimento_id]?.fuente || null, calidad: fichas[p.alimento_id]?.calidad || null })), sin_ficha: sinFicha, ...extra } };
}

// opción o receta fija del plan: se anota con los valores que declara el plan (no hay ficha por ingrediente)
export function registroFijo({ fecha, comida, nombre, opcion, factor = 1 }) {
  const nutrientes = {}; ['kcal', 'proteina', 'carbohidratos', 'grasa'].forEach((k) => { const v = opcion[k === 'carbohidratos' ? 'carbohidratos' : k]; if (v != null && Number.isFinite(Number(v))) nutrientes[k] = Number(v) * factor; });
  return { id: uuid(), fecha, comida, tipo: 'plan', nombre, nutrientes, desconocidos: ['kcal', 'proteina', 'carbohidratos', 'grasa'].filter((k) => nutrientes[k] == null),
    detalle: { bloque: 'fija', valores_de: 'plan', items: (opcion.items || []).map((x) => x.texto || [x.nombre, x.cantidad].filter(Boolean).join(' ')), mitad: factor !== 1 } };
}

// ---------- comidas y días guardados ----------
// un registro sin fecha ni id: lo que se guarda para repetirlo
const CAMPOS_ITEM = ['comida', 'tipo', 'nombre', 'alimento_id', 'receta_id', 'gramos', 'cantidad', 'nutrientes', 'desconocidos', 'detalle'];
export const aItem = (r) => Object.fromEntries(CAMPOS_ITEM.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
export const esComida = (r) => r.tipo !== 'agua' && r.tipo !== 'sal' && r.tipo !== 'dia';
// items → registros nuevos de otra fecha (y otra comida, si se elige)
export const replicar = (items, fecha, comida = null, nComidas = 9) => items.map((it) => ({ ...it, id: uuid(), fecha, comida: comida ?? Math.min(Number(it.comida) || 0, nComidas - 1), detalle: { ...(it.detalle || {}), repetido: true } }));
const resumenItems = (items) => { const s = sumar(items).nutrientes; return `${n0(s.kcal)} kcal · P ${n1(s.proteina)} · C ${n1(s.carbohidratos)} · G ${n1(s.grasa)}`; };
const nombresItems = (items, n = 3) => { const ns = items.map((x) => String(x.nombre).replace(/ · 1 porción de grasa$/, '').split(',')[0]); return ns.slice(0, n).join(' + ') + (ns.length > n ? ` y ${ns.length - n} más` : ''); };

// guardar la comida o el día con un nombre
function GuardarComo({ tipo, items, nombreIni, onGuardar, onCerrar }) {
  const [nombre, setNombre] = useState(nombreIni); const [ocupado, setOcupado] = useState(false);
  return (
    <Hoja titulo={tipo === 'dia' ? 'Guardar este día' : 'Guardar esta comida'} onCerrar={onCerrar}
      acciones={<><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn oro" disabled={ocupado || !nombre.trim()} onClick={async () => { setOcupado(true); try { await onGuardar(nombre.trim()); onCerrar(); } catch { setOcupado(false); } }}>{ocupado ? 'Guardando…' : 'Guardar'}</button></>}>
      <p className="muted" style={{ marginTop: -6, marginBottom: 12 }}>{tipo === 'dia' ? 'Queda guardado todo lo que comiste hoy, comida por comida, para repetirlo otro día con un toque.' : 'Queda guardada con sus cantidades para agregarla igual otro día, en esta u otra comida.'}</p>
      <label className="campo"><span>Nombre</span><input className="in" autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} onFocus={(e) => e.target.select()} aria-label="Nombre del guardado" /></label>
      <div className="guard-res"><b>{items.length} {items.length === 1 ? 'alimento' : 'alimentos'}</b><span>{resumenItems(items)}</span><small>{nombresItems(items, 6)}</small></div>
    </Hoja>
  );
}

// una tarjeta para repetir: guardado o un día anterior
function Repetible({ titulo, sub, items, onUsar, onBorrar, onEditar }) {
  return (
    <div className="rep">
      <button className="rep-t" onClick={onUsar}>
        <strong>{titulo}</strong><span>{sub ? `${sub} · ` : ''}{items.length} {items.length === 1 ? 'alimento' : 'alimentos'} · {resumenItems(items)}</span><small>{nombresItems(items)}</small>
      </button>
      {onEditar && <button className="ico-b" onClick={onEditar} aria-label={`Editar ${titulo}`}><Ico n="lapiz" s={16} /></button>}
      {onBorrar ? <button className="ico-b" onClick={onBorrar} aria-label={`Borrar ${titulo}`}><Ico n="basura" s={16} /></button> : <Ico n="duplicar" s={18} className="chev" />}
    </div>
  );
}

// "Guardadas" dentro de Agregar: comidas guardadas y esta misma comida en días anteriores
function AgregarGuardada({ idx, fecha, datos, onUsar, onBorrarGuardado, onCrear, onEditar }) {
  const guardadas = (datos.guardados || []).filter((g) => g.tipo === 'comida');
  const dias = [...new Set((datos.registros || []).filter((r) => r.fecha < fecha && esComida(r) && Number(r.comida) === idx).map((r) => r.fecha))].sort().reverse().slice(0, 6);
  return (
    <div>
      {onCrear && <button className="btn full mis-crear" onClick={onCrear}><Ico n="mas" s={18} />Crear una comida completa</button>}
      {!guardadas.length && !dias.length && <div className="vacio"><b>Nada guardado todavía</b>Crea una comida completa (por ejemplo tu desayuno de siempre, con todos sus alimentos) o toca <b>Guardar comida</b> debajo de una que ya anotaste. Con un toque la agregas entera.</div>}
      {guardadas.length > 0 && <><p className="etq nres-sec" style={{ marginTop: onCrear ? 14 : 0 }}>Mis comidas · toca para agregarla entera</p>
        {guardadas.map((g) => <Repetible key={g.id} titulo={g.nombre} items={g.items} onUsar={() => onUsar(g.items, g.nombre)} onEditar={onEditar ? () => onEditar(g) : null} onBorrar={() => onBorrarGuardado(g)} />)}</>}
      {dias.length > 0 && <><p className="etq nres-sec">Esta comida otros días</p>
        {dias.map((f) => { const items = datos.registros.filter((r) => r.fecha === f && esComida(r) && Number(r.comida) === idx).map(aItem);
          return <Repetible key={f} titulo={nombreDia(f)} sub={fCorta(f)} items={items} onUsar={() => onUsar(items, `${nombreDia(f).toLowerCase()}`)} />; })}</>}
    </div>
  );
}

// repetir un día entero: días guardados y días anteriores
function RepetirDia({ fecha, datos, nComidas, onUsar, onBorrarGuardado, onCerrar }) {
  const guardados = (datos.guardados || []).filter((g) => g.tipo === 'dia');
  const dias = [...new Set((datos.registros || []).filter((r) => r.fecha !== fecha && esComida(r)).map((r) => r.fecha))].sort().reverse().slice(0, 6);
  return (
    <Hoja titulo="Repetir un día" onCerrar={onCerrar}>
      <p className="muted" style={{ marginTop: -6, marginBottom: 10 }}>Se agrega todo a {nombreDia(fecha).toLowerCase()}, cada alimento en su comida. Lo que ya anotaste se queda.</p>
      {!guardados.length && !dias.length && <div className="vacio"><b>Nada para repetir todavía</b>Anota un día completo y toca <b>Guardar este día</b>.</div>}
      {guardados.length > 0 && <><p className="etq nres-sec" style={{ marginTop: 0 }}>Días guardados</p>
        {guardados.map((g) => <Repetible key={g.id} titulo={g.nombre} items={g.items} onUsar={() => onUsar(g.items, g.nombre)} onBorrar={() => onBorrarGuardado(g)} />)}</>}
      {dias.length > 0 && <><p className="etq nres-sec">Días anteriores</p>
        {dias.map((f) => { const items = datos.registros.filter((r) => r.fecha === f && esComida(r)).map(aItem);
          return <Repetible key={f} titulo={nombreDia(f)} sub={`${fCorta(f)} · ${new Set(items.map((x) => x.comida)).size} de ${nComidas} comidas`} items={items} onUsar={() => onUsar(items, nombreDia(f).toLowerCase())} />; })}</>}
    </Hoja>
  );
}

// ---------- ajustar la cantidad de lo ya anotado ----------
const r1 = (x) => Math.round(x * 10) / 10;
const numT = (t) => { const n = parseFloat(String(t ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const modoCantidad = (r) => (r.tipo === 'receta' ? 'porc' : Number(r.gramos) > 0 ? 'g' : 'factor');
const cantidadTexto = (r) => (r.tipo === 'receta' ? `${String(r.cantidad).replace('.', ',')} porc.` : r.gramos ? `${n0(r.gramos)} g` : '');
const macrosTexto = (v) => `${n0(v?.kcal)} kcal · P ${n1(v?.proteina)} · C ${n1(v?.carbohidratos)} · G ${n1(v?.grasa)}`;

// de dónde salen los números de un registro
function DetalleRegistro({ r }) {
  return (<>
    {(r.detalle?.partes || []).length > 0 && <><p className="etq" style={{ margin: '12px 0 4px' }}>Calculado con</p>{r.detalle.partes.map((x, i) => <p key={i} className="ayuda" style={{ margin: '2px 0' }}>{x.nombre} · {n0(x.gramos)} g{x.fuente ? ` · ${NOMBRE_FUENTE[x.fuente] || x.fuente}` : ''}</p>)}</>}
    {r.detalle?.valores_de === 'plan' && <p className="ayuda" style={{ marginTop: 8 }}>Valores que declara tu plan para esta opción ya medida{(r.detalle.items || []).length ? `: ${r.detalle.items.join(' · ')}` : ''}.</p>}
    {r.detalle?.plan && <p className="ayuda" style={{ marginTop: 8 }}>El plan dice: {Object.entries(r.detalle.plan).map(([k, v]) => `${k} ${String(v).replace('.', ',')} g`).join(' · ')}. La app calcula con la ficha real del alimento, por eso puede variar un poco.</p>}
    {(r.desconocidos || []).length > 0 && <p className="ayuda">Sin dato en la ficha: {nombresDatos(r.desconocidos)}.</p>}
    {(r.detalle?.sin_ficha || []).length > 0 && <p className="aviso rojo"><span>Sin ficha nutricional: {r.detalle.sin_ficha.join(', ')}. Tu coach lo puede vincular.</span></p>}
  </>);
}

// cambiar la cantidad de un alimento ya anotado (gramos, porciones de receta o veces la opción del plan)
export function AjustarPorcion({ r, comidaNombre, ficha, otrosComida, metaComida, onGuardar, onQuitar, onCerrar }) {
  const modo = modoCantidad(r);
  const base = modo === 'porc' ? Number(r.cantidad) || 1 : modo === 'g' ? Number(r.gramos) : 1;
  const [v, setV] = useState(String(modo === 'g' ? r1(base) : base).replace('.', ','));
  const [ocupado, setOcupado] = useState(false);
  const val = numT(v); const factor = val > 0 ? val / base : 0; const nuevo = factor > 0 ? escalarRegistro(r, factor) : null;
  const paso = modo === 'g' ? (val >= 200 ? 25 : val >= 50 ? 10 : 5) : 0.5;
  const poner = (x) => setV(String(modo === 'g' ? r1(Math.max(0, x)) : Math.max(0, Math.round(x * 2) / 2)).replace('.', ','));
  const unidad = modo === 'g' ? 'g' : modo === 'porc' ? 'porc.' : '×';
  const chips = modo === 'g'
    ? [...[0.5, 1, 1.5, 2].map((k) => ({ t: `${k === 1 ? 'Como estaba' : `${String(k).replace('.', ',')}×`} · ${n0(base * k)} g`, x: r1(base * k) })),
      ...(r.detalle?.partes?.length === 1 ? (ficha?.porciones || []).filter((x) => x.g > 0).slice(0, 4).map((x) => ({ t: `${x.d} · ${n0(x.g)} g`, x: x.g })) : [])]
    : (modo === 'porc' ? [0.5, 1, 1.5, 2, 3] : [0.5, 1, 1.5, 2]).map((k) => ({ t: modo === 'porc' ? `${String(k).replace('.', ',')} porc.` : k === 1 ? 'Como en el plan' : `${String(k).replace('.', ',')}×`, x: k }));
  const comidaKcal = (otrosComida || []).filter((x) => x.id !== r.id).reduce((t, x) => t + (Number(x.nutrientes?.kcal) || 0), 0) + (Number(nuevo?.nutrientes?.kcal) || 0);
  const cambia = nuevo && Math.abs(factor - 1) > 1e-6;
  return (
    <Hoja titulo={r.nombre} onCerrar={onCerrar} acciones={<>
      <button className="btn" disabled={ocupado} onClick={async () => { setOcupado(true); try { await onQuitar(r); } finally { setOcupado(false); } }}><Ico n="basura" s={16} />Quitar</button>
      <button className="btn oro" disabled={ocupado || !cambia} onClick={async () => { setOcupado(true); try { await onGuardar(nuevo); } finally { setOcupado(false); } }}>{cambia ? `Guardar ${modo === 'g' ? `${n0(val)} g` : `${String(val).replace('.', ',')} ${unidad}`}` : 'Sin cambios'}</button></>}>
      <p className="muted" style={{ marginTop: -6 }}>{comidaNombre ? `${comidaNombre} · ` : ''}{fCorta(r.fecha)}{cantidadTexto(r) ? ` · anotado: ${cantidadTexto(r)}` : ''}</p>
      <p className="etq" style={{ margin: '12px 0 6px' }}>{modo === 'g' ? 'Cantidad' : modo === 'porc' ? 'Porciones de la receta' : 'Cuánto de la opción del plan'}</p>
      <div className="rap-g aj-g">
        <button className="ico-b" onClick={() => poner(val - paso)} aria-label="Menos"><Ico n="menos" s={18} /></button>
        <label><input className="in num" inputMode="decimal" value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} aria-label={modo === 'g' ? 'Gramos' : 'Cantidad'} /><span>{unidad}</span></label>
        <button className="ico-b" onClick={() => poner(val + paso)} aria-label="Más"><Ico n="mas" s={18} /></button>
      </div>
      <div className="chips rap-c">{chips.map((c) => <button key={c.t} className={`chip ${Math.abs(val - c.x) < 0.05 ? 'on' : ''}`} onClick={() => poner(c.x)}>{c.t}</button>)}</div>
      <div className="ficha-tot">
        <div><b className="num">{n0(nuevo?.nutrientes?.kcal)}</b><span>kcal</span></div><div><b className="num">{n1(nuevo?.nutrientes?.proteina)}</b><span>proteína</span></div>
        <div><b className="num">{n1(nuevo?.nutrientes?.carbohidratos)}</b><span>carbos</span></div><div><b className="num">{n1(nuevo?.nutrientes?.grasa)}</b><span>grasa</span></div>
      </div>
      {cambia && <p className="ayuda" style={{ marginTop: 8 }}>Antes: {macrosTexto(r.nutrientes)}.{comidaNombre ? ` ${comidaNombre} queda en ${n0(comidaKcal)}${metaComida?.kcal ? ` de ${n0(metaComida.kcal)}` : ''} kcal.` : ''}</p>}
      <DetalleRegistro r={nuevo || r} />
    </Hoja>
  );
}

// lo que ya tiene la comida y cómo se van llenando las calorías y macros, a la vista mientras se agrega
export function PanelComida({ comida, rs, mc, totDia, metaDia, onAjustar, onQuitar }) {
  // la lista de lo agregado se ve abierta (se puede plegar; el teléfono recuerda la elección)
  const [abierto, setAbiertoE] = useState(() => { try { return localStorage.getItem('bt:panelComida') !== 'plegado'; } catch { return true; } });
  const setAbierto = (v) => { setAbiertoE(v); try { localStorage.setItem('bt:panelComida', v ? 'abierto' : 'plegado'); } catch { /* sin almacenamiento */ } };
  const [flash, setFlash] = useState(false); const [nuevo, setNuevo] = useState(null); const antes = useRef(rs.length);
  const recientes = [...rs].reverse(); // lo último agregado, arriba
  useEffect(() => {
    if (rs.length > antes.current) { antes.current = rs.length; setFlash(true); setNuevo(rs[rs.length - 1]?.id); const t = setTimeout(() => { setFlash(false); setNuevo(null); }, 1600); return () => clearTimeout(t); }
    antes.current = rs.length; return undefined;
  }, [rs.length]);
  const s = sumar(rs).nutrientes; const kcal = s.kcal || 0;
  const pct = (x, m) => (m ? Math.min(100, ((x || 0) / m) * 100) : 0);
  const pasa = mc?.kcal && kcal > mc.kcal * 1.05;
  const mini = (et, x, m, cl) => <div className={`pc-m ${cl}`}><span>{et} <b className="num">{n0(x || 0)}</b>{m ? <small>/{n0(m)}</small> : <small> g</small>}</span><i><u style={{ width: `${pct(x, m)}%` }} /></i></div>;
  return (
    <div className={`pcom ${flash ? 'flash' : ''}`} aria-live="polite">
      <button className="pc-cab" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-label={`${comida}: ${rs.length} alimentos, ${n0(kcal)} kcal. ${abierto ? 'Ocultar' : 'Ver'} lo agregado`}>
        <span className="pc-n"><b>{comida}</b>{rs.length ? ` · ${rs.length} ${rs.length === 1 ? 'alimento' : 'alimentos'}` : ' · nada todavía'}</span>
        <span className={`pc-kc ${pasa ? 'pasa' : ''}`}><b className="num">{n0(kcal)}</b>{mc?.kcal ? <small> / {n0(mc.kcal)}</small> : null} kcal</span>
        <Ico n={abierto ? 'abajo' : 'arriba'} s={16} />
      </button>
      <div className={`pc-k ${pasa ? 'pasa' : ''}`}><i style={{ width: `${pct(kcal, mc?.kcal)}%` }} /></div>
      <div className="pc-ms">{mini('P', s.proteina, mc?.proteina, 'p')}{mini('C', s.carbohidratos, mc?.carbohidratos, 'c')}{mini('G', s.grasa, mc?.grasa, 'g')}</div>
      {totDia && <p className="pc-dia">Todo el día: <b className="num">{n0(totDia.kcal || 0)}</b>{metaDia?.kcal ? ` / ${n0(metaDia.kcal)}` : ''} kcal · P {n0(totDia.proteina || 0)}{metaDia?.proteina ? `/${n0(metaDia.proteina)}` : ''} · C {n0(totDia.carbohidratos || 0)}{metaDia?.carbohidratos ? `/${n0(metaDia.carbohidratos)}` : ''} · G {n0(totDia.grasa || 0)}{metaDia?.grasa ? `/${n0(metaDia.grasa)}` : ''}</p>}
      {abierto && <div className="pc-l">
        {rs.length ? recientes.map((r) => <div key={r.id} className={`pc-i ${r.id === nuevo ? 'nuevo' : ''}`}>
          <button className="pc-it" onClick={() => onAjustar?.(r)}><strong>{r.nombre}</strong><span>{cantidadTexto(r) ? `${cantidadTexto(r)} · ` : ''}{macrosTexto(r.nutrientes)}</span></button>
          {onAjustar && <button className="ico-b" onClick={() => onAjustar(r)} aria-label={`Ajustar ${r.nombre}`}><Ico n="lapiz" s={15} /></button>}
          {onQuitar && <button className="ico-b" onClick={() => onQuitar(r)} aria-label={`Quitar ${r.nombre}`}><Ico n="cerrar" s={15} /></button>}
        </div>) : <p className="ayuda" style={{ margin: '6px 0' }}>Lo que agregues aparece aquí, con sus calorías y macros.</p>}
      </div>}
    </div>
  );
}

// ---------- comidas completas guardadas (Mis comidas): crearlas o cambiarlas sin anotarlas antes ----------
// Una comida completa = varios alimentos con sus cantidades (p. ej. "Desayuno de siempre": arepa, huevos, queso y café).
// Se agrega entera a cualquier comida y día con un toque.
export function EditorComida({ inicial, nutri, token, onGuardar, onCerrar }) {
  const avisar = useAviso();
  const nueva = !inicial?.id;
  const [nombre, setNombre] = useState(() => (nueva ? '' : inicial.nombre || ''));
  const [items, setItems] = useState(() => (inicial?.items || []).map((x) => ({ ...x, id: uuid() })));
  const [buscar, setBuscar] = useState(nueva && !(inicial?.items || []).length);
  const [ocupado, setOcupado] = useState(false);
  const [txt, setTxt] = useState({}); // lo que se está escribiendo en cada cantidad
  const tot = sumar(items).nutrientes;
  const ponerGramos = (it, g) => { setTxt((t) => ({ ...t, [it.id]: undefined })); if (g > 0 && Number(it.gramos) > 0) setItems((xs) => xs.map((x) => (x.id === it.id ? escalarRegistro(x, g / Number(x.gramos)) : x))); };
  const paso = (g) => (g >= 200 ? 25 : g >= 50 ? 10 : 5);
  const quitar = (it) => setItems((xs) => xs.filter((x) => x.id !== it.id));
  const listo = nombre.trim() && items.length > 0 && items.length <= 60;
  if (buscar) return <Buscador nutri={nutri} token={token} titulo={`Agregar a ${nombre.trim() || 'tu comida'}`} onCerrar={() => setBuscar(false)}
    pie={<PanelComida comida={nombre.trim() || 'Tu comida'} rs={items} onQuitar={async (r) => quitar(r)} />}
    onElegir={async (f, g) => {
      const r = registroDe({ fecha: hoy(), comida: inicial?.comida ?? 0, tipo: 'alimento', nombre: f.nombre, partes: [{ alimento_id: f.id, nombre: f.nombre, gramos: g }], fichas: { [f.id]: f } });
      setItems((xs) => [...xs, { ...aItem(r), id: uuid() }]); avisar(`${f.nombre} (${n0(g)} g) en ${nombre.trim() || 'tu comida'}`);
    }} />;
  return (
    <Hoja titulo={nueva ? 'Crear comida completa' : 'Editar comida'} onCerrar={onCerrar}
      acciones={<><button className="btn" onClick={onCerrar}>Cancelar</button>
        <button className="btn oro" disabled={!listo || ocupado} onClick={async () => { setOcupado(true); try { await onGuardar({ id: inicial?.id || uuid(), tipo: 'comida', comida: inicial?.comida ?? null, nombre: nombre.trim().slice(0, 80), items: items.map((x) => { const y = { ...x }; delete y.id; return y; }) }); } catch (e) { avisar(e.message, 'error'); setOcupado(false); } }}>{ocupado ? 'Guardando…' : 'Guardar comida'}</button></>}>
      <p className="muted" style={{ marginTop: -6, marginBottom: 12 }}>Arma una comida con todos sus alimentos y cantidades. Queda en <b>Mis comidas</b> y la agregas entera, a cualquier comida y día, con un toque.</p>
      <label className="campo"><span>Nombre</span><input className="in" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Desayuno de siempre" aria-label="Nombre de la comida" /></label>
      <p className="etq" style={{ margin: '14px 0 6px' }}>Alimentos{items.length ? ` · ${items.length}` : ''}</p>
      {items.length === 0 && <p className="ayuda" style={{ margin: '4px 0 8px' }}>Todavía no tiene alimentos.</p>}
      {items.map((it) => { const g = Number(it.gramos) || 0; const editable = it.tipo !== 'receta' && g > 0;
        return <div key={it.id} className="ec-i">
          <div className="ec-t"><strong>{it.nombre}</strong><span>{n0(it.nutrientes?.kcal)} kcal · P {n1(it.nutrientes?.proteina)} · C {n1(it.nutrientes?.carbohidratos)} · G {n1(it.nutrientes?.grasa)}</span></div>
          {editable ? <div className="ec-g">
            <button className="ico-b" onClick={() => ponerGramos(it, Math.max(1, g - paso(g)))} aria-label={`Menos ${it.nombre}`}><Ico n="menos" s={16} /></button>
            <label><input className="in num" inputMode="decimal" value={txt[it.id] ?? String(Math.round(g * 10) / 10).replace('.', ',')} onFocus={(e) => e.target.select()}
              onChange={(e) => setTxt((t) => ({ ...t, [it.id]: e.target.value }))} onBlur={(e) => ponerGramos(it, numT(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label={`Gramos de ${it.nombre}`} /><span>g</span></label>
            <button className="ico-b" onClick={() => ponerGramos(it, g + paso(g))} aria-label={`Más ${it.nombre}`}><Ico n="mas" s={16} /></button>
          </div> : <span className="ec-q">{cantidadTexto(it)}</span>}
          <button className="ico-b" onClick={() => quitar(it)} aria-label={`Quitar ${it.nombre}`}><Ico n="cerrar" s={16} /></button>
        </div>; })}
      <button className="btn full" style={{ marginTop: 10 }} onClick={() => setBuscar(true)}><Ico n="mas" s={18} />Agregar alimento</button>
      {items.length > 0 && <div className="ficha-tot" style={{ marginTop: 14 }}>
        <div><b className="num">{n0(tot.kcal)}</b><span>kcal</span></div><div><b className="num">{n1(tot.proteina)}</b><span>proteína</span></div>
        <div><b className="num">{n1(tot.carbohidratos)}</b><span>carbos</span></div><div><b className="num">{n1(tot.grasa)}</b><span>grasa</span></div></div>}
    </Hoja>
  );
}

// "Mis comidas" desde la pantalla de alimentación: ver, crear, editar y borrar las comidas completas guardadas
function MisComidas({ datos, onCrear, onEditar, onBorrar, onCerrar }) {
  const gs = (datos.guardados || []).filter((g) => g.tipo === 'comida');
  return (
    <Hoja titulo="Mis comidas" onCerrar={onCerrar}>
      <p className="muted" style={{ marginTop: -6, marginBottom: 12 }}>Comidas completas, con todos sus alimentos. Para agregarlas, toca <b>Agregar</b> en la comida del día y ve a <b>Mis comidas</b>.</p>
      <button className="btn oro full mis-crear" onClick={onCrear}><Ico n="mas" s={18} />Crear una comida completa</button>
      {gs.length === 0 ? <div className="vacio"><b>Todavía no tienes comidas guardadas</b>Créala aquí o toca <b>Guardar comida</b> debajo de una que ya anotaste.</div>
        : <div style={{ marginTop: 12 }}>{gs.map((g) => <Repetible key={g.id} titulo={g.nombre} items={g.items} onUsar={() => onEditar(g)} onEditar={() => onEditar(g)} onBorrar={() => onBorrar(g)} />)}</div>}
    </Hoja>
  );
}

function AgregarPlan({ comida, plan, semana1Ini, onAgregar }) {
  const [mitad, setMitad] = useState(false); const [s1, setS1] = useState(semana1Ini); const k = mitad ? 0.5 : 1;
  const partes = (its) => (its || []).map((it) => ({ alimento_id: it.alimento_id, nombre: it.alimento_nombre || it.nombre, gramos: it.gramos != null ? it.gramos * k : null, plan: it.nombre }));
  if (!comida) return <div className="vacio"><b>Esta comida no está en tu plan</b>Usa Buscar o tus recetas.</div>;
  return (
    <div className="pl">
      <div className="pl-ops">
        {plan.semana1 && <div className="seg"><button className={s1 ? 'on' : ''} onClick={() => setS1(true)}>Semana 1</button><button className={!s1 ? 'on' : ''} onClick={() => setS1(false)}>Desde semana 2</button></div>}
        <Interruptor on={mitad} onChange={setMitad} label="Media porción" ayuda="Para combinar dos opciones a la mitad" />
      </div>
      {comida.kcal && <p className="pl-obj">Objetivo: {n0(s1 && comida.semana1?.kcal ? comida.semana1.kcal : comida.kcal)} kcal · P {comida.proteina} · C {s1 && comida.semana1?.carbohidratos ? comida.semana1.carbohidratos : comida.carbohidratos_meta} · G {comida.grasa}{comida.porciones_grasa != null ? ` · ${comida.porciones_grasa} porc. de grasa` : ''}</p>}
      {comida.proteinas?.length > 0 && <><p className="pl-t">1 · Elige tu proteína <small>cantidad en crudo</small></p>
        {comida.proteinas.map((o, i) => { const no = s1 && o.no_semana1; return (
          <button key={i} className="pl-o" disabled={no} onClick={() => onAgregar({ tipo: 'plan', nombre: `${o.nombre}${mitad ? ' (½)' : ''}`, partes: partes(o.items), extra: { bloque: 'proteina', porciones_quedan: o.porciones_quedan, resta_otra: o.resta_otra || 0, plan: { proteina: o.proteina, grasa: o.grasa }, mitad } })}>
            <i className={`sem ${o.color || colorProteina(o.grasa) || ''}`} /><div><strong>{o.nombre}</strong><span>{o.cantidad}{mitad ? ' · la mitad' : ''}{no ? ' · no en la semana 1' : ''}</span></div>
            <em>{o.porciones_quedan != null ? `${o.porciones_quedan}${o.resta_otra ? '*' : ''} porc.` : ''}</em></button>); })}</>}
      {comida.opciones_fijas?.length > 0 && <><p className="pl-t">{comida.opciones_fijas.some((o) => o.fija) ? 'Tu receta de esta comida' : 'Elige una opción'} <small>ya medida, con la grasa incluida</small></p>
        {comida.opciones_fijas.map((o, i) => (
          <button key={`f${i}`} className="pl-o pl-fija" onClick={() => onAgregar({ tipo: 'plan', nombre: `${o.nombre}${mitad ? ' (½)' : ''}`, fija: o, factor: k })}>
            <i className="sem fija" /><div><strong>{o.nombre}</strong><span>{o.kcal ? `${n0(o.kcal * k)} kcal · P ${n0(o.proteina * k)} · C ${n0(o.carbohidratos * k)} · G ${n0(o.grasa * k)}` : ''}</span>
              <small>{(o.items || []).map((x) => x.texto || [x.nombre, x.cantidad].filter(Boolean).join(' ')).join(' · ')}</small></div></button>))}</>}
      {comida.frutas?.length > 0 && <><p className="pl-t">{comida.opciones_fijas?.length ? 'Frutas para las opciones' : '2 · Frutas'} <small>{comida.frutas[0].media ? 'cada una es ½ porción' : 'cada una es 1 porción'}</small></p>
        {comida.frutas.map((o, i) => <button key={i} className="pl-o" onClick={() => onAgregar({ tipo: 'plan', nombre: `${o.nombre}${o.media ? ' (½ porción)' : ''}`, partes: partes(o.items), extra: { bloque: 'carbohidrato', media: !!o.media } })}>
          <i className="sem fruta" /><div><strong>{o.nombre}</strong><span>{o.gramos} g · {o.medida}</span></div></button>)}</>}
      {comida.carbohidratos?.length > 0 && <><p className="pl-t">{comida.frutas?.length ? 'Otros carbohidratos' : '2 · Elige tu carbohidrato'}</p>
        {comida.carbohidratos.map((o, i) => { const no = s1 && (o.no_semana1 || !o.semana1); const its = s1 && o.semana1 ? o.semana1.items : o.items; const cant = s1 && o.semana1 ? o.semana1.cantidad : o.cantidad; return (
          <button key={i} className="pl-o" disabled={no} onClick={() => onAgregar({ tipo: 'plan', nombre: `${o.nombre}${mitad ? ' (½)' : ''}`, partes: partes(its), extra: { bloque: 'carbohidrato', plan: { carbohidratos: o.carbohidratos, proteina: o.proteina }, nota: o.nota, mitad, semana1: s1 } })}>
            <i className="sem carbo" /><div><strong>{o.nombre}</strong><span>{cant}{mitad ? ' · la mitad' : ''}{no ? ' · no en la semana 1' : ''}{o.nota ? ` · ${o.nota}` : ''}</span></div></button>); })}</>}
      {plan.grasas?.length > 0 && <><p className="pl-t">3 · Grasa <small>{comida.porciones_grasa != null ? `hasta ${comida.porciones_grasa} porciones, según tu proteína` : '1 porción = 5 g de grasa'}</small></p>
        {plan.grasas.map((o, i) => { const no = s1 && o.semana1 === false; return (
          <button key={i} className="pl-o" disabled={no} onClick={() => onAgregar({ tipo: 'plan', nombre: `${o.nombre} · 1 porción de grasa`, partes: partes(o.items), extra: { bloque: 'grasa', porciones: 1 } })}>
            <i className="sem grasa" /><div><strong>{o.nombre}</strong><span>{o.cantidad} · {o.medida}{no ? ' · no en la semana 1' : ''}</span></div><em>1 porc.</em></button>); })}</>}
      {(comida.paso_vegetales || plan.vegetales_libres) && <p className="pl-libre"><b>Vegetales libres:</b> {comida.paso_vegetales || ''} {plan.vegetales_libres ? `(${plan.vegetales_libres})` : ''}</p>}
    </div>
  );
}

function AgregarReceta({ recetas, fichas, onAgregar }) {
  const [porc, setPorc] = useState(1);
  if (!recetas.length) return <div className="vacio"><b>Sin recetas todavía</b>Tu coach te las puede cargar.</div>;
  return (
    <div>
      <div className="chips" style={{ marginBottom: 10 }}>{[0.5, 1, 1.5, 2].map((p) => <button key={p} className={`chip ${porc === p ? 'on' : ''}`} onClick={() => setPorc(p)}>{String(p).replace('.', ',')} {p === 1 ? 'porción' : 'porciones'}</button>)}</div>
      <div className="lista">{recetas.map((r) => { const c = calcReceta(r, fichas); return (
        <button key={r.id} className="item" onClick={() => onAgregar({ receta: r, calc: c, porciones: porc })}>
          <div className="item-t"><strong>{r.nombre}</strong><span>{n0(c.porPorcion.kcal)} kcal por porción · P {n1(c.porPorcion.proteina)} · C {n1(c.porPorcion.carbohidratos)} · G {n1(c.porPorcion.grasa)}</span>
            {r.nota && <em>{r.nota}</em>}{c.ingredientesSinFicha.length > 0 && <em>Sin ficha: {c.ingredientesSinFicha.join(', ')}</em>}</div><Ico n="mas" className="chev" s={18} /></button>); })}</div>
    </div>
  );
}

export function Agregar({ comida, idx, fecha, datos, nutri, token, metaComida, metaDia, onGuardar, onBorrar, onGuardarVarios, onGuardarGuardado, onBorrarGuardado, onCerrar }) {
  const avisar = useAviso();
  const [editarComida, setEditarComida] = useState(null); // null · {} nueva · guardado
  const editorComida = editarComida && <EditorComida inicial={editarComida} nutri={nutri} token={token} onCerrar={() => setEditarComida(null)}
    onGuardar={async (g) => { await onGuardarGuardado(g); setEditarComida(null); avisar(`${g.nombre} guardada en Mis comidas`); }} />;
  const [ajustar, setAjustar] = useState(null);
  const rs = (datos.registros || []).filter((r) => r.fecha === fecha && esComida(r) && Number(r.comida) === idx);
  const totDia = useMemo(() => totalesDia((datos.registros || []).filter((r) => r.fecha === fecha && r.tipo !== 'dia')).nutrientes, [datos.registros, fecha]);
  const quitar = onBorrar ? async (r) => { await onBorrar(r.id); setAjustar(null); avisar(`${r.nombre} quitado de ${comida}`); } : null;
  const panel = <PanelComida comida={comida} rs={rs} mc={metaComida} totDia={totDia} metaDia={metaDia} onAjustar={(r) => setAjustar(r.id)} onQuitar={quitar} />;
  const rAj = ajustar && rs.find((r) => r.id === ajustar);
  const editor = rAj && <AjustarPorcion r={rAj} comidaNombre={comida} ficha={datos.fichas?.[rAj.alimento_id]} otrosComida={rs} metaComida={metaComida} onCerrar={() => setAjustar(null)}
    onQuitar={quitar || (async () => {})} onGuardar={async (n) => { await onGuardar(n); setAjustar(null); avisar(`${n.nombre}: ${cantidadTexto(n) || 'cantidad'} guardada`); }} />;
  const pc = datos.plan?.comidas?.[idx] || datos.plan?.comidas?.find((c) => c.nombre === comida);
  const [tab, setTab] = useState(pc ? 'plan' : datos.recetas?.length ? 'recetas' : 'buscar');
  const semana1 = !!(datos.plan?.semana1 && datos.plan?.emitido && diasEntre(datos.plan.emitido, fecha) < 7 && diasEntre(datos.plan.emitido, fecha) >= 0);
  const guardar = async (r, texto) => { await onGuardar(r); avisar(texto || `${r.nombre} agregado a ${comida}`); };
  if (tab === 'buscar') return <><Buscador nutri={nutri} token={token} titulo={`Agregar a ${comida}`} onCerrar={onCerrar} pie={panel}
    onElegir={async (f, g) => { await guardar(registroDe({ fecha, comida: idx, tipo: 'alimento', nombre: f.nombre, partes: [{ alimento_id: f.id, nombre: f.nombre, gramos: g }], fichas: { [f.id]: f } }), `${f.nombre} (${n0(g)} g) agregado a ${comida}`); }} />{editor}</>;
  return (<>
    <Hoja titulo={`Agregar a ${comida}`} onCerrar={onCerrar}>
      <div className="seg" style={{ marginBottom: 12 }}>
        {datos.plan && <button className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>Mi plan</button>}
        <button className={tab === 'recetas' ? 'on' : ''} onClick={() => setTab('recetas')}>Recetas</button>
        {onGuardarVarios && <button className={tab === 'guardadas' ? 'on' : ''} onClick={() => setTab('guardadas')}>Mis comidas</button>}
        <button onClick={() => setTab('buscar')}>Buscar</button>
      </div>
      {tab === 'guardadas' && <AgregarGuardada idx={idx} fecha={fecha} datos={datos} onBorrarGuardado={onBorrarGuardado}
        onCrear={onGuardarGuardado ? () => setEditarComida({ comida: idx, nombre: comida }) : null} onEditar={onGuardarGuardado ? setEditarComida : null}
        onUsar={async (items, nombre) => { await onGuardarVarios(replicar(items, fecha, idx)); avisar(`${nombre} agregada a ${comida}`); onCerrar(); }} />}
      {tab === 'plan' && <AgregarPlan comida={pc} plan={datos.plan} semana1Ini={semana1} onAgregar={({ tipo, nombre, partes, extra, fija, factor = 1 }) => guardar(fija ? registroFijo({ fecha, comida: idx, nombre, opcion: fija, factor }) : registroDe({ fecha, comida: idx, tipo, nombre, partes, fichas: datos.fichas, extra }))} />}
      {tab === 'recetas' && <AgregarReceta recetas={datos.recetas || []} fichas={datos.fichas} onAgregar={({ receta: r, calc, porciones }) => {
        const nutr = {}; Object.entries(calc.porPorcion).forEach(([k, v]) => { nutr[k] = v * porciones; });
        return guardar({ id: uuid(), fecha, comida: idx, tipo: 'receta', nombre: r.nombre, receta_id: r.id, cantidad: porciones, gramos: calc.gramosPorPorcion * porciones, nutrientes: nutr,
          desconocidos: [...calc.desconocidos, ...(calc.ingredientesSinFicha.length ? ['kcal'] : [])], detalle: { porciones, ingredientes: r.ingredientes, sin_ficha: calc.ingredientesSinFicha } });
      }} />}
      {panel}
    </Hoja>
    {editor}{editorComida}</>
  );
}

// micronutrientes con meta (los que puso el coach) + fibra y azúcares
function Micros({ objetivos, tot }) {
  const micros = objetivos?.micros || [];
  const lista = micros.length ? micros : [{ codigo: 'fibra_total', meta: null }, { codigo: 'azucares_totales', meta: null, tipo: 'max' }, { codigo: 'grasa_saturada', meta: null, tipo: 'max' }];
  return (
    <details className="micros"><summary>Micronutrientes y más <Ico n="abajo" s={16} /></summary>
      {lista.map((m) => { const n = POR_CODIGO.get(m.codigo); if (!n) return null; const val = tot.nutrientes[m.codigo] ?? (m.codigo === 'fibra_total' ? tot.nutrientes.fibra : m.codigo === 'azucares_totales' ? tot.nutrientes.azucares : undefined);
        return <BarraMeta key={m.codigo} etiqueta={`${n.nombre}${m.tipo === 'max' ? ' (máx.)' : ''}`} valor={val} meta={Number(m.meta) || null} unidad={n.unidad} max={m.tipo === 'max'} faltan={tot.faltan[m.codigo] || 0} />; })}
      <p className="ayuda" style={{ margin: '8px 0 0' }}>Los totales solo suman lo que cada ficha trae. Si a un alimento le falta el dato, se avisa: no se cuenta como cero.</p>
    </details>
  );
}

export default function Diario({ datos, fecha, setFecha, nutri, token, soloLectura, onGuardar, onBorrar, onGuardarVarios, onGuardarGuardado, onBorrarGuardado, pendientes = 0 }) {
  const avisar = useAviso();
  const [agregar, setAgregar] = useState(null); const [ver, setVer] = useState(null); const [sal, setSal] = useState(false); const [salG, setSalG] = useState('1');
  const [guardarComo, setGuardarComo] = useState(null); const [repetir, setRepetir] = useState(false); const [borrarG, setBorrarG] = useState(null);
  const [misComidas, setMisComidas] = useState(false); const [editarComida, setEditarComida] = useState(null);
  const adelante = diasEntre(hoy(), fecha); // > 0: un día que todavía no llega (se está planificando)
  const puedeGuardar = !soloLectura && !!onGuardarGuardado;
  const [elegirTipo, setElegirTipo] = useState(false);
  const regs = useMemo(() => (datos.registros || []).filter((r) => r.fecha === fecha), [datos.registros, fecha]);
  const verR = ver ? regs.find((r) => r.id === ver) : null;
  // metas de ESTE día: base, semana 1 del plan o el tipo de día (entreno, descanso…)
  const obj = useMemo(() => objetivosDelDia(datos.objetivos || {}, fecha, { plan: datos.plan, registros: regs }), [datos.objetivos, datos.plan, fecha, regs]);
  const comidas = nombresComidas(obj);
  const tot = useMemo(() => totalesDia(regs.filter((r) => r.tipo !== 'dia')), [regs]);
  const semana1 = obj.semana1Activa;
  const meta = (k) => obj[k] || null;
  async function ponerTipo(id) {
    setElegirTipo(false); if (obj.registroTipo) await onBorrar(obj.registroTipo.id);
    const t = obj.tipos.find((x) => x.id === id); const porSemana = tipoDelDia({ dias_tipo: obj.tipos }, fecha, []).tipo;
    if ((porSemana?.id || 'base') === id) { avisar(`${nombreDia(fecha)}: ${t ? t.nombre : 'objetivos de siempre'}`); return; } // vuelve a lo de su día de la semana
    await onGuardar({ id: uuid(), fecha, comida: 0, tipo: 'dia', nombre: t ? t.nombre : 'Objetivos de siempre', nutrientes: {}, desconocidos: [], detalle: { perfil: id } });
    avisar(`${nombreDia(fecha)}: ${t ? t.nombre.toLowerCase() : 'objetivos de siempre'}`);
  }
  const faltan = (k) => tot.faltan[k] || 0;
  const salExtra = regs.filter((r) => r.tipo === 'sal').reduce((t, r) => t + (Number(r.gramos) || 0), 0);
  const agua = (ml) => onGuardar({ id: uuid(), fecha, comida: 0, tipo: 'agua', nombre: 'Agua', ml, nutrientes: {}, desconocidos: [], detalle: {} });
  return (
    <div>
      <div className="dia-nav">
        <button className="ico-b" onClick={() => setFecha(moverDia(fecha, -1))} aria-label="Día anterior"><Ico n="atras" /></button>
        <div><b>{nombreDia(fecha)}</b><span>{fCorta(fecha)}</span></div>
        <button className="ico-b" onClick={() => setFecha(moverDia(fecha, 1))} disabled={adelante >= DIAS_PLAN} aria-label="Día siguiente"><Ico n="chev" /></button>
      </div>
      {adelante !== 0 && <div className="dia-plan">
        {adelante > 0 && <span className="pill oro">Planificando · {adelante === 1 ? 'mañana' : `en ${adelante} días`}</span>}
        <button className="btn chico fant" onClick={() => setFecha(hoy())}>Volver a hoy</button></div>}
      {adelante > 0 && !soloLectura && <p className="ayuda" style={{ textAlign: 'center', marginTop: 0 }}>Anota desde ya lo que vas a comer ese día: cuando llegue, ya está listo. Puedes cambiarlo o quitarlo cuando quieras.</p>}
      {semana1 && <p className="pill oro" style={{ margin: '0 auto 10px', display: 'table' }}>Semana 1 · {n0(semana1.kcal)} kcal</p>}
      {obj.tipos.length > 0 && <button className={`tipo-dia ${obj.tipo ? 'on' : ''}`} disabled={soloLectura} onClick={() => setElegirTipo(true)}>
        <span>{obj.tipo ? obj.tipo.nombre : 'Objetivos de siempre'}{obj.elegido ? ' · elegido' : ''}</span><b className="num">{n0(obj.kcal)} kcal</b>{!soloLectura && <Ico n="abajo" s={16} />}</button>}
      <section className="cont">
        <Anillo valor={tot.nutrientes.kcal || 0} meta={meta('kcal')} />
        <div className="cont-m">
          <BarraMeta etiqueta="Proteína" valor={tot.nutrientes.proteina} meta={meta('proteina')} clase="p" faltan={faltan('proteina')} />
          <BarraMeta etiqueta="Carbohidratos" valor={tot.nutrientes.carbohidratos} meta={meta('carbohidratos')} clase="c" faltan={faltan('carbohidratos')} />
          <BarraMeta etiqueta="Grasa" valor={tot.nutrientes.grasa} meta={meta('grasa')} clase="g" faltan={faltan('grasa')} />
        </div>
      </section>
      {faltan('kcal') > 0 && <p className="ayuda" style={{ textAlign: 'center' }}>{faltan('kcal')} {faltan('kcal') === 1 ? 'alimento no trae' : 'alimentos no traen'} calorías en su ficha.</p>}
      <div className="agua-sal">
        <div className="agua"><div><Ico n="agua" s={20} /><b className="num">{n0(tot.agua_ml)}</b><small>{obj.agua_ml ? ` / ${n0(obj.agua_ml)} ml` : ' ml'}</small></div>
          <div className="agua-b"><i style={{ width: `${obj.agua_ml ? Math.min(100, (tot.agua_ml / obj.agua_ml) * 100) : 0}%` }} /></div>
          {!soloLectura && <div className="fila-btn"><button className="btn chico" onClick={() => agua(250)}>+250 ml</button><button className="btn chico" onClick={() => agua(500)}>+500 ml</button>
            {regs.some((r) => r.tipo === 'agua') && <button className="btn chico fant" onClick={() => { const u = [...regs].reverse().find((r) => r.tipo === 'agua'); if (u) onBorrar(u.id); }}>Deshacer</button>}</div>}</div>
        <div className={`sal ${obj.sal_g && (tot.nutrientes.sal || 0) > obj.sal_g ? 'pasa' : ''}`}><span>Sal</span><b className="num">{nCant(tot.nutrientes.sal || 0)}<small>{obj.sal_g ? ` / ${String(obj.sal_g).replace('.', ',')} g máx.` : ' g'}</small></b>
          {faltan('sal') > 0 && <small>sin dato en {faltan('sal')}</small>}
          {salExtra > 0 && <small>{nCant(salExtra)} g añadida a mano</small>}
          {!soloLectura && <div className="fila-btn"><button className="btn chico" onClick={() => setSal(true)}>+ Sal añadida</button>
            {salExtra > 0 && <button className="btn chico fant" onClick={() => { const u = [...regs].reverse().find((r) => r.tipo === 'sal'); if (u) onBorrar(u.id); }}>Deshacer</button>}</div>}</div>
      </div>
      <Micros objetivos={obj} tot={tot} />
      {comidas.map((c, i) => {
        const rs = regs.filter((r) => esComida(r) && Number(r.comida) === i); const s = sumar(rs);
        const mc = Array.isArray(obj.comidas) ? obj.comidas[i] : null; // ya viene ajustada a la semana 1 o al tipo de día
        const porc = rs.find((r) => r.detalle?.bloque === 'proteina' && r.detalle.porciones_quedan != null)?.detalle.porciones_quedan;
        const usadas = rs.reduce((t, r) => t + (r.detalle?.bloque === 'grasa' ? Number(r.detalle.porciones || 1) : 0), 0);
        return (
          <section key={i} className="comida-n">
            <div className="comida-cab"><h3>{c}</h3><span className="num">{n0(s.nutrientes.kcal || 0)}{mc?.kcal ? ` / ${n0(mc.kcal)}` : ''} kcal</span></div>
            {(rs.length > 0 || mc?.proteina) && <p className="comida-m">P {n1(s.nutrientes.proteina || 0)}{mc?.proteina ? `/${mc.proteina}` : ''} · C {n1(s.nutrientes.carbohidratos || 0)}{mc?.carbohidratos ? `/${mc.carbohidratos}` : ''} · G {n1(s.nutrientes.grasa || 0)}{mc?.grasa ? `/${mc.grasa}` : ''}
              {porc != null && <b className={usadas > porc ? 'alerta' : ''}> · grasa: {Math.max(0, porc - usadas)} de {porc} porc.</b>}</p>}
            {rs.map((r) => <div key={r.id} className={`reg ${r._pendiente ? 'pend' : ''}`}>
              <button className="reg-t" onClick={() => setVer(r.id)}><strong>{r.nombre}</strong><span>{cantidadTexto(r) ? <b className="reg-q">{cantidadTexto(r)}</b> : null}{cantidadTexto(r) ? ' · ' : ''}{n0(r.nutrientes?.kcal)} kcal · P {n1(r.nutrientes?.proteina)} · C {n1(r.nutrientes?.carbohidratos)} · G {n1(r.nutrientes?.grasa)}{(r.desconocidos || []).includes('kcal') ? ' · sin dato de kcal' : ''}{r._pendiente ? ' · sin enviar' : ''}</span></button>
              {!soloLectura && <button className="ico-b" onClick={() => setVer(r.id)} aria-label={`Ajustar porción de ${r.nombre}`}><Ico n="lapiz" s={16} /></button>}
              {!soloLectura && <button className="ico-b" onClick={() => onBorrar(r.id)} aria-label={`Quitar ${r.nombre}`}><Ico n="cerrar" s={16} /></button>}</div>)}
            {!soloLectura && <div className="comida-acc"><button className="btn chico comida-add" onClick={() => setAgregar({ c, i })}><Ico n="mas" s={16} />Agregar</button>
              {puedeGuardar && rs.length > 0 && <button className="btn chico comida-guardar" onClick={() => setGuardarComo({ tipo: 'comida', comida: i, items: rs.map(aItem), nombre: `${c}: ${nombresItems(rs, 2)}`.slice(0, 80) })}><Ico n="bajar" s={16} />Guardar comida</button>}</div>}
          </section>);
      })}
      {puedeGuardar && <section className="dia-g">
        <div><b>Repetir o guardar</b><span>Para no anotar todo otra vez cuando comes igual: comidas completas o el día entero.</span></div>
        <div className="fila-btn"><button className="btn chico" onClick={() => setMisComidas(true)}><Ico n="comida" s={16} />Mis comidas{(datos.guardados || []).filter((g) => g.tipo === 'comida').length ? ` · ${(datos.guardados || []).filter((g) => g.tipo === 'comida').length}` : ''}</button><button className="btn chico" onClick={() => setRepetir(true)}><Ico n="duplicar" s={16} />Repetir un día</button>
          <button className="btn chico" disabled={!regs.some(esComida)} onClick={() => setGuardarComo({ tipo: 'dia', comida: null, items: regs.filter(esComida).map(aItem), nombre: `Día ${fCorta(fecha)}` })}><Ico n="bajar" s={16} />Guardar este día</button></div>
      </section>}
            {pendientes > 0 && <p className="aviso"><Ico n="nube" s={20} /><span>{pendientes} {pendientes === 1 ? 'registro' : 'registros'} esperando señal. <b>Se envían solos.</b></span></p>}
      {agregar && <Agregar comida={agregar.c} idx={agregar.i} fecha={fecha} datos={datos} nutri={nutri} token={token} onCerrar={() => setAgregar(null)} onGuardar={async (r) => { await onGuardar(r); }} onBorrar={onBorrar}
        metaComida={Array.isArray(obj.comidas) ? obj.comidas[agregar.i] : null} metaDia={obj}
        onGuardarVarios={puedeGuardar ? onGuardarVarios : null} onGuardarGuardado={puedeGuardar ? onGuardarGuardado : null} onBorrarGuardado={setBorrarG} />}
      {misComidas && <MisComidas datos={datos} onCerrar={() => setMisComidas(false)} onCrear={() => setEditarComida({})} onEditar={setEditarComida} onBorrar={setBorrarG} />}
      {editarComida && <EditorComida inicial={editarComida} nutri={nutri} token={token} onCerrar={() => setEditarComida(null)}
        onGuardar={async (g) => { await onGuardarGuardado(g); setEditarComida(null); avisar(`${g.nombre} guardada en Mis comidas`); }} />}
      {guardarComo && <GuardarComo tipo={guardarComo.tipo} items={guardarComo.items} nombreIni={guardarComo.nombre} onCerrar={() => setGuardarComo(null)}
        onGuardar={async (nombre) => { await onGuardarGuardado({ id: uuid(), tipo: guardarComo.tipo, comida: guardarComo.comida, nombre, items: guardarComo.items }); avisar(guardarComo.tipo === 'dia' ? 'Día guardado: lo encuentras en "Repetir un día"' : 'Comida guardada: la encuentras en Mis comidas'); }} />}
      {repetir && <RepetirDia fecha={fecha} datos={datos} nComidas={comidas.length} onCerrar={() => setRepetir(false)} onBorrarGuardado={setBorrarG}
        onUsar={async (items, nombre) => { await onGuardarVarios(replicar(items, fecha, null, comidas.length)); setRepetir(false); avisar(`${items.length} ${items.length === 1 ? 'alimento agregado' : 'alimentos agregados'} (${nombre})`); }} />}
      {elegirTipo && <Hoja titulo={`¿Qué día es ${nombreDia(fecha).toLowerCase()}?`} onCerrar={() => setElegirTipo(false)}>
        <p className="muted" style={{ marginTop: -6, marginBottom: 12 }}>Tu coach puso objetivos distintos según el día. Si hoy entrenaste o descansaste fuera de lo previsto, cámbialo aquí y tus metas se ajustan.</p>
        <div className="tipos">{[{ id: 'base', nombre: 'Objetivos de siempre', kcal: datos.objetivos?.kcal, dias: [] }, ...obj.tipos].map((t) => { const actual = (obj.tipo?.id || 'base') === t.id;
          const dias = DIAS_SEMANA.filter(([d]) => (t.dias || []).includes(d)).map(([, , n]) => n.slice(0, 3).toLowerCase()).join(', ');
          return <button key={t.id} className={`tipo ${actual ? 'on' : ''}`} onClick={() => ponerTipo(t.id)}><b>{actual ? <Ico n="check" s={18} /> : ''}</b><div><strong>{t.nombre}</strong>
            <span>{t.kcal ? `${n0(t.kcal)} kcal` : ''}{t.proteina ? ` · P ${n0(t.proteina)}` : ''}{t.carbohidratos ? ` · C ${n0(t.carbohidratos)}` : ''}{t.grasa ? ` · G ${n0(t.grasa)}` : ''}{dias ? ` · ${dias}` : ''}</span></div></button>; })}</div>
      </Hoja>}
      {borrarG && <Confirmar titulo={`¿Borrar “${borrarG.nombre}”?`} texto="Solo se borra el guardado. Lo que ya anotaste con él se queda." si="Borrar" peligro onNo={() => setBorrarG(null)} onSi={async () => { const g = borrarG; setBorrarG(null); await onBorrarGuardado(g.id); avisar('Guardado borrado'); }} />}
      {sal && <Hoja titulo="Sal añadida" onCerrar={() => setSal(false)} acciones={<><button className="btn" onClick={() => setSal(false)}>Cancelar</button><button className="btn oro" disabled={!(Number(salG.replace(',', '.')) > 0)} onClick={async () => { const g = Number(salG.replace(',', '.')); await onGuardar({ id: uuid(), fecha, comida: 0, tipo: 'sal', nombre: `Sal añadida ${String(g).replace('.', ',')} g`, gramos: g, ...salAnadida(g), detalle: {} }); setSal(false); avisar('Sal anotada'); }}>Anotar</button></>}>
        <p className="muted" style={{ marginBottom: 10 }}>La sal que le echas a la comida, aparte de la que ya traen los alimentos. 1 cucharadita rasa ≈ 5 g.</p>
        <div className="chips" style={{ marginBottom: 10 }}>{['0.5', '1', '2', '3', '5'].map((v) => <button key={v} className={`chip ${salG === v ? 'on' : ''}`} onClick={() => setSalG(v)}>{v.replace('.', ',')} g</button>)}</div>
        <input className="in num" inputMode="decimal" value={salG} onChange={(e) => setSalG(e.target.value)} aria-label="Gramos de sal" />
      </Hoja>}
      {verR && (soloLectura ? <Hoja titulo={verR.nombre} onCerrar={() => setVer(null)}>
        <p className="muted" style={{ marginTop: -6 }}>{comidas[verR.comida] || ''} · {fCorta(verR.fecha)}{verR.gramos ? ` · ${n0(verR.gramos)} g` : ''}</p>
        <div className="ficha-tot"><div><b className="num">{n0(verR.nutrientes?.kcal)}</b><span>kcal</span></div><div><b className="num">{n1(verR.nutrientes?.proteina)}</b><span>proteína</span></div><div><b className="num">{n1(verR.nutrientes?.carbohidratos)}</b><span>carbos</span></div><div><b className="num">{n1(verR.nutrientes?.grasa)}</b><span>grasa</span></div></div>
        <DetalleRegistro r={verR} />
      </Hoja>
      : <AjustarPorcion key={verR.id} r={verR} comidaNombre={comidas[verR.comida] || ''} ficha={datos.fichas?.[verR.alimento_id]} otrosComida={regs.filter((x) => esComida(x) && Number(x.comida) === Number(verR.comida))}
          metaComida={Array.isArray(obj.comidas) ? obj.comidas[verR.comida] : null} onCerrar={() => setVer(null)}
          onQuitar={async (r) => { await onBorrar(r.id); setVer(null); avisar(`${r.nombre} quitado`); }}
          onGuardar={async (n) => { await onGuardar(n); setVer(null); avisar(`${n.nombre}: ${cantidadTexto(n) || 'cantidad'} guardada`); }} />)}
    </div>
  );
}
