-- =====================================================================
-- PetMatch · Migración 013 · Lectura de perfil de donantes por su refugio
-- SRS: RF-56, RNF-07 · RN-16
-- =====================================================================
-- Permite al Admin de Refugio consultar el nombre de usuarios que han
-- realizado donaciones o apadrinamientos hacia su refugio, aunque no
-- tengan una solicitud de adopción previa.

drop policy if exists perfiles_select_donantes_refugio on public.perfiles;
create policy perfiles_select_donantes_refugio
  on public.perfiles for select to authenticated
  using (
    public.mi_rol() = 'admin_refugio'
    and (
      exists (
        select 1 from public.donaciones d
        where d.donante_id = perfiles.id
          and d.refugio_id = public.mi_refugio_id()
      )
      or exists (
        select 1 from public.apadrinamientos a
        where a.donante_id = perfiles.id
          and a.refugio_id = public.mi_refugio_id()
      )
    )
  );
