// Ajustes en vivo: el coach cambia el entreno abierto de un asesorado (ejercicio, series, carga sugerida…)
// y el teléfono del asesorado los aplica sin perder lo que ya anotó.
//
// Forma de los ajustes (permisos.ajustes):
//   { v: número de versión, ejercicios: { [id]: { ...campos que cambian } }, nuevos: [ejercicio…], quitar: [id…] }
// Es un estado completo (no una lista de pasos): aplicarlo dos veces da lo mismo.

// lo que el coach puede cambiar de un ejercicio (todo lo que ve el asesorado en su tarjeta)
export const CAMPOS_VIVO = ['ejercicio', 'grupo', 'tipo', 'series', 'repMin', 'repMax', 'segundos', 'rpe', 'descanso', 'pesoSugerido', 'repsSugeridas', 'nota', 'video', 'esquema', 'esq', 'unilateral', 'bibId'];

const limpio = (e) => Object.fromEntries(CAMPOS_VIVO.filter((k) => e?.[k] !== undefined).map((k) => [k, e[k]]));
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// el día tal como lo ve el asesorado con los ajustes del coach
export function aplicarAjustes(dia, ajustes) {
  if (!dia || !ajustes) return dia;
  const quitar = new Set(ajustes.quitar || []); const cambios = ajustes.ejercicios || {};
  const ids = new Set((dia.ejercicios || []).map((e) => e.id));
  const ejercicios = [...(dia.ejercicios || []), ...(ajustes.nuevos || []).filter((e) => !ids.has(e.id))]
    .filter((e) => !quitar.has(e.id))
    .map((e) => (cambios[e.id] ? { ...e, ...cambios[e.id], ajustado: true } : ids.has(e.id) ? e : { ...e, ajustado: true }));
  return { ...dia, ejercicios };
}

// solo lo que cambió respecto del ejercicio original (para no mandar el ejercicio entero)
export function diferencia(base, nuevo) {
  const a = limpio(base), b = limpio(nuevo); const o = {};
  CAMPOS_VIVO.forEach((k) => { if (!igual(a[k], b[k]) && b[k] !== undefined) o[k] = b[k]; });
  return o;
}

// guarda el cambio de un ejercicio en los ajustes (o lo agrega si es nuevo, o lo quita)
export function conCambio(ajustes, { base, nuevo, id, quitar = false, esNuevo = false }) {
  const a = { v: (ajustes?.v || 0) + 1, ejercicios: { ...(ajustes?.ejercicios || {}) }, nuevos: [...(ajustes?.nuevos || [])], quitar: [...(ajustes?.quitar || [])] };
  if (quitar) {
    if (a.nuevos.some((e) => e.id === id)) a.nuevos = a.nuevos.filter((e) => e.id !== id); else if (!a.quitar.includes(id)) a.quitar.push(id);
    delete a.ejercicios[id];
  } else if (esNuevo || a.nuevos.some((e) => e.id === id)) {
    const e = { ...nuevo, id }; a.nuevos = a.nuevos.some((x) => x.id === id) ? a.nuevos.map((x) => (x.id === id ? e : x)) : [...a.nuevos, e];
  } else {
    const d = diferencia(base, nuevo); if (Object.keys(d).length) a.ejercicios[id] = d; else delete a.ejercicios[id];
  }
  a.at = new Date().toISOString();
  return a;
}

// huella de lo que define las filas de un ejercicio: si cambia, se rearman las que no se tocaron
export const firmaEj = (e) => JSON.stringify(['ejercicio', 'tipo', 'series', 'repMin', 'repMax', 'segundos', 'rpe', 'pesoSugerido', 'repsSugeridas', 'esquema', 'esq', 'unilateral'].map((k) => e?.[k] ?? null));

// junta las filas que ya tenía con las nuevas: lo hecho o escrito a mano se queda; lo demás toma el valor nuevo
export function fusionarFilas(viejas = [], nuevas = []) {
  const quedan = (x) => x && (x.hecha || x.tocada);
  const n = Math.max(nuevas.length, viejas.length); const o = [];
  for (let i = 0; i < n; i++) {
    const v = viejas[i], f = nuevas[i];
    if (quedan(v)) o.push(v); else if (f) o.push(f);
  }
  return o;
}

// cambió el ejercicio por otro (nombre distinto): las filas sin hacer arrancan de cero con su historial
export const cambioDeEjercicio = (antes, despues) => !!antes && !!despues && String(antes.ejercicio || '').trim().toLowerCase() !== String(despues.ejercicio || '').trim().toLowerCase();
