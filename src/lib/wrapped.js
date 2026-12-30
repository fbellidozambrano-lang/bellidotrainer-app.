// "Tu año en BELLIDO TRAINER": lo más destacado de un asesorado en un año, calculado solo con sus sesiones.
// Todo lo que se muestra sale de datos reales; lo que no hay, no aparece (nunca se inventa ni se pone en cero).
import { nSeg, e1rm, cargasDe, volSerie, lunesDe, aFecha, fechaLocal, hoy } from './util.js';
import { claveEj } from './nombres.js';

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MINIMO_ENTRENOS = 4;

// En enero y febrero todavía se celebra el año que terminó
export function anioWrapped(hoyISO = hoy()) { const [y, m] = hoyISO.split('-').map(Number); return m <= 2 ? y - 1 : y; }

const mejorE1 = (series) => series.reduce((m, x) => cargasDe(x).reduce((mm, c) => { const e = e1rm(c.peso, c.reps); return e > mm.e1 ? { e1: e, peso: c.peso, reps: Math.round(c.reps) } : mm; }, m), { e1: 0, peso: 0, reps: 0 });

function rachaMaxima(lunes) {
  const l = [...new Set(lunes)].sort(); let max = 0, n = 0, prev = null;
  l.forEach((x) => { if (prev) { const d = aFecha(prev); d.setDate(d.getDate() + 7); n = fechaLocal(d) === x ? n + 1 : 1; } else n = 1; max = Math.max(max, n); prev = x; });
  return max;
}

export function perfilDe(w) {
  const c = w.constancia; const reps = w.repsPromedio;
  if (c != null && c >= 0.85) return { id: 'constancia', titulo: 'Constancia de acero', motivo: c >= 0.995 ? `No fallaste ni una semana desde que arrancaste: ${w.semanasActivas} de ${w.semanasActivas}.` : `Entrenaste ${Math.round(c * 10)} de cada 10 semanas desde que arrancaste.` };
  if (w.records >= 15) return { id: 'records', titulo: 'Modo récord', motivo: `Rompiste ${w.records} récords personales este año.` };
  if (reps && reps <= 7) return { id: 'fuerza', titulo: 'Fuerza pura', motivo: `Tu promedio fue de ${reps.toLocaleString('es-VE', { maximumFractionDigits: 1 })} repeticiones por serie: pesado y con intención.` };
  if (reps && reps >= 12) return { id: 'volumen', titulo: 'Volumen sin miedo', motivo: `Tu promedio fue de ${reps.toLocaleString('es-VE', { maximumFractionDigits: 1 })} repeticiones por serie.` };
  if (w.rachaMax >= 6) return { id: 'racha', titulo: 'Racha imparable', motivo: `Llegaste a ${w.rachaMax} semanas seguidas sin fallar.` };
  return { id: 'base', titulo: 'Construyendo tu mejor versión', motivo: `${w.entrenos} entrenos que ya son parte de tu historia.` };
}

