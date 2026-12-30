-- =====================================================================
-- PetMatch · Migración 014 · Realtime para donaciones y adopciones
-- SRS: RF-56, RF-59, RF-60
-- =====================================================================
-- Habilita eventos Realtime directos sobre donaciones y adopciones
-- (entregas) para refrescar dashboards, donaciones y seguimiento sin
-- depender únicamente de la notificación secundaria.

do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array[
    'donaciones',
    'adopciones'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_tabla
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_tabla);
    end if;
  end loop;
end $$;
