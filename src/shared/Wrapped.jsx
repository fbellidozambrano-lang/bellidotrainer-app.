import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ico } from '../ui/kit.jsx';
import { Contador } from './Cockpit.jsx';
import { analogia } from '../lib/analogias.js';
import { MESES } from '../lib/wrapped.js';
import logo from '../assets/logo.png';

// "Tu año": historias a pantalla completa (toca a la derecha para avanzar, a la izquierda para volver,
// mantén apretado para pausar). Cada lámina sale solo si hay datos reales para ella.
const IMGS = import.meta.glob('../assets/analogias/*.svg', { eager: true, query: '?url', import: 'default' });
const imgDe = (slug) => IMGS[`../assets/analogias/${slug}.svg`];
const N = (v, d = 0) => Number(v || 0).toLocaleString('es-VE', { maximumFractionDigits: d });
const MS = 7000;
const quieto = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const kgTexto = (kg) => (kg >= 10000 ? `${N(kg / 1000, 1)} toneladas` : `${N(kg)} kg`);

function laminas(w, nom) {
  const L = [];
  L.push({ id: 'intro', tono: 't1', c: <>
    <p className="wr-tele">Tu {w.anio} en BELLIDO TRAINER</p>
    <h1 className="wr-gigante">{nom},<br />este fue<br />tu año</h1>
    <p className="wr-txt">Este es el recuento de todo lo que registraste en la app, desde tu primer entreno anotado el <b>{fechaBonita(w.primero)}</b>.</p>
    {w.primero > `${w.anio}-01-15` && <p className="wr-nota">Si entrenaste antes de empezar a usar la app, eso no está aquí, pero también cuenta: este es solo el tramo que quedó registrado.</p>}</> });
  L.push({ id: 'entrenos', tono: 't2', c: <>
    <p className="wr-tele">Te presentaste</p>
    <div className="wr-num"><Contador valor={w.entrenos} formato={(x) => N(x)} ms={1400} /></div>
    <p className="wr-big">veces a entrenar</p>
    <div className="wr-chips"><span><b>{N(w.series)}</b> series</span>{w.reps > 0 && <span><b>{N(w.reps)}</b> repeticiones</span>}{w.horas > 0 && <span><b>{N(w.horas)}</b> horas</span>}</div></> });
  if (w.kg > 0) {
    const a = analogia(w.kg, `año${w.anio}`); const img = a && imgDe(a.img);
    L.push({ id: 'kg', tono: 't3', c: <>
      <p className="wr-tele">Entre todas tus series moviste</p>
      <div className="wr-num"><Contador valor={w.kg >= 10000 ? w.kg / 1000 : w.kg} formato={(x) => N(x, w.kg >= 10000 ? 1 : 0)} ms={1600} /></div>
      <p className="wr-big">{w.kg >= 10000 ? 'toneladas' : 'kilos'}</p>
      {a && <><p className="wr-txt">{a.texto[0].toUpperCase() + a.texto.slice(1)}.</p>
        {img && <div className="wr-analogia">{Array.from({ length: Math.min(a.n, 12) }).map((_, i) => <img key={i} src={img} alt="" style={{ animationDelay: `${0.5 + i * 0.12}s` }} />)}</div>}</>}</> });
  }
  L.push({ id: 'constancia', tono: 't4', c: <>
    <p className="wr-tele">Tu racha más larga</p>
    <div className="wr-num"><Contador valor={w.rachaMax} formato={(x) => N(x)} ms={1000} /></div>
    <p className="wr-big">{w.rachaMax === 1 ? 'semana' : 'semanas seguidas'}</p>
    <div className="wr-meses" aria-label="Entrenos por mes">{w.meses.map((n, i) => (
      <div key={i} className={MESES[i] === w.mes.nombre ? 'top' : ''}><i style={{ height: `${Math.max(4, (n / Math.max(1, w.mes.n)) * 100)}%`, animationDelay: `${0.3 + i * 0.05}s` }} /><span>{MESES[i][0].toUpperCase()}</span></div>))}</div>
    <p className="wr-txt"><b>{cap(w.mes.nombre)}</b> fue tu mes: {w.mes.n} entrenos. En total, {w.semanasActivas} semanas con al menos uno.</p></> });
  if (w.dia.pct >= 20) L.push({ id: 'dia', tono: 't5', c: <>
    <p className="wr-tele">Tu día favorito</p>
    <h1 className="wr-gigante">Los<br />{w.dia.nombre}</h1>
    <p className="wr-txt">{w.dia.pct} % de tus entrenos fueron un {w.dia.nombre}. Ese día ya sabías a dónde ibas.</p></> });
  if (w.ejercicioTop) L.push({ id: 'ejercicio', tono: 't6', c: <>
    <p className="wr-tele">Tu ejercicio del año</p>
    <h1 className="wr-gigante wr-ej">{w.ejercicioTop.nombre}</h1>
    <p className="wr-txt">{N(w.ejercicioTop.series)} series en {w.ejercicioTop.sesiones} entrenos.</p>
    {w.top.length > 1 && <ol className="wr-top">{w.top.map((e, i) => <li key={e.nombre} style={{ animationDelay: `${0.4 + i * 0.15}s` }}><span className="num">{i + 1}</span><b>{e.nombre}</b><small className="num">{e.series} series</small></li>)}</ol>}</> });
  if (w.progreso.length) { const p = w.progreso[0]; L.push({ id: 'progreso', tono: 't7', c: <>
    <p className="wr-tele">Donde más creciste</p>
    <h1 className="wr-gigante wr-ej">{p.nombre}</h1>
    <div className="wr-num wr-oro">+<Contador valor={p.pct} formato={(x) => N(x)} ms={1200} />%</div>
    <p className="wr-txt">de fuerza estimada: empezaste el año con <b>{N(p.desde.peso, 1)} kg × {p.desde.reps}</b> y llegaste a <b>{N(p.hasta.peso, 1)} kg × {p.hasta.reps}</b>.</p>
    {w.progreso.length > 1 && <ul className="wr-lista">{w.progreso.slice(1).map((x) => <li key={x.nombre}><b>{x.nombre}</b><span className="num">+{x.pct} %</span></li>)}</ul>}</> }); }
  if (w.records > 0 || w.pesada) L.push({ id: 'records', tono: 't8', c: <>
    {w.records > 0 ? <><p className="wr-tele">Récords personales</p>
      <div className="wr-num wr-oro"><Contador valor={w.records} formato={(x) => N(x)} ms={1200} /></div>
      <p className="wr-big">{w.records === 1 ? 'vez superaste tu mejor marca' : 'veces superaste tu mejor marca'}</p>
      {w.recordTop && w.recordTop.n > 1 && <p className="wr-txt">{w.recordTop.n} de ellos en {w.recordTop.nombre}.</p>}</> : <p className="wr-tele">Tu serie más pesada</p>}
    {w.pesada && <div className="wr-pesada"><span className="wr-tele">La más pesada del año</span><b className="num">{N(w.pesada.peso, 1)} kg × {w.pesada.reps}</b><span>{w.pesada.nombre}</span></div>}</> });
  if (w.gruposTop.length) L.push({ id: 'grupos', tono: 't9', c: <>
    <p className="wr-tele">Lo que más trabajaste</p>
    <h1 className="wr-gigante wr-ej">{w.gruposTop[0].nombre}</h1>
    <div className="wr-barras">{w.gruposTop.map((g, i) => <div key={g.nombre}><span>{g.nombre}</span><i><em style={{ width: `${g.pct}%`, animationDelay: `${0.3 + i * 0.2}s` }} /></i><b className="num">{g.pct} %</b></div>)}</div>
    <p className="wr-txt">de todas tus series del año.</p></> });
  L.push({ id: 'perfil', tono: 't10', c: <>
    <p className="wr-tele">Tu perfil de entrenamiento {w.anio}</p>
    <h1 className="wr-gigante wr-perfil">{w.perfil.titulo}</h1>
    <p className="wr-txt">{w.perfil.motivo}</p></> });
  return L;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function fechaBonita(f) { const [, m, d] = f.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; }

// imagen 1080 × 1920 para historias de Instagram o WhatsApp
async function imagenResumen(w, nom) {
  const W = 1080, H = 1920; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement); const cond = css.getPropertyValue('--cond').trim() || 'sans-serif'; const mono = css.getPropertyValue('--mono').trim() || 'monospace'; const body = css.getPropertyValue('--body').trim() || 'sans-serif';
  try { await document.fonts?.ready; } catch { /* sin fuentes: usa las del sistema */ }
  g.fillStyle = '#070709'; g.fillRect(0, 0, W, H);
  let r = g.createRadialGradient(W * 0.8, 260, 0, W * 0.8, 260, 900); r.addColorStop(0, 'rgba(245,197,24,.32)'); r.addColorStop(1, 'rgba(245,197,24,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  r = g.createRadialGradient(100, H - 200, 0, 100, H - 200, 800); r.addColorStop(0, 'rgba(16,185,129,.16)'); r.addColorStop(1, 'rgba(16,185,129,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = logo; });
  if (img) { const h = 150, wd = (img.width / img.height) * h; g.drawImage(img, 90, 110, wd, h); }
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `600 34px ${body}`; g.fillText(`MI ${w.anio}`.split('').join(String.fromCharCode(8202)), 90, 360);
  g.fillStyle = '#fff'; { let fz = 130; do { g.font = `800 ${fz}px ${cond}`; fz -= 4; } while (g.measureText(nom.toUpperCase()).width > W - 180 && fz > 60); } g.fillText(nom.toUpperCase(), 86, 480);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 30px ${body}`; g.fillText(`Registrado en la app desde el ${fechaBonita(w.primero)}`, 90, 545);
  const datos = [[N(w.entrenos), 'entrenos'], [w.kg ? kgTexto(w.kg).split(' ')[0] : '—', w.kg >= 10000 ? 'toneladas' : 'kg movidos'], [N(w.rachaMax), 'semanas seguidas'], [N(w.records), 'récords personales']];
  datos.forEach(([v, t], i) => { const x = 90 + (i % 2) * 470, y = 640 + Math.floor(i / 2) * 270;
    g.fillStyle = 'rgba(255,255,255,.06)'; redondo(g, x, y, 430, 230, 36); g.fill(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = i === 3 ? '#F5C518' : '#fff'; g.font = `500 96px ${mono}`; g.fillText(v, x + 36, y + 130); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `500 34px ${body}`; g.fillText(t, x + 36, y + 190); });
  let y = 1240;
  const fila = (tit, val, color = '#fff') => { if (!val) return; g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `600 30px ${body}`; g.fillText(tit.toUpperCase(), 90, y); g.fillStyle = color; const tx = String(val).toUpperCase(); let fz = 64; do { g.font = `800 ${fz}px ${cond}`; fz -= 2; } while (g.measureText(tx).width > W - 180 && fz > 30); g.fillText(tx, 90, y + 72); y += 170; };
  fila('Ejercicio del año', w.ejercicioTop?.nombre);
  fila('Donde más crecí', w.progreso[0] ? `${w.progreso[0].nombre} +${w.progreso[0].pct}%` : '', '#10B981');
  fila('Mi perfil', w.perfil.titulo, '#F5C518');
  g.fillStyle = 'rgba(255,255,255,.45)'; g.font = `500 30px ${body}`; g.fillText('@bellidotrainer', 90, H - 90);
  return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/png'));
}
function redondo(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function Final({ w, nom, onCerrar }) {
  const [estado, setEstado] = useState('');
  const blob = useRef(null);
  useEffect(() => { let vivo = true; imagenResumen(w, nom).then((b) => { if (vivo) blob.current = b; }); return () => { vivo = false; }; }, [w, nom]);
  async function compartir(e) {
    e.stopPropagation(); const b = blob.current || await imagenResumen(w, nom); if (!b) return;
    const f = new File([b], `mi-${w.anio}-bellidotrainer.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: `Mi ${w.anio} en BELLIDO TRAINER` }); setEstado('ok'); return; }
    } catch (x) { if (x?.name === 'AbortError') return; }
    const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); setEstado('bajada');
  }
  return (
    <div className="wr-final">
      <p className="wr-tele">Tu {w.anio}, en una imagen</p>
      <div className="wr-tarjeta">
        <div><b className="num">{N(w.entrenos)}</b><span>entrenos</span></div>
        <div><b className="num">{w.kg ? kgTexto(w.kg).split(' ')[0] : '—'}</b><span>{w.kg >= 10000 ? 'toneladas' : 'kg'}</span></div>
        <div><b className="num">{N(w.rachaMax)}</b><span>semanas seguidas</span></div>
        <div><b className="num wr-oro">{N(w.records)}</b><span>récords</span></div>
      </div>
      <h2 className="wr-perfil-chico">{w.perfil.titulo}</h2>
      <p className="wr-txt">Vamos por un {w.anio + 1} todavía mejor.</p>
      <button className="btn oro xl full" onClick={compartir}><Ico n="compartir" s={20} />Compartir mi {w.anio}</button>
      {estado === 'bajada' && <p className="wr-txt" style={{ fontSize: 14 }}>La imagen quedó en tus descargas.</p>}
      <button className="btn full" style={{ marginTop: 10 }} onClick={(e) => { e.stopPropagation(); onCerrar(); }}>Cerrar</button>
    </div>
  );
}

