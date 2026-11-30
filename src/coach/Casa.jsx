// Rutina en casa del asesorado: se arma sola con los grupos de cada día, y el coach puede cambiarla
// (cambiar, agregar, quitar u ordenar ejercicios). La suya queda guardada en el día del programa (dia.casa).
import React, { useState } from 'react';
import { Hoja, Ico, Confirmar, useAviso } from '../ui/kit.jsx';
import { HojaEjercicio } from './Editor.jsx';
import { diaCasa, NOMBRES_CASA } from '../data/casa.js';
import { resumenEj, textoSugerencia, uuid, nDias } from '../lib/util.js';

// editar la rutina en casa de un día
function EditarDiaCasa({ programa, dia, biblioteca, onGuardar, onCerrar }) {
  const avisar = useAviso();
  const base = diaCasa(dia);
  const [ejs, setEjs] = useState(() => base.ejercicios.map((e) => ({ ...e, id: e.id?.startsWith('casa-') ? uuid() : e.id })));
  const [hoja, setHoja] = useState(null); // { e, nuevo }
  const [cambio, setCambio] = useState(false); const [ocupado, setOcupado] = useState(false); const [volver, setVolver] = useState(false);
  const poner = (xs) => { setEjs(xs); setCambio(true); };
  const mover = (i, d) => { const j = i + d; if (j < 0 || j >= ejs.length) return; const xs = [...ejs]; [xs[i], xs[j]] = [xs[j], xs[i]]; poner(xs); };
  const sugerencias = [...new Set([...NOMBRES_CASA, ...biblioteca.map((b) => b.nombre)])].sort();
  const guardar = async (casa) => { setOcupado(true); try { await onGuardar(casa); } finally { setOcupado(false); } };
  return (
    <>
      <Hoja titulo={`${dia.nombre} en casa`} onCerrar={onCerrar}
        acciones={<><button className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn oro" disabled={!cambio || !ejs.length || ocupado} onClick={() => guardar(ejs)}>{ocupado ? 'Guardando…' : 'Guardar'}</button></>}>
        <p className="muted" style={{ marginTop: -6, marginBottom: 10 }}>
          {cambio ? 'Con tus cambios: toca Guardar para que le llegue.' : base.personalizada ? 'Esta es la versión que armaste tú.' : 'Esta es la versión automática.'} Toca un ejercicio para cambiarlo (nombre, series, reps o tiempo, descanso, con qué cargarlo y cómo hacerlo).{programa ? ` · ${programa}` : ''}
        </p>
        <div className="lista">
          {ejs.map((e, i) => <div key={e.id} className="casa-ej">
            <button className="item-t casa-ej-t" onClick={() => setHoja({ e, nuevo: false })}><strong>{i + 1}. {e.ejercicio}</strong>
              <span>{e.grupo ? `${e.grupo} · ` : ''}{resumenEj(e)}{e.pesoSugerido || e.repsSugeridas ? ` · ${textoSugerencia(e)}` : ''}</span></button>
            <div className="casa-ej-acc">
              <button className="ico-b" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${e.ejercicio}`}><Ico n="arriba" s={15} /></button>
              <button className="ico-b" disabled={i === ejs.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar ${e.ejercicio}`}><Ico n="abajo" s={15} /></button>
              <button className="ico-b" onClick={() => poner(ejs.filter((x) => x.id !== e.id))} aria-label={`Quitar ${e.ejercicio}`}><Ico n="cerrar" s={15} /></button>
            </div>
          </div>)}
        </div>
        {!ejs.length && <p className="aviso"><span>Agrega al menos un ejercicio.</span></p>}
        <button className="btn full" style={{ marginTop: 10 }} onClick={() => setHoja({ e: { series: 3, repMin: 10, repMax: 15, rpe: 9, descanso: 60, esquema: 'recto' }, nuevo: true })}><Ico n="mas" s={18} />Agregar ejercicio</button>
        {base.personalizada && <button className="btn fant full" style={{ marginTop: 8 }} onClick={() => setVolver(true)}>Volver a la versión automática</button>}
      </Hoja>
      {hoja && <HojaEjercicio inicial={hoja.e} esNuevo={hoja.nuevo} sugerencias={sugerencias} biblioteca={biblioteca} onCerrar={() => setHoja(null)}
        onBorrar={hoja.nuevo ? null : () => { poner(ejs.filter((x) => x.id !== hoja.e.id)); setHoja(null); }}
        onGuardar={(e) => { poner(hoja.nuevo ? [...ejs, { ...e, id: uuid() }] : ejs.map((x) => (x.id === hoja.e.id ? { ...e, id: x.id } : x))); setHoja(null); avisar(hoja.nuevo ? `${e.ejercicio} agregado` : `${e.ejercicio} cambiado`); }} />}
      {volver && <Confirmar titulo="¿Volver a la versión automática?" texto="Se borran tus cambios de este día y la rutina en casa se vuelve a armar sola con los grupos musculares del día." si="Volver a la automática"
        onNo={() => setVolver(false)} onSi={async () => { setVolver(false); await guardar(null); }} />}
    </>
  );
}

// la hoja "Rutina en casa" de la ficha del asesorado
export function RutinaCasa({ programas, biblioteca = [], onGuardarPrograma, onCerrar }) {
  const avisar = useAviso();
  const [editar, setEditar] = useState(null); // { p, d }
  const ps = programas.filter((p) => nDias(p));
  return (
    <>
      <Hoja titulo="Rutina en casa" onCerrar={onCerrar}>
        <p className="muted" style={{ marginTop: -6, marginBottom: 12 }}>Se arma sola con los grupos musculares de cada día de su rutina: un ejercicio casero por grupo, con botellas, mochila, silla o escalón. <b>Puedes cambiarla</b>: toca Editar en el día. No necesita código.</p>
        {ps.map((p) => <div key={p.id} style={{ marginBottom: 12 }}>
          {ps.length > 1 && <p className="etq" style={{ marginBottom: 6 }}>{p.nombre}</p>}
          {p.dias.map((d) => { const dc = diaCasa(d); return <div key={d.id} className="tarj" style={{ marginBottom: 8 }}>
            <div className="casa-cab"><div><strong style={{ fontWeight: 600 }}>{dc.base}</strong> <span className="etq">· ~{dc.minutos} min{dc.personalizada ? ' · la tuya' : ''}</span></div>
              <button className="btn chico" onClick={() => setEditar({ p, d })} aria-label={`Editar rutina en casa de ${d.nombre}`}><Ico n="lapiz" s={15} />Editar</button></div>
            {dc.ejercicios.map((e) => <p key={e.id} style={{ fontSize: 14.5, padding: '5px 0', borderTop: '1px solid var(--line)', marginTop: 6 }}>{e.ejercicio} <span className="muted">· {resumenEj(e)}{e.pesoSugerido || e.repsSugeridas ? ` · ${textoSugerencia(e)}` : ''}</span></p>)}
          </div>; })}
        </div>)}
      </Hoja>
      {editar && <EditarDiaCasa programa={ps.length > 1 ? editar.p.nombre : ''} dia={editar.d} biblioteca={biblioteca} onCerrar={() => setEditar(null)}
        onGuardar={async (casa) => {
          const { p, d } = editar;
          const dias = p.dias.map((x) => { if (x.id !== d.id) return x; const resto = { ...x }; delete resto.casa; return casa ? { ...resto, casa } : resto; });
          await onGuardarPrograma({ ...p, dias }); setEditar(null);
          avisar(casa ? `${d.nombre} en casa: guardada` : `${d.nombre} en casa vuelve a armarse sola`);
        }} />}
    </>
  );
}
