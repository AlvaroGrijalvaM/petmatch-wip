-- =====================================================================
-- PetMatch · Migración 009 · Tipos para entrevistas, bloqueos y perfil
-- Nota: En PostgreSQL, los valores añadidos a un ENUM mediante ALTER TYPE
-- deben confirmarse en su propia transacción antes de utilizarse en
-- índices parciales, restricciones CHECK o triggers.
-- =====================================================================

-- Estados de solicitud de adopción (RN-06)
alter type public.estado_solicitud add value if not exists 'entrevista_programada' before 'aprobada';
alter type public.estado_solicitud add value if not exists 'entrevista_realizada' before 'aprobada';

-- Estados de entrevista (RN-20)
alter type public.estado_entrevista add value if not exists 'confirmada' after 'programada';
alter type public.estado_entrevista add value if not exists 'no_asistio' after 'realizada';

-- Valoración de entrevista previa a la adopción (RN-19, RN-18)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'valoracion_entrevista') then
    create type public.valoracion_entrevista as enum ('favorable', 'no_favorable');
  end if;
end $$;

-- Catálogo cerrado de tipo de vivienda del adoptante (RF-28, RN-18)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'tipo_vivienda') then
    create type public.tipo_vivienda as enum ('casa', 'departamento', 'cuarto', 'otro');
  end if;
end $$;

-- Entidades adicionales para bitácora (RF-28, RF-61, RF-68)
alter type public.entidad_bitacora add value if not exists 'bloqueo';
alter type public.entidad_bitacora add value if not exists 'perfil_adoptante';

-- Nuevos tipos de notificación para citas (RF-63, RF-65, RN-20)
alter type public.tipo_notificacion add value if not exists 'entrevista_confirmada';
alter type public.tipo_notificacion add value if not exists 'entrevista_cambio_solicitado';
alter type public.tipo_notificacion add value if not exists 'entrevista_sin_resultado';
