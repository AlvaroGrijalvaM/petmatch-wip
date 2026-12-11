-- =====================================================================
-- PetMatch · Migración 009 · Tipos ENUM para SRS v1.1
-- Nota: En PostgreSQL, los valores añadidos a un ENUM mediante ALTER TYPE
-- deben confirmarse en su propia transacción antes de utilizarse en
-- índices parciales, restricciones CHECK o triggers.
-- =====================================================================

-- Estados de solicitud (RN-06 mod. v1.1)
alter type public.estado_solicitud add value if not exists 'entrevista_programada' before 'aprobada';
alter type public.estado_solicitud add value if not exists 'entrevista_realizada' before 'aprobada';

-- Estados de entrevista (RN-20 nuevo v1.1)
alter type public.estado_entrevista add value if not exists 'confirmada' after 'programada';
alter type public.estado_entrevista add value if not exists 'no_asistio' after 'realizada';

-- Valoración de entrevista previa a la adopción (RN-19 nuevo v1.1)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'valoracion_entrevista') then
    create type public.valoracion_entrevista as enum ('favorable', 'no_favorable');
  end if;
end $$;

-- Entidad bloqueo para bitácora (RF-68)
alter type public.entidad_bitacora add value if not exists 'bloqueo';

-- Nuevos tipos de notificación (RF-63, RF-65, RN-20)
alter type public.tipo_notificacion add value if not exists 'entrevista_confirmada';
alter type public.tipo_notificacion add value if not exists 'entrevista_cambio_solicitado';
alter type public.tipo_notificacion add value if not exists 'entrevista_sin_resultado';
