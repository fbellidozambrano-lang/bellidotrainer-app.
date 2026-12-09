import React, { useEffect, useState } from 'react';
import { Barra, Hoja, Ico, ir, Placa, useAviso } from '../ui/kit.jsx';
import MarcaSerie from '../shared/MarcaSerie.jsx';
import { Sobrecarga } from '../shared/Cockpit.jsx';
import { HojaEjercicio } from './Editor.jsx';
import { fmt, fCorta, primerNombre, nSeg, hoy, normEj, records, mejorSerie, seriesPrevias, uuid } from '../lib/util.js';
import { progresoEjercicio } from '../lib/progreso.js';
import { mismoNombre } from '../lib/nombres.js';
import { baseDe, conEsquema } from '../lib/esquemas.js';
import { aplicarAjustes, conCambio, cambioDeEjercicio } from '../lib/vivo.js';

const H4 = 4 * 36e5;
const hora = (t) => new Date(t).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' });
const hace = (t) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 1000)); return s < 60 ? 'hace segundos' : s < 3600 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.floor(s / 3600)} h`; };
export const activos = (vivo) => vivo.filter((v) => v.abierto && !v.usado && Date.now() - Date.parse(v.abierto) < H4);
const deHoy = (t) => t && new Date(t).toDateString() === new Date().toDateString();

// el día del programa que está entrenando (para saber cómo era cada ejercicio antes de ajustarlo)
function diaDe(pr, programas) {
  const p = programas.find((x) => x.id === pr?.programaId); if (!p) return { p: null, d: null };
  return { p, d: p.dias.find((x) => x.id === pr.diaId) || p.dias.find((x) => mismoNombre(x.nombre, pr.dia)) || null };
}

// lo que tenía y lo que lleva hoy en un ejercicio: series de hoy, la vez pasada, marcas y progreso (también cuando baja)
function EjVivo({ e, historial, onAjustar }) {
  const T = e.tipo === 'tiempo'; const hechas = e.series.filter((x) => x.hecha).length;
  const prev = seriesPrevias(historial, e.ejercicio); const rec = records(historial, e.ejercicio); const mejor = T ? null : mejorSerie(historial, e.ejercicio);
  // intensidad: peso de cada serie como % del 1RM estimado de sus entrenos anteriores
  const rm = !T && rec.maxE1 > 0 ? rec.maxE1 : 0;
  const pctDe = (p) => (rm && nSeg(p) > 0 ? Math.round((nSeg(p) / rm) * 100) : null);
  const Pct = ({ p }) => { const v = pctDe(p); return v == null ? null : <em className={`pct-rm ${v >= 95 ? 'p4' : v >= 85 ? 'p3' : v >= 70 ? 'p2' : 'p1'}`}>{v}%</em>; };
  const hoyPct = e.series.filter((x) => x.hecha || nSeg(x.peso) > 0).map((x) => pctDe(x.peso)).filter((x) => x != null);
  const sugPct = pctDe(String(e.carga || '').replace(',', '.').match(/[\d.]+/)?.[0]);
  const filas = e.series.filter((x) => x.aprox !== true && x.hecha);
  const pg = filas.length ? progresoEjercicio(filas, historial, e.ejercicio, T) : null; const hayPg = pg && (pg.vsAntes != null || pg.vsRecord > 0);
  return (
    <div className={`vivo-ej ${hechas && hechas === e.series.length ? 'listo' : ''}`}>
      <div className="vivo-ej-cab">
        <div className="vivo-ej-t"><strong>{e.ejercicio}</strong>{e.ajustado && <em className="ajustado">Ajustado</em>}
          <span>{e.objetivo}{e.carga ? ` · ${e.carga}` : ''} · <b className="num">{hechas}/{e.series.length}</b></span></div>
        {onAjustar && <button className="btn chico vivo-aj" onClick={onAjustar} aria-label={`Ajustar ${e.ejercicio}`}><Ico n="lapiz" s={15} />Ajustar</button>}
      </div>
      <p className="tlm vivo-l">Hoy</p>
      <div className="previa">{e.series.map((x, k) => <span key={k} className={x.hecha ? 'hecha' : 'pend'}><b>{T ? `${fmt(nSeg(x.seg))}s` : fmt(nSeg(x.peso), 1)}</b>{!T && <> × {x.reps || '—'}</>}{x.rpe ? <i> @{x.rpe}</i> : null}{!T && <Pct p={x.peso} />}<MarcaSerie x={x} /></span>)}</div>
      {rm > 0 && hoyPct.length > 0 && <div className="intens">
        <span className="tlm">Intensidad · % de su 1RM ({fmt(rm, 1)} kg)</span>
        <b className="num">{Math.min(...hoyPct) === Math.max(...hoyPct) ? `${hoyPct[0]}` : `${Math.min(...hoyPct)}–${Math.max(...hoyPct)}`}<small>%</small></b>
        {sugPct != null && <span className="intens-s">sugerida {sugPct}%</span>}
        <div className="intens-p" aria-hidden="true"><i style={{ left: `${Math.max(0, Math.min(100, (Math.min(...hoyPct) - 50) * 2))}%`, right: `${100 - Math.max(0, Math.min(100, (Math.max(...hoyPct) - 50) * 2))}%` }} />
          {sugPct != null && <s style={{ left: `${Math.max(0, Math.min(100, (sugPct - 50) * 2))}%` }} />}</div>
        <div className="intens-e"><span>50 %</span><span>70</span><span>85</span><span>100 %</span></div>
      </div>}
      {prev ? <>
        <p className="tlm vivo-l">La vez pasada · {fCorta(prev.fecha)}</p>
        <div className="previa antes">{prev.series.map((x, i) => <span key={i}><b>{x.seg ? `${x.seg}s` : fmt(x.peso, 1)}</b>{!x.seg && <> × {x.reps}</>}{x.rpe ? <i> @{fmt(x.rpe, 1)}</i> : null}{!x.seg && <Pct p={x.peso} />}<MarcaSerie x={x} /></span>)}</div>
      </> : <p className="tlm vivo-l">Primera vez con este ejercicio</p>}
      {T ? (rec.maxSeg > 0 && <div className="marcas"><div><span>Mejor tiempo</span><b className="num">{fmt(rec.maxSeg)}<small> s</small></b></div></div>)
        : mejor && <div className="marcas">
          <div><span>Mejor serie</span><b className="num">{fmt(mejor.peso, 1)}<small> kg</small> × {mejor.reps}</b><em>{fCorta(mejor.fecha)}</em></div>
          <div><span>Mayor peso</span><b className="num">{fmt(rec.maxPeso, 1)}<small> kg</small></b></div>
          <div><span>1RM estimado</span><b className="num">{fmt(rec.maxE1, 1)}<small> kg</small></b></div>
        </div>}
      {hayPg && <div className={`prog-ej vivo-prog ${pg.vsRecord > 0 ? 'record' : pg.vsAntes > 0.05 ? 'sube' : pg.vsAntes < -0.05 ? 'baja' : ''}`}>
        <Sobrecarga pct={pg.vsRecord > 0 ? pg.vsRecord : pg.vsAntes} record={pg.vsRecord > 0} titulo={T ? 'Tiempo vs. sesión anterior' : 'Fuerza vs. sesión anterior'}
          detalle={pg.vsAntes < -0.05 ? 'Bajó frente a la vez pasada · solo lo ves tú' : null} /></div>}
      {e.nota && <p className="guia">“{e.nota}”</p>}
    </div>
  );
}

function Tarjeta({ v, a, abierta, onToggle, historial = [], datos, store, acc, recargar }) {
  const avisar = useAviso();
  const pr = v.progreso; const pct = pr?.total ? Math.round((pr.hechas / pr.total) * 100) : 0;
  const min = Math.round((Date.now() - Date.parse(v.abierto)) / 60000);
  const quieto = v.progresoAt && Date.now() - Date.parse(v.progresoAt) > 20 * 60000;
  const { p, d } = diaDe(pr, datos.programas); const diaHoy = d && aplicarAjustes(d, v.ajustes);
  const [hoja, setHoja] = useState(null); // { id, e, nuevo, hechas }
  const [donde, setDonde] = useState(null); // cambio esperando: ¿solo hoy o también en su rutina?
  const [ocupado, setOcupado] = useState(false);
  const enviados = v.ajustes?.v || 0; const recibidos = pr?.ajustesV || 0;
  const sugerencias = [...new Set([...(datos.biblioteca || []).map((b) => b.nombre), ...datos.programas.flatMap((x) => x.dias.flatMap((y) => (y.ejercicios || []).map((z) => z.ejercicio)))])].sort();
  const puede = !!(pr && diaHoy && pr.ejercicios?.every((e) => e.id));

  async function aplicar({ id, nuevo, quitar, esNuevo, rutina }) {
    setOcupado(true);
    try {
      const baseEj = d.ejercicios.find((x) => x.id === id); const antes = diaHoy.ejercicios.find((x) => x.id === id);
      const hechas = pr.ejercicios.find((x) => x.id === id)?.series.filter((x) => x.hecha).length || 0;
      const norm = (x) => normEj(conEsquema(x, baseDe(a))); let aj; let extra = null;
      // cambió el ejercicio por otro con series ya hechas: lo hecho queda en el anterior y el nuevo sigue con lo que falta
      if (!quitar && !esNuevo && hechas > 0 && cambioDeEjercicio(antes, nuevo)) {
        aj = conCambio(v.ajustes, { base: norm(baseEj || antes), nuevo: { ...norm(antes), series: hechas }, id });
        extra = { ...nuevo, id: uuid(), series: Math.max(1, (Number(nuevo.series) || 1) - hechas) };
        aj = conCambio(aj, { nuevo: extra, id: extra.id, esNuevo: true });
      } else aj = conCambio(v.ajustes, { base: baseEj ? norm(baseEj) : null, nuevo, id, quitar, esNuevo: esNuevo || !baseEj });
      aj.diaId = d.id;
      await store.ajustarVivo(v.id, aj);
      if (rutina) { // también queda en su programa para las próximas veces
        const ejs = (d.ejercicios || []).filter((x) => !(quitar && x.id === id)).map((x) => (x.id === id && !quitar ? { ...x, ...nuevo, id: x.id } : x));
        const conNuevo = esNuevo || (!baseEj && !quitar) ? [...ejs, { ...nuevo, id }] : ejs;
        await acc.guardarPrograma({ ...p, dias: p.dias.map((x) => (x.id === d.id ? { ...x, ejercicios: conNuevo } : x)) });
      }
      avisar(extra ? `Lo hecho queda en ${antes.ejercicio}; sigue con ${nuevo.ejercicio}` : quitar ? 'Ejercicio quitado de su entreno' : esNuevo ? `${nuevo.ejercicio} agregado a su entreno` : `${nuevo.ejercicio} ajustado`);
      recargar();
    } catch (e) { avisar(e.message || 'No se pudo enviar el cambio', 'error'); }
    setOcupado(false); setDonde(null);
  }

  return (
    <div className="vivo">
      <button className="vivo-cab" onClick={onToggle}>
        <Placa nombre={a?.nombre || '?'} oro />
        <div className="item-t"><strong>{a?.nombre || 'Asesorado'}</strong>
          <span>{pr ? `${pr.dia}${pr.programa ? ` · ${pr.programa}` : ''}` : 'Abrió la rutina, todavía no registra series'}</span></div>
        <div className="vivo-dato"><b className="num">{pr ? `${pr.hechas}/${pr.total}` : '—'}</b><span>series</span></div>
      </button>
      <div className="vivo-barra"><i style={{ width: `${pct}%` }} /></div>
      <p className="vivo-pie"><span className={`punto-vivo ${quieto ? 'quieto' : ''}`} />Empezó {hora(v.abierto)} · {min} min{v.progresoAt ? ` · actualizado ${hace(v.progresoAt)}` : ''}</p>
      {pr?.envio?.fallo && <p className="vivo-fallo"><Ico n="nube" s={16} /><span>Tocó <b>Enviar a Coach</b> {hace(pr.envio.at)}, pero la sesión no llegó ({pr.envio.motivo}). Su teléfono la reintenta solo cada 30 s; si dice que el enlace no es válido, mándale el enlace nuevo.</span></p>}
      {abierta && enviados > 0 && <p className={`vivo-sync ${recibidos >= enviados ? 'ok' : ''}`}><Ico n={recibidos >= enviados ? 'check' : 'nube'} s={15} />
        {recibidos >= enviados ? 'Tus cambios ya están en su teléfono' : 'Cambios enviados · le llegan en unos segundos'}</p>}
      {abierta && pr && <div className="vivo-ejs">{pr.ejercicios.map((e, i) => <EjVivo key={e.id || i} e={e} historial={historial}
        onAjustar={puede ? () => { const ej = diaHoy.ejercicios.find((x) => x.id === e.id); if (ej) setHoja({ id: e.id, e: ej, hechas: e.series.filter((x) => x.hecha).length }); } : null} />)}
        {puede ? <button className="btn full vivo-mas" onClick={() => setHoja({ id: uuid(), e: { series: 3, repMin: 8, repMax: 12, rpe: 8, descanso: 90 }, nuevo: true })}><Ico n="mas" s={17} />Agregar ejercicio a su entreno</button>
          : pr && <p className="ayuda" style={{ marginTop: 10 }}>Para ajustar este entreno, {primerNombre(a?.nombre)} tiene que abrir la versión nueva de la app (basta con recargar su enlace).</p>}
      </div>}
      {abierta && <button className="btn chico fant" onClick={() => ir('a', v.asesoradoId)}>Ver ficha de {primerNombre(a?.nombre)}<Ico n="chev" s={16} /></button>}

      {hoja && <HojaEjercicio inicial={hoja.e} esNuevo={!!hoja.nuevo} sugerencias={sugerencias} biblioteca={datos.biblioteca || []} esquemaBase={baseDe(a)} onCerrar={() => setHoja(null)}
        onBorrar={hoja.nuevo || hoja.hechas ? null : () => { setDonde({ id: hoja.id, nuevo: hoja.e, quitar: true }); setHoja(null); }}
        onGuardar={(e) => { setDonde({ id: hoja.id, nuevo: { ...e, id: hoja.id }, esNuevo: !!hoja.nuevo }); setHoja(null); }} />}
      {donde && <Hoja titulo={donde.quitar ? `¿Quitar ${donde.nuevo.ejercicio}?` : '¿Dónde va el cambio?'} onCerrar={() => setDonde(null)}>
        <p className="muted" style={{ marginTop: -6, marginBottom: 14 }}>{primerNombre(a?.nombre)} lo ve en su teléfono en unos segundos, sin perder lo que ya anotó.{donde.quitar ? '' : ' Las series que ya hizo o escribió quedan igual; las demás toman los valores nuevos.'}</p>
        <div className="donde">
          <button className="btn full" disabled={ocupado} onClick={() => aplicar({ ...donde, rutina: false })}><Ico n="reloj" s={18} />Solo en este entreno</button>
          <button className="btn oro full" disabled={ocupado} onClick={() => aplicar({ ...donde, rutina: true })}><Ico n="check" s={18} />{ocupado ? 'Enviando…' : 'En este entreno y en su rutina'}</button>
        </div>
      </Hoja>}
    </div>
  );
}

export default function EnVivo({ datos, vivo, recargar, store, acc }) {
  const [abiertas, setAbiertas] = useState({}); const [, tick] = useState(0);
  useEffect(() => { recargar(); const i = setInterval(() => { recargar(); tick((x) => x + 1); }, 15000); return () => clearInterval(i); }, []); // eslint-disable-line
  const ases = (id) => datos.asesorados.find((x) => x.id === id);
  const ahora = activos(vivo);
  const terminaron = vivo.filter((v) => v.usado && deHoy(v.usado));
  const hoySes = datos.sesiones.filter((s) => s.origen === 'asesorado');
  return (
    <div className="pantalla">
      <Barra volver={{ fn: () => ir(), texto: 'Equipo' }} titulo="" borde={false} />
      <section style={{ padding: '4px 0 16px' }}><h1 className="gigante">Entrenando ahora</h1>
        <p className="sub">Lo que van registrando tus asesorados con la rutina abierta. Se actualiza solo. Con <b>Ajustar</b> cambias el ejercicio, las series, la carga o la nota y le llega a su teléfono al momento.</p></section>
      {ahora.length ? ahora.map((v) => <Tarjeta key={v.id} v={v} a={ases(v.asesoradoId)} datos={datos} store={store} acc={acc} recargar={recargar}
        historial={datos.sesiones.filter((s) => s.asesoradoId === v.asesoradoId && s.fecha < hoy())} abierta={abiertas[v.id] ?? ahora.length === 1} onToggle={() => setAbiertas((x) => ({ ...x, [v.id]: !(x[v.id] ?? ahora.length === 1) }))} />)
        : <div className="vacio"><b>Nadie entrenando en este momento</b>Cuando un asesorado abra su rutina con el código, aparece aquí con cada serie que registre.</div>}
      {terminaron.length > 0 && <>
        <div className="sec"><h2>Terminaron hoy</h2><span>{terminaron.length}</span></div>
        <div className="lista">{terminaron.map((v) => { const a = ases(v.asesoradoId); const s = hoySes.filter((x) => x.asesoradoId === v.asesoradoId).sort((x, y) => String(y.creado || '').localeCompare(String(x.creado || '')))[0];
          return <button key={v.id} className="item" onClick={() => ir('a', v.asesoradoId, 'metricas')}><Placa nombre={a?.nombre || '?'} />
            <div className="item-t"><strong>{a?.nombre}</strong><span>{v.progreso?.dia || s?.dia || 'Entreno'} · envió a las {hora(v.usado)}{s ? ` · ${(s.series || []).length} series` : ''}</span></div><Ico n="chev" className="chev" s={18} /></button>; })}</div>
      </>}
    </div>
  );
}
