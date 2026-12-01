// Inicio del asesorado tipo bento: tarjeta héroe con el próximo día y micro-visuales con datos reales.
// Si falta un dato no se dibuja (nunca se inventa ni se muestra como cero).
import React from 'react';
import { Ico, ir } from '../ui/kit.jsx';
import { colorGrupo, hoy, lunesDe, aFecha, fechaLocal, nDias, volumen } from '../lib/util.js';
import { mismoNombre } from '../lib/nombres.js';
import { totalesDia } from '../lib/nutricion/calculo.js';
import { objetivosDelDia } from '../lib/nutricion/objetivos.js';

const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const fmt = (n) => Math.round(n).toLocaleString('es-VE');
const lunesAtras = (n) => { const d = aFecha(lunesDe(hoy())); d.setDate(d.getDate() - 7 * n); return fechaLocal(d); };

// el próximo día: sigue al último que entrenó en ese programa (o el primero)
export function proximoDia(ps, ses) {
  const conDias = ps.filter((p) => nDias(p)); if (!conDias.length) return null;
  const ult = ses.find((s) => s.origen !== 'casa' && conDias.some((p) => p.id === s.programaId));
  const p = (ult && conDias.find((x) => x.id === ult.programaId)) || conDias[0];
  const i = ult ? p.dias.findIndex((d) => mismoNombre(d.nombre, ult.dia)) : -1;
  const k = i >= 0 ? (i + 1) % p.dias.length : 0; const dia = p.dias[k];
  const desde = lunesDe(hoy());
  const hechos = new Set(ses.filter((s) => s.programaId === p.id && s.fecha >= desde).map((s) => p.dias.findIndex((d) => mismoNombre(d.nombre, s.dia))).filter((x) => x >= 0));
  const grupos = [...new Set(dia.grupos || (dia.ejercicios || []).map((e) => e.grupo))].filter(Boolean);
  return { p, dia, k, hechos, grupos };
}

export function HeroDia({ ps, ses, libre }) {
  const x = proximoDia(ps, ses);
  if (!x) return <div className="hero-dia vacio-h"><span className="tlm">Próximo entreno</span><strong>Tu coach está armando tu programa</strong></div>;
  const { p, dia, k, hechos, grupos } = x;
  return (
    <button className="hero-dia" onClick={() => (libre ? ir('e', p.id, dia.id) : ir('rutinas'))} aria-label={`Próximo entreno: ${dia.nombre}. ${libre ? 'Entrenar' : 'Ingresar código'}`}>
      <div className="hero-top"><span className="tlm">Próximo · día {k + 1} de {p.dias.length}</span><span className="tlm">{p.nombre}</span></div>
      <div className="hero-c">
        <div className="hero-t">
          <strong>{dia.nombre}</strong>
          {grupos.length > 0 && <div className="hero-g">{grupos.slice(0, 4).map((g) => <span key={g}><i style={{ background: colorGrupo(g), boxShadow: `0 0 8px ${colorGrupo(g)}` }} />{g}</span>)}{grupos.length > 4 && <span>+{grupos.length - 4}</span>}</div>}
        </div>
        <span className={`hero-cta ${libre ? '' : 'cerrado'}`}><Ico n={libre ? 'play' : 'candado'} s={20} /></span>
      </div>
      <div className="hero-ciclo" aria-label={`Esta semana: ${hechos.size} de ${p.dias.length} días`}>
        {p.dias.map((d, i) => <i key={d.id} className={`${hechos.has(i) ? 'on' : ''} ${i === k ? 'toca' : ''}`} />)}
        <span className="tlm">{hechos.size}/{p.dias.length} esta semana · {libre ? 'Entrenar' : 'Ingresar código'}</span>
      </div>
    </button>
  );
}

// volumen por semana (últimas 8): línea de tendencia
export function Sparkline({ ses }) {
  const sem = Array.from({ length: 8 }, (_, i) => lunesAtras(7 - i));
  const vol = sem.map((l, i) => { const fin = sem[i + 1] || '9999'; return ses.filter((s) => s.fecha >= l && s.fecha < fin).reduce((t, s) => t + volumen(s), 0); });
  if (vol.filter((v) => v > 0).length < 2) return null;
  const max = Math.max(...vol); const W = 120, H = 34;
  const pts = vol.map((v, i) => [(i / 7) * W, H - 3 - (v / max) * (H - 8)]);
  const d = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <div className="micro">
      <svg viewBox={`0 0 ${W} ${H}`} className="spark" aria-hidden="true">
        <path d={`${d} L${W} ${H} L0 ${H}Z`} className="spark-a" /><path d={d} className="spark-l" /><circle cx={lx} cy={ly} r="2.6" className="spark-p" />
      </svg>
      <span className="tlm">Volumen · 8 semanas{vol[7] > 0 ? ` · ${fmt(vol[7])} kg` : ''}</span>
    </div>
  );
}

// anillo de kcal de hoy contra la meta (con lo guardado en este teléfono)
export function AnilloHoy({ token }) {
  const c = leer(`bt:nutri:${token}`); if (!c?.objetivos) return null;
  const regs = (c.registros || []).filter((r) => r.fecha === hoy() && r.tipo !== 'dia');
  const obj = objetivosDelDia(c.objetivos, hoy(), { plan: c.plan, registros: regs }); const meta = Number(obj.kcal);
  if (!(meta > 0)) return null;
  const kcal = Number(totalesDia(regs).nutrientes?.kcal) || 0; const f = Math.min(1, kcal / meta); const R = 15, L = 2 * Math.PI * R;
  return (
    <div className="micro micro-anillo">
      <svg viewBox="0 0 36 36" className="anillo-mini" aria-hidden="true"><circle cx="18" cy="18" r={R} className="anillo-f" />
        <circle cx="18" cy="18" r={R} className="anillo-v" style={{ strokeDasharray: `${L * f} ${L}` }} transform="rotate(-90 18 18)" /></svg>
      <span><b className="num">{fmt(kcal)}</b><span className="tlm">de {fmt(meta)} kcal hoy</span></span>
    </div>
  );
}

// racha en casa: semanas (últimas 8) con al menos una sesión en casa
export function RachaCasa({ ses }) {
  const casa = ses.filter((s) => s.origen === 'casa'); if (!casa.length) return null;
  const sem = Array.from({ length: 8 }, (_, i) => lunesAtras(7 - i));
  const on = sem.map((l, i) => { const fin = sem[i + 1] || '9999'; return casa.some((s) => s.fecha >= l && s.fecha < fin); });
  return (
    <div className="micro">
      <div className="racha" aria-hidden="true">{on.map((x, i) => <i key={i} className={x ? 'on' : ''} />)}</div>
      <span className="tlm">{casa.length} {casa.length === 1 ? 'sesión' : 'sesiones'} en casa</span>
    </div>
  );
}
