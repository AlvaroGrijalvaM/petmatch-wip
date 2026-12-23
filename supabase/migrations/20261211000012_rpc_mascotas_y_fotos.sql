-- =====================================================================
-- PetMatch · Migración 012 · RPC transaccional de mascotas y fotos
-- SRS: RF-20, 21 · RN-02 · RNF-07, 12
-- =====================================================================

-- =====================================================================
-- 1. RPC transaccional para crear mascota con sus fotos (RF-20, RN-05)
-- =====================================================================
create or replace function public.crear_mascota_con_fotos(
  p_mascota_id                uuid,
  p_refugio_id                uuid,
  p_nombre                    text,
  p_especie                   public.especie_mascota,
  p_tamano                    public.tamano_mascota,
  p_edad_anios                smallint,
  p_edad_meses                smallint,
  p_sexo                      public.sexo_mascota,
  p_actividad                 public.nivel_actividad,
  p_descripcion               text,
  p_req_espacio_min           public.espacio_vivienda,
  p_req_horas_min             smallint,
  p_req_experiencia           public.nivel_experiencia,
  p_req_compromiso            public.nivel_compromiso,
  p_compatible_ninos          boolean,
  p_compatible_otras_mascotas boolean,
  p_fotos                     jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_foto  jsonb;
  v_count integer := 0;
  v_res   record;
begin
  if not public.es_admin_refugio_activo(p_refugio_id) then
    raise exception 'Solo un administrador activo del refugio puede publicar mascotas (RN-02).' using errcode = '42501';
  end if;

  if jsonb_array_length(p_fotos) < 1 or jsonb_array_length(p_fotos) > 5 then
    raise exception 'La mascota debe tener entre 1 y 5 fotos (RF-20).' using errcode = '23514';
  end if;

  insert into public.mascotas (
    id, refugio_id, nombre, especie, tamano, edad_anios, edad_meses,
    sexo, actividad, descripcion, req_espacio_min, req_horas_min,
    req_experiencia, req_compromiso, compatible_ninos, compatible_otras_mascotas, estado
  )
  values (
    p_mascota_id, p_refugio_id, btrim(p_nombre), p_especie, p_tamano, p_edad_anios, p_edad_meses,
    p_sexo, p_actividad, btrim(p_descripcion), p_req_espacio_min, p_req_horas_min,
    p_req_experiencia, p_req_compromiso, p_compatible_ninos, p_compatible_otras_mascotas, 'disponible'
  )
  returning * into v_res;

  for v_foto in select * from jsonb_array_elements(p_fotos) loop
    v_count := v_count + 1;
    insert into public.mascota_fotos (
      mascota_id, storage_path, mime_type, tamano_bytes, orden
    )
    values (
      p_mascota_id,
      v_foto ->> 'storage_path',
      v_foto ->> 'mime_type',
      (v_foto ->> 'tamano_bytes')::integer,
      coalesce((v_foto ->> 'orden')::smallint, v_count::smallint)
    );
  end loop;

  return to_jsonb(v_res);
end;
$$;

revoke all on function public.crear_mascota_con_fotos(
  uuid, uuid, text, public.especie_mascota, public.tamano_mascota, smallint, smallint,
  public.sexo_mascota, public.nivel_actividad, text, public.espacio_vivienda, smallint,
  public.nivel_experiencia, public.nivel_compromiso, boolean, boolean, jsonb
) from public, anon;

grant execute on function public.crear_mascota_con_fotos(
  uuid, uuid, text, public.especie_mascota, public.tamano_mascota, smallint, smallint,
  public.sexo_mascota, public.nivel_actividad, text, public.espacio_vivienda, smallint,
  public.nivel_experiencia, public.nivel_compromiso, boolean, boolean, jsonb
) to authenticated;

-- =====================================================================
-- 2. RPC transaccional para reemplazar fotos de mascota (RF-21)
-- =====================================================================
create or replace function public.reemplazar_fotos_mascota(
  p_mascota_id uuid,
  p_fotos      jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_refugio_id uuid;
  v_foto       jsonb;
  v_count      smallint := 0;
begin
  select refugio_id into v_refugio_id
  from public.mascotas
  where id = p_mascota_id and eliminada_en is null;

  if v_refugio_id is null then
    raise exception 'Mascota no encontrada.' using errcode = 'P0002';
  end if;

  if not public.es_admin_refugio_activo(v_refugio_id) then
    raise exception 'No tienes permiso para actualizar las fotos de esta mascota.' using errcode = '42501';
  end if;

  if jsonb_array_length(p_fotos) < 1 or jsonb_array_length(p_fotos) > 5 then
    raise exception 'La mascota debe tener entre 1 y 5 fotos (RF-20, RF-21).' using errcode = '23514';
  end if;

  delete from public.mascota_fotos where mascota_id = p_mascota_id;

  for v_foto in select * from jsonb_array_elements(p_fotos) loop
    v_count := v_count + 1;
    insert into public.mascota_fotos (
      mascota_id, storage_path, mime_type, tamano_bytes, orden
    )
    values (
      p_mascota_id,
      v_foto ->> 'storage_path',
      v_foto ->> 'mime_type',
      (v_foto ->> 'tamano_bytes')::integer,
      coalesce((v_foto ->> 'orden')::smallint, v_count)
    );
  end loop;
end;
$$;

revoke all on function public.reemplazar_fotos_mascota(uuid, jsonb) from public, anon;
grant execute on function public.reemplazar_fotos_mascota(uuid, jsonb) to authenticated;
