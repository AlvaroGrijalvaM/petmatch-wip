-- =====================================================================
-- PetMatch · Migración 011 · Políticas SELECT de Super Admin para supervisión
-- SRS: RF-07, RF-19, RF-62 · RN-16
-- =====================================================================
-- Permite al Super Admin consultar globalmente solicitudes de adopción,
-- adopciones concretadas e hitos en modo solo lectura para las pantallas
-- de supervisión de Entregas y Entrevistas, sin otorgar escritura.

drop policy if exists solicitudes_select_super_admin on public.solicitudes_adopcion;
create policy solicitudes_select_super_admin
  on public.solicitudes_adopcion for select to authenticated
  using (public.es_super_admin());

drop policy if exists adopciones_select_super_admin on public.adopciones;
create policy adopciones_select_super_admin
  on public.adopciones for select to authenticated
  using (public.es_super_admin());

drop policy if exists hitos_select_super_admin on public.hitos;
create policy hitos_select_super_admin
  on public.hitos for select to authenticated
  using (public.es_super_admin());