export default function Wrapped({ w, nombre, onCerrar, arriba = null }) {
  const nom = (nombre || '').split(' ')[0] || 'Tu año';
  const L = useMemo(() => [...laminas(w, nom), { id: 'final', tono: 't1', final: true }], [w, nom]);
  const [i, setI] = useState(0); const [pausa, setPausa] = useState(false);
  const t0 = useRef(0); const resto = useRef(MS); const [k, setK] = useState(0);
  const ir = useCallback((n) => { setI((x) => Math.max(0, Math.min(L.length - 1, x + n))); resto.current = MS; setK((v) => v + 1); }, [L.length]);
  useEffect(() => {
    if (pausa || L[i].final || quieto()) return undefined;
    t0.current = performance.now(); const id = setTimeout(() => ir(1), resto.current);
    return () => { clearTimeout(id); resto.current = Math.max(400, resto.current - (performance.now() - t0.current)); };
  }, [i, pausa, k, L, ir]);
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'ArrowRight') ir(1); else if (e.key === 'ArrowLeft') ir(-1); else if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = ''; };
  }, [ir, onCerrar]);
  const toque = (e) => { if (L[i].final) return; const r = e.currentTarget.getBoundingClientRect(); ir(e.clientX - r.left < r.width * 0.3 ? -1 : 1); };
  const lam = L[i];
  return (
    <div className={`wr ${lam.tono}`} role="dialog" aria-label={`Tu ${w.anio}`}>
      <div className="wr-barras-top">{L.map((x, j) => <i key={x.id}><em className={j < i ? 'lleno' : j === i && !lam.final ? (pausa ? 'corre pausa' : 'corre') : ''} key={j === i ? `${i}-${k}` : j} style={{ animationDuration: `${MS}ms` }} /></i>)}</div>
      <div className="wr-cab">{arriba}<button className="wr-x" aria-label="Cerrar" onClick={onCerrar}><Ico n="cerrar" s={22} /></button></div>
      <div className="wr-escena" onClick={toque} onPointerDown={() => setPausa(true)} onPointerUp={() => setPausa(false)} onPointerLeave={() => setPausa(false)}>
        <div className="wr-lamina" key={lam.id}>{lam.final ? <Final w={w} nom={nom} onCerrar={onCerrar} /> : lam.c}</div>
      </div>
      {!lam.final && <div className="wr-pie"><button aria-label="Anterior" onClick={() => ir(-1)} disabled={!i}><Ico n="atras" s={20} /></button><span className="num">{i + 1} / {L.length}</span><button aria-label="Siguiente" onClick={() => ir(1)}><Ico n="chev" s={20} /></button></div>}
    </div>
  );
}
