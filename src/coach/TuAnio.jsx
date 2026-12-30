import React, { useMemo, useState } from 'react';
import { Barra, Ico, ir, useAviso } from '../ui/kit.jsx';
import Wrapped from '../shared/Wrapped.jsx';
import { calcularWrapped, anioWrapped, MINIMO_ENTRENOS } from '../lib/wrapped.js';
import { primerNombre, abrirWa } from '../lib/util.js';
import { enlaceAtleta } from './CoachApp.jsx';

const N = (v, d = 0) => Number(v || 0).toLocaleString('es-VE', { maximumFractionDigits: d });

// "Tu año" del asesorado, visto por el coach: vista previa y el interruptor para que le aparezca en su app
export default function TuAnio({ a, sesiones, acc }) {
  const avisar = useAviso();
  const anio = anioWrapped(); const nom = primerNombre(a.nombre);
  const w = useMemo(() => calcularWrapped(sesiones, anio), [sesiones, anio]);
  const [ver, setVer] = useState(false); const [ocupado, setOcupado] = useState(false);
  const visible = Number(a.datos?.wrapped) === anio;
  const enAnio = sesiones.filter((s) => String(s.fecha).startsWith(`${anio}-`)).length;
  async function cambiar(on) {
    setOcupado(true);
    try {
      const datos = { ...(a.datos || {}) }; if (on) datos.wrapped = anio; else delete datos.wrapped;
      await acc.guardarAsesorado({ ...a, datos });
      avisar(on ? `Listo: ${nom} ya ve su ${anio} en la app` : `Su ${anio} quedó oculto`);
    } catch { /* el aviso ya salió */ } finally { setOcupado(false); }
  }
  const avisarWa = () => abrirWa(a.datos?.tel, `${nom}, ¡tu ${anio} en BELLIDO TRAINER ya está listo! 🏆\nEntrenos, kilos, récords y tu perfil del año. Ábrelo en tu app:\n${enlaceAtleta(a)}`);
  return (
    <div className="pantalla">
      <Barra volver={{ fn: () => ir('a', a.id), texto: nom }} titulo={`Su ${anio}`} />
      {!w ? <div className="tarj" style={{ marginTop: 16 }}>
        <p className="tele-t">Todavía no</p>
        <h2 style={{ margin: '4px 0 6px' }}>{enAnio ? `${enAnio} ${enAnio === 1 ? 'entreno' : 'entrenos'} en ${anio}` : `Sin entrenos en ${anio}`}</h2>
        <p className="ayuda" style={{ margin: 0 }}>El resumen del año se arma con al menos {MINIMO_ENTRENOS} entrenos registrados en la app.</p>
      </div> : <>
        <p className="ayuda" style={{ marginTop: 12 }}>Recuento de lo registrado en la app desde su primer entreno anotado ({w.primero.split('-').reverse().slice(0, 2).join('/')}). Así lo va a ver en su app, como historias.</p>
        <div className="kpis">
          <div className="kpi"><b className="num">{N(w.entrenos)}</b><span>entrenos</span></div>
          <div className="kpi"><b className="num">{w.kg >= 10000 ? N(w.kg / 1000, 1) : N(w.kg)}</b><span>{w.kg >= 10000 ? 'toneladas' : 'kg movidos'}</span></div>
          <div className="kpi"><b className="num">{N(w.rachaMax)}</b><span>semanas seguidas</span></div>
        </div>
        <div className="lista" style={{ marginTop: 12 }}>
          {w.ejercicioTop && <div className="item"><div className="item-t"><strong>{w.ejercicioTop.nombre}</strong><span>Ejercicio del año · {w.ejercicioTop.series} series</span></div></div>}
          {w.progreso[0] && <div className="item"><div className="item-t"><strong>{w.progreso[0].nombre} +{w.progreso[0].pct} %</strong><span>Donde más creció (fuerza estimada)</span></div></div>}
          <div className="item"><div className="item-t"><strong>{N(w.records)} récords personales</strong><span>{w.pesada ? `La serie más pesada: ${N(w.pesada.peso, 1)} kg × ${w.pesada.reps} en ${w.pesada.nombre}` : 'Contra todo lo registrado antes'}</span></div></div>
          <div className="item"><div className="item-t"><strong>{w.perfil.titulo}</strong><span>{w.perfil.motivo}</span></div></div>
        </div>
        <button className="btn full" style={{ marginTop: 14 }} onClick={() => setVer(true)}><Ico n="play" s={18} />Ver la presentación</button>
        <div className={`tarj tuanio-estado ${visible ? 'on' : ''}`} style={{ marginTop: 14 }}>
          <strong>{visible ? `${nom} ya lo ve en su app` : `${nom} todavía no lo ve`}</strong>
          <span className="ayuda" style={{ margin: 0 }}>{visible ? 'Le aparece arriba en su inicio. Se actualiza solo con cada entreno nuevo del año.' : 'Cuando lo actives, le aparece arriba en su inicio.'}</span>
          {visible ? <div className="fila-btn">
            <button className="btn wa" onClick={avisarWa}><Ico n="wa" s={18} />Avisarle</button>
            <button className="btn" disabled={ocupado} onClick={() => cambiar(false)}>Ocultar</button>
          </div> : <button className="btn oro full" disabled={ocupado} onClick={() => cambiar(true)}>Mostrar a {nom}</button>}
        </div>
      </>}
      {ver && w && <Wrapped w={w} nombre={a.nombre} onCerrar={() => setVer(false)} arriba={<span className="wr-prev">Vista previa</span>} />}
    </div>
  );
}
