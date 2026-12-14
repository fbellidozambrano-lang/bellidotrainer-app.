import { hoy } from './util.js';

// Un borrador es el entreno que quedó abierto en el teléfono. Si se abrió un día y no se hizo nada, o se dejó
// a medias hace horas, no puede revivir días después con su fecha y su hora de inicio viejas
// (así llegaban sesiones con la fecha de la semana pasada y 600 minutos).
export const HORAS_BORRADOR = 6;
export const seriesBorrador = (g) => Object.values(g?.reg || {}).reduce((t, f) => t + (f || []).filter((x) => x.hecha || x.tocada).length, 0);

// 'nada' (no hay), 'seguir' (se retoma solo), 'descartar' (se tira sin preguntar) o 'preguntar' (tiene series y es viejo)
export function estadoBorrador(g, ahora = Date.now(), hoyISO = hoy()) {
  if (!g?.reg) return 'nada';
  const viejo = ahora - (g.t || g.inicio || 0) > HORAS_BORRADOR * 3600e3;
  if (!seriesBorrador(g)) return viejo || (g.fecha && g.fecha !== hoyISO) ? 'descartar' : 'seguir';
  return viejo ? 'preguntar' : 'seguir';
}
