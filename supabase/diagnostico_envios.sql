-- Diagnóstico de sesiones que no llegan (solo LEE: no cambia nada en la base).
-- Pégalo completo en Supabase → SQL Editor → Run y copia la tabla que sale.
-- Cambia 'espinoza' por parte del nombre del asesorado que quieras revisar.
with buscado as (select '%espinoza%'::text as patron),
fichas as (
  select a.*,
    (select count(*) from public.sesiones s where s.asesorado_id = a.id) as n_ses,
    (select count(*) from public.sesiones s where s.asesorado_id = a.id and s.origen = 'asesorado') as n_suyas,
    (select max(s.fecha) from public.sesiones s where s.asesorado_id = a.id) as ultima,
    (select count(*) from public.programas p where p.asesorado_id = a.id) as n_prog
  from public.asesorados a
)
-- 1) la ficha del asesorado buscado (y cualquiera con un nombre parecido)
select 1 as orden, 'ficha' as tipo, f.nombre as asesorado,
  format('archivado: %s · sin código: %s · programas: %s · sesiones: %s (enviadas por él: %s) · última: %s · alta: %s',
         case when f.archivado then 'SÍ' else 'no' end, case when f.sin_codigo then 'sí' else 'no' end,
         f.n_prog, f.n_ses, f.n_suyas, coalesce(f.ultima::text, 'nunca'), f.creado::date) as detalle,
  f.creado as cuando
from fichas f, buscado b where f.nombre ilike b.patron
union all
-- 2) sus códigos y entrenos en vivo de los últimos 30 días
select 2, 'código / entreno', a.nombre,
  format('creado %s · ingresado: %s · enviado: %s · series en vivo: %s/%s · %s',
         to_char(p.creado at time zone 'America/Caracas', 'DD/MM HH24:MI'),
         coalesce(to_char(p.abierto at time zone 'America/Caracas', 'DD/MM HH24:MI'), 'no'),
         coalesce(to_char(p.usado at time zone 'America/Caracas', 'DD/MM HH24:MI'), 'NO'),
         coalesce(p.progreso ->> 'hechas', '-'), coalesce(p.progreso ->> 'total', '-'),
         coalesce('falló el envío: ' || (p.progreso -> 'envio' ->> 'motivo'), 'sin error reportado')),
  p.creado
from public.permisos p join public.asesorados a on a.id = p.asesorado_id, buscado b
where a.nombre ilike b.patron and p.creado > now() - interval '30 days'
union all
-- 3) TODOS los asesorados: entrenaron en vivo pero la sesión nunca llegó (últimos 30 días)
select 3, 'entrenó y no llegó', a.nombre,
  format('abrió %s · %s/%s series registradas en vivo · enviado: %s · %s',
         to_char(p.abierto at time zone 'America/Caracas', 'DD/MM HH24:MI'),
         coalesce(p.progreso ->> 'hechas', '0'), coalesce(p.progreso ->> 'total', '?'),
         coalesce(to_char(p.usado at time zone 'America/Caracas', 'DD/MM HH24:MI'), 'NO'),
         coalesce('motivo: ' || (p.progreso -> 'envio' ->> 'motivo'), 'sin motivo reportado')),
  p.abierto
from public.permisos p join public.asesorados a on a.id = p.asesorado_id
where p.abierto > now() - interval '30 days'
  and coalesce((p.progreso ->> 'hechas')::int, 0) > 0
  and not exists (select 1 from public.sesiones s where s.asesorado_id = a.id and s.creado >= p.abierto - interval '5 minutes')
union all
-- 4) nombres repetidos (el asesorado puede estar usando el enlace de la otra ficha)
select 4, 'nombre repetido', f.nombre,
  format('%s fichas con este nombre · archivadas: %s', count(*), count(*) filter (where f.archivado)), max(f.creado)
from fichas f group by f.coach_id, lower(btrim(f.nombre)), f.nombre having count(*) > 1
union all
-- 5) ¿la base tiene la última versión del schema.sql?
select 5, 'versión de la base', '—',
  format('ajustes en vivo (v9.26): %s · quitar sugeridos (v9.29): %s',
         case when exists (select 1 from pg_proc where proname = 'atleta_ajustes') then 'sí' else 'NO: volver a correr schema.sql' end,
         case when exists (select 1 from pg_trigger where tgname = 'sesiones_quitar_sugeridos') then 'sí' else 'NO: volver a correr schema.sql' end),
  now()
order by orden, cuando desc nulls last;
