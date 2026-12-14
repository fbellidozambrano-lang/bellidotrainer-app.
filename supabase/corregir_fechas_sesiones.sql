-- =====================================================================
-- Corregir sesiones que llegaron con la fecha de un entreno viejo (v9.32)
--
-- Qué pasó: si el asesorado abría un día y salía sin enviar, ese entreno quedaba guardado en su teléfono.
-- Días después, al entrenar ese mismo día de la rutina, la app retomaba el borrador viejo y la sesión
-- llegaba con la fecha de aquel día y 600 minutos (el tope). El coach no la veía en el día real.
--
-- Cómo se reconoce: no es importada (Hevy), marca 600 minutos y llegó a la base un día posterior a su fecha.
-- La fecha correcta es el día (hora de Venezuela) en que llegó.
--
-- Uso: en Supabase → SQL Editor. Corre primero solo el PASO 1 (seleccionado). Si la lista se ve bien, corre solo el PASO 2.
-- =====================================================================

-- PASO 1 · revisar (no cambia nada)
select a.nombre                                        as asesorado,
       s.dia,
       s.origen,
       s.fecha                                         as fecha_guardada,
       (s.creado at time zone 'America/Caracas')::date as fecha_real,
       s.minutos
from public.sesiones s
join public.asesorados a on a.id = s.asesorado_id
where s.origen <> 'importado'
  and s.minutos >= 600
  and (s.creado at time zone 'America/Caracas')::date > s.fecha
order by a.nombre, s.creado;

-- PASO 2 · corregir: pon la fecha real y deja los minutos sin dato (no se pueden saber).
-- Al correrlo, abajo aparece la lista de las sesiones que cambió. Si sale vacía, no cambió ninguna.
update public.sesiones s
   set fecha = (s.creado at time zone 'America/Caracas')::date,
       minutos = null
 where s.origen <> 'importado'
   and s.minutos >= 600
   and (s.creado at time zone 'America/Caracas')::date > s.fecha
returning (select a.nombre from public.asesorados a where a.id = s.asesorado_id) as asesorado,
          s.dia, s.fecha as fecha_corregida, s.origen;