export function calcularWrapped(sesiones = [], anio = anioWrapped(), hoyISO = hoy()) {
  const pre = `${anio}-`;
  const todas = [...sesiones].filter((s) => s?.fecha).sort((a, b) => (a.fecha === b.fecha ? String(a.creado || '').localeCompare(String(b.creado || '')) : a.fecha < b.fecha ? -1 : 1));
  const del = todas.filter((s) => String(s.fecha).startsWith(pre));
  if (del.length < MINIMO_ENTRENOS) return null;

  let series = 0, reps = 0, conReps = 0, kg = 0;
  const meses = Array(12).fill(0), dias = Array(7).fill(0), grupos = new Map(), ejs = new Map();
  del.forEach((s) => {
    meses[aFecha(s.fecha).getMonth()]++; dias[aFecha(s.fecha).getDay()]++;
    (s.series || []).forEach((x) => {
      series++; kg += volSerie(x);
      const r = nSeg(x.reps); if (r > 0) { reps += r; conReps++; }
      if (x.grupo) grupos.set(x.grupo, (grupos.get(x.grupo) || 0) + 1);
      const k = claveEj(x.ejercicio) || x.ejercicio; if (!k) return;
      const e = ejs.get(k) || { nombre: x.ejercicio, series: 0, sesiones: new Set() };
      e.nombre = x.ejercicio; e.series++; e.sesiones.add(s.id || s.fecha + s.dia); ejs.set(k, e);
    });
  });

  // minutos: solo si la mayoría de los entrenos los tiene (los que quedaron sin dato no se cuentan como cero)
  const conMin = del.filter((s) => nSeg(s.minutos) > 0 && nSeg(s.minutos) < 600);
  const horas = conMin.length >= del.length * 0.6 ? Math.round(conMin.reduce((t, s) => t + nSeg(s.minutos), 0) / 60) : null;

  const lunes = del.map((s) => lunesDe(s.fecha));
  const semanasActivas = new Set(lunes).size;
  const fin = hoyISO < `${anio}-12-31` ? hoyISO : `${anio}-12-31`;
  const semanasPosibles = Math.max(1, Math.round((aFecha(lunesDe(fin)) - aFecha(lunesDe(del[0].fecha))) / (7 * 864e5)) + 1);

  // récords personales: cada vez que un ejercicio superó su mejor 1RM estimado de antes (contando años anteriores)
  const mejorHasta = new Map(); let records = 0; const recordsEj = new Map();
  todas.forEach((s) => {
    const porEj = new Map();
    (s.series || []).forEach((x) => { const k = claveEj(x.ejercicio) || x.ejercicio; if (!k) return; porEj.set(k, [...(porEj.get(k) || []), x]); });
    porEj.forEach((ss, k) => {
      const m = mejorE1(ss); if (!(m.e1 > 0)) return;
      const antes = mejorHasta.get(k);
      if (antes != null && m.e1 > antes + 0.01 && String(s.fecha).startsWith(pre)) { records++; recordsEj.set(k, (recordsEj.get(k) || 0) + 1); }
      if (antes == null || m.e1 > antes) mejorHasta.set(k, m.e1);
    });
  });

  // mayor progreso del año: primer entreno del año de ese ejercicio contra su mejor marca del año
  const progreso = [];
  ejs.forEach((e, k) => {
    const ses = del.filter((s) => (s.series || []).some((x) => (claveEj(x.ejercicio) || x.ejercicio) === k));
    if (ses.length < 3) return;
    const deSesion = (s) => mejorE1((s.series || []).filter((x) => (claveEj(x.ejercicio) || x.ejercicio) === k));
    const ini = deSesion(ses[0]); if (!(ini.e1 > 0)) return;
    const mejor = ses.slice(1).map(deSesion).reduce((m, x) => (x.e1 > m.e1 ? x : m), { e1: 0 });
    const pct = (mejor.e1 / ini.e1 - 1) * 100;
    if (pct >= 3) progreso.push({ nombre: e.nombre, pct: Math.round(pct), desde: ini, hasta: mejor });
  });
  progreso.sort((a, b) => b.pct - a.pct);

  // la serie más pesada del año
  let pesada = null;
  del.forEach((s) => (s.series || []).forEach((x) => { const p = nSeg(x.peso), r = Math.round(nSeg(x.reps)); if (p > 0 && r > 0 && (!pesada || p > pesada.peso || (p === pesada.peso && r > pesada.reps))) pesada = { peso: p, reps: r, nombre: x.ejercicio, fecha: s.fecha }; }));

  const top = [...ejs.values()].sort((a, b) => b.series - a.series || b.sesiones.size - a.sesiones.size).slice(0, 5).map((e) => ({ nombre: e.nombre, series: e.series, sesiones: e.sesiones.size }));
  const totalG = [...grupos.values()].reduce((t, n) => t + n, 0);
  const gruposTop = [...grupos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([nombre, n]) => ({ nombre, series: n, pct: Math.round((n / totalG) * 100) }));
  const iMes = meses.indexOf(Math.max(...meses)); const iDia = dias.indexOf(Math.max(...dias));

  const w = {
    anio, entrenos: del.length, series, reps: Math.round(reps), kg: Math.round(kg), horas,
    primero: del[0].fecha, ultimo: del[del.length - 1].fecha,
    semanasActivas, rachaMax: rachaMaxima(lunes), constancia: semanasPosibles >= 8 ? Math.min(1, semanasActivas / semanasPosibles) : null,
    mes: { nombre: MESES[iMes], n: meses[iMes] }, meses,
    dia: { nombre: DIAS_SEMANA[iDia], n: dias[iDia], pct: Math.round((dias[iDia] / del.length) * 100) },
    ejercicioTop: top[0] || null, top, gruposTop, progreso: progreso.slice(0, 3), pesada,
    records, recordTop: [...recordsEj.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ nombre: ejs.get(k)?.nombre || k, n }))[0] || null,
    repsPromedio: conReps ? reps / conReps : null,
  };
  w.perfil = perfilDe(w);
  return w;
}
