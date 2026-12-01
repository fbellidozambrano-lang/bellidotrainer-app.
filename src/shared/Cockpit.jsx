// Piezas de la cabina de telemetría (BT Telemetry Cockpit): barra de sobrecarga, contador,
// cápsula de descanso, video compacto y color térmico del RPE.
import React, { useEffect, useRef, useState } from 'react';
import { Ico } from '../ui/kit.jsx';
import { textoPct } from '../lib/progreso.js';

const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// escala térmica del RPE: ≤7,5 frío · 8–8,5 dorado · 9–9,5 naranja · 10 rojo
export function rpeNivel(v) {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!(n > 0)) return '';
  return n >= 10 ? 'rpe-4' : n >= 9 ? 'rpe-3' : n >= 8 ? 'rpe-2' : 'rpe-1';
}

// número que sube hasta su valor (sin animación si el teléfono pide menos movimiento)
export function Contador({ valor, formato = (x) => x, ms = 700 }) {
  const [v, setV] = useState(quieto() ? valor : 0); const desde = useRef(0);
  useEffect(() => {
    if (quieto() || valor == null) { setV(valor); return undefined; }
    const a = desde.current, t0 = performance.now(); let id;
    const paso = (t) => { const k = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - k, 3); setV(a + (valor - a) * e); if (k < 1) id = requestAnimationFrame(paso); else desde.current = valor; };
    id = requestAnimationFrame(paso); return () => cancelAnimationFrame(id);
  }, [valor, ms]);
  return <>{formato(v)}</>;
}

// barra de sobrecarga: la marca del centro es la sesión anterior; se llena a la derecha si sube
// (esmeralda, o dorado si pasa su récord) y a la izquierda si baja (solo lo ve el coach)
export function Sobrecarga({ pct, record = false, titulo = 'vs. sesión anterior', detalle, escala = 20 }) {
  const p = Number(pct) || 0; const w = Math.min(50, (Math.abs(p) / escala) * 50);
  const clase = record ? 'record' : p > 0.05 ? 'sube' : p < -0.05 ? 'baja' : 'igual';
  return (
    <div className={`sobre ${clase}`}>
      <div className="sobre-cab">
        <span className="tlm">{record ? <><Ico n="fuego" s={12} /> Récord</> : titulo}</span>
        <b className="num"><Contador valor={p} formato={(x) => textoPct(x, 1).replace(/\s%$/, '')} /><small>%</small></b>
      </div>
      <div className="sobre-pista" aria-hidden="true">
        <i className="sobre-lleno" style={p >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }} />
        <i className="sobre-marca" />
      </div>
      <div className="sobre-pie"><span className="tlm">−{escala} %</span><span className="tlm">Sesión anterior</span><span className="tlm">+{escala} %</span></div>
      {detalle && <p className="sobre-det">{detalle}</p>}
    </div>
  );
}

// descanso: cápsula flotante con el borde que se consume en sentido horario
export function CapsulaDescanso({ restan, total, onSumar, onSaltar }) {
  const f = total > 0 ? Math.max(0, Math.min(1, restan / total)) : 0; const ult = restan > 0 && restan <= 5;
  const mm = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return (
    <div className={`reloj ${ult ? 'ultimos' : ''}`} role="timer" aria-label={`Descanso: faltan ${restan} segundos`}>
      <svg className="reloj-borde" viewBox="0 0 340 64" aria-hidden="true" preserveAspectRatio="none"><rect x="1" y="1" width="338" height="62" rx="31" ry="31" pathLength="100" vectorEffect="non-scaling-stroke" style={{ strokeDashoffset: -(100 - f * 100) }} /></svg>
      <div className="reloj-t"><span className="tlm">Descanso</span><b className="num">{mm(restan)}<small> / {mm(total)}</small></b></div>
      <button onClick={onSumar}>+30 s</button><button className="saltar" onClick={onSaltar}>Saltar</button>
    </div>
  );
}

// video de técnica: barra compacta; al tocarla abre el reproductor en una ventana limpia
export function VideoCompacto({ id, titulo }) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => { if (!abierto) return undefined; const k = (e) => e.key === 'Escape' && setAbierto(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [abierto]);
  return (
    <>
      <button className="vid-b" onClick={() => setAbierto(true)} aria-label={`Ver técnica de ${titulo}`}>
        <span className="vid-mini" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${id}/mqdefault.jpg)` }}><Ico n="play" s={16} /></span>
        <span className="vid-t"><b>Ver técnica</b><span className="tlm">Video del ejercicio</span></span>
        <Ico n="abajo" s={16} />
      </button>
      {abierto && <div className="vid-velo" onClick={() => setAbierto(false)}>
        <div className="vid-caja" onClick={(e) => e.stopPropagation()}>
          <div className="vid-cab"><span className="tlm">Técnica · {titulo}</span><button className="ico-b" onClick={() => setAbierto(false)} aria-label="Cerrar video"><Ico n="cerrar" s={18} /></button></div>
          <div className="video-9x16"><iframe src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&autoplay=1`} title={titulo}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
        </div>
      </div>}
    </>
  );
}
