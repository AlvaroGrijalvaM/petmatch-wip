-- =====================================================================
-- PetMatch · Migración 010 · Perfil vigente, entrevistas y bloqueos
-- SRS: RF-07, 28, 32, 36, 37, 39, 61-70 · RN-06, 10, 11, 16-23 · RNF-07, 24
-- =====================================================================

-- =====================================================================
-- 1. Perfil completo del adoptante y eliminación de copia en solicitudes
--    (RF-28, RF-32, RF-36, RF-61, RN-16, RN-18, RN-23)
-- =====================================================================
alter table public.perfiles_compatibilidad
  add column if not exists tipo_vivienda  public.tipo_vivienda not null default 'casa',
  add column if not exists personas_hogar smallint not null default 1 check (personas_hogar between 1 and 20),
  add column if not exists calle_numero   text not null default 'Sin calle',
  add column if not exists colonia        text not null default 'Centro',
  add column if not exists ciudad         text not null default 'San Luis Río Colorado',
  add column if not exists codigo_postal  char(5) not null default '83400' check (codigo_postal ~ '^[0-9]{5}$');

alter table public.perfiles_compatibilidad
  alter column tipo_vivienda drop default,
  alter column personas_hogar drop default,
  alter column calle_numero drop default,
  alter column colonia drop default,
  alter column ciudad drop default,
  alter column codigo_postal drop default;

comment on table public.perfiles_compatibilidad is 'Perfil completo del adoptante: 6 criterios de compatibilidad, vivienda y domicilio (RF-28, RN-05, RN-18).';

drop policy if exists compat_select_refugio_solicitante on public.perfiles_compatibilidad;
create policy compat_select_refugio_solicitante
  on public.perfiles_compatibilidad for select to authenticated
  using (
    public.mi_rol() = 'admin_refugio'
    and exists (
      select 1 from public.solicitudes_adopcion s
      where s.adoptante_id = perfiles_compatibilidad.adoptante_id
        and s.refugio_id = public.mi_refugio_id()
    )
  );

create or replace function public.trg_perfiles_compatibilidad_despues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    new.espacio is distinct from old.espacio
    or new.horas_en_casa is distinct from old.horas_en_casa
    or new.experiencia is distinct from old.experiencia
    or new.compromiso is distinct from old.compromiso
    or new.hay_ninos is distinct from old.hay_ninos
    or new.tiene_otras_mascotas is distinct from old.tiene_otras_mascotas
    or new.tipo_vivienda is distinct from old.tipo_vivienda
    or new.personas_hogar is distinct from old.personas_hogar
    or new.calle_numero is distinct from old.calle_numero
    or new.colonia is distinct from old.colonia
    or new.ciudad is distinct from old.ciudad
    or new.codigo_postal is distinct from old.codigo_postal
  ) and exists (
    select 1 from public.solicitudes_adopcion s
    where s.adoptante_id = new.adoptante_id
      and s.estado in ('pendiente', 'entrevista_programada', 'entrevista_realizada')
  ) then
    perform public.registrar_bitacora(
      'perfil_adoptante',
      new.adoptante_id,
      'vigente',
      'modificado',
      'El adoptante modificó su perfil teniendo una solicitud activa (RF-28, RF-61).',
      new.adoptante_id
    );
  end if;

  return null;
end;
$$;

drop trigger if exists perfiles_compatibilidad_despues on public.perfiles_compatibilidad;
create trigger perfiles_compatibilidad_despues
  after update on public.perfiles_compatibilidad
  for each row execute function public.trg_perfiles_compatibilidad_despues();

drop function if exists public.compatibilidad_desde_json(jsonb, public.mascotas);

alter table public.solicitudes_adopcion
  drop constraint if exists solicitudes_snapshot_valido,
  drop column if exists tipo_vivienda,
  drop column if exists personas_hogar,
  drop column if exists direccion_domicilio,
  drop column if exists perfil_snapshot;

comment on table public.solicitudes_adopcion is 'Solicitudes de adopción. El perfil y domicilio vigentes se consultan en perfiles_compatibilidad (RF-32, RF-36).';

create or replace function public.trg_solicitudes_proteger_campos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') in ('authenticated', 'anon') then
    if new.mascota_id            is distinct from old.mascota_id
       or new.adoptante_id       is distinct from old.adoptante_id
       or new.refugio_id         is distinct from old.refugio_id
       or new.motivo_adopcion    is distinct from old.motivo_adopcion
       or new.acepta_seguimiento is distinct from old.acepta_seguimiento then
      raise exception 'No se pueden modificar los datos enviados por el adoptante.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;



-- Helper reutilizable para evaluar compatibilidad vigente de una solicitud (RF-36, RNF-26)
create or replace function public.compatibilidad_solicitud(p_solicitud_id uuid)
returns table (
  cumplidos             integer,
  espacio_cumple        boolean,
  tiempo_cumple         boolean,
  experiencia_cumple    boolean,
  compromiso_cumple     boolean,
  ninos_cumple          boolean,
  mascotas_cumple       boolean,
  perfil_modificado     boolean,
  perfil_actualizado_en timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    c.cumplidos,
    c.espacio_cumple,
    c.tiempo_cumple,
    c.experiencia_cumple,
    c.compromiso_cumple,
    c.ninos_cumple,
    c.mascotas_cumple,
    (p.actualizado_en > s.creado_en) as perfil_modificado,
    p.actualizado_en as perfil_actualizado_en
  from public.solicitudes_adopcion s
  join public.perfiles_compatibilidad p on p.adoptante_id = s.adoptante_id
  join public.mascotas m on m.id = s.mascota_id
  cross join lateral public.calcular_compatibilidad(
    p.espacio,
    p.horas_en_casa,
    p.experiencia,
    p.compromiso,
    p.hay_ninos,
    p.tiene_otras_mascotas,
    m.req_espacio_min,
    m.req_horas_min,
    m.req_experiencia,
    m.req_compromiso,
    m.compatible_ninos,
    m.compatible_otras_mascotas
  ) c
  where s.id = p_solicitud_id;
$$;

revoke all on function public.compatibilidad_solicitud(uuid) from public, anon;
grant execute on function public.compatibilidad_solicitud(uuid) to authenticated;

-- =====================================================================
-- 2. Tabla de Bloqueos de Adoptante por Inasistencia (RF-67, RF-68, RN-21, RN-22)
-- =====================================================================
create table if not exists public.bloqueos_adoptante (
  id              uuid primary key default gen_random_uuid(),
  adoptante_id    uuid not null references public.perfiles (id) on delete cascade,
  refugio_id      uuid not null references public.refugios (id) on delete cascade,
  solicitud_id    uuid references public.solicitudes_adopcion (id) on delete set null,
  motivo          text not null default 'Inasistencia a entrevista',
  bloqueado_hasta timestamptz not null,
  levantado_en    timestamptz,
  levantado_por   uuid references public.perfiles (id) on delete set null,
  creado_en       timestamptz not null default now()
);

comment on table public.bloqueos_adoptante is 'Bloqueo temporal de 30 días al adoptante por 2 inasistencias a entrevistas de un refugio (RF-67, RN-22).';

create unique index if not exists bloqueos_adoptante_activo_idx
  on public.bloqueos_adoptante (adoptante_id, refugio_id)
  where levantado_en is null;

create index if not exists bloqueos_adoptante_refugio_idx
  on public.bloqueos_adoptante (refugio_id, adoptante_id);

alter table public.bloqueos_adoptante enable row level security;

drop policy if exists bloqueos_select_adoptante on public.bloqueos_adoptante;
create policy bloqueos_select_adoptante
  on public.bloqueos_adoptante for select to authenticated
  using (adoptante_id = auth.uid());

drop policy if exists bloqueos_select_refugio on public.bloqueos_adoptante;
create policy bloqueos_select_refugio
  on public.bloqueos_adoptante for select to authenticated
  using (refugio_id = public.mi_refugio_id());

create or replace function public.levantar_bloqueo_adoptante(p_bloqueo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bloqueos_adoptante;
begin
  select * into v_b from public.bloqueos_adoptante where id = p_bloqueo_id;

  if v_b.id is null then
    raise exception 'Bloqueo no encontrado.' using errcode = 'P0002';
  end if;

  if not public.es_admin_refugio_activo(v_b.refugio_id) then
    raise exception 'No tienes permiso para levantar este bloqueo (RN-22).' using errcode = '42501';
  end if;

  if v_b.levantado_en is not null then
    raise exception 'Este bloqueo ya fue levantado previamente.' using errcode = '23514';
  end if;

  update public.bloqueos_adoptante
  set levantado_en = now(),
      levantado_por = auth.uid()
  where id = p_bloqueo_id;

  perform public.registrar_bitacora(
    'bloqueo',
    v_b.id,
    'bloqueado',
    'desbloqueado',
    format('Bloqueo al adoptante %s en refugio %s levantado anticipadamente (RF-68).', v_b.adoptante_id, v_b.refugio_id),
    auth.uid()
  );
end;
$$;

revoke all on function public.levantar_bloqueo_adoptante(uuid) from public, anon;
grant execute on function public.levantar_bloqueo_adoptante(uuid) to authenticated;


-- =====================================================================
-- 3. Triggers actualizados de Solicitudes y Adopciones (RN-06, RN-11, RN-19, RF-32, RF-39, RF-40)
-- =====================================================================

create or replace function public.trg_solicitudes_antes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_m record;
  v_r public.estado_refugio;
  v_bloqueado boolean;
  v_tiene_favorable boolean;
begin
  if tg_op = 'INSERT' then
    select id, refugio_id, estado, eliminada_en into v_m from public.mascotas where id = new.mascota_id;
    select estado into v_r from public.refugios where id = v_m.refugio_id;

    if v_r <> 'activo' or v_m.eliminada_en is not null or v_m.estado <> 'disponible' then
      raise exception 'La mascota ya no está disponible para adopción (RF-33, RN-02).' using errcode = '23514';
    end if;

    -- RF-28 / RF-32: el adoptante debe tener su perfil completo antes de enviar solicitud
    if not exists (
      select 1 from public.perfiles_compatibilidad p
      where p.adoptante_id = new.adoptante_id
    ) then
      raise exception 'Debes completar tu perfil antes de enviar una solicitud de adopción (RF-28, RF-32).' using errcode = '23514';
    end if;

    -- RF-32 / RN-22: verificar si el adoptante está bloqueado por este refugio
    select exists (
      select 1 from public.bloqueos_adoptante
      where adoptante_id = new.adoptante_id
        and refugio_id = v_m.refugio_id
        and levantado_en is null
        and bloqueado_hasta > now()
    ) into v_bloqueado;

    if v_bloqueado then
      raise exception 'No puedes enviar solicitudes a este refugio debido a inasistencias previas (RN-22).' using errcode = '42501';
    end if;

    new.refugio_id := v_m.refugio_id;
    return new;
  end if;

  if new.estado is distinct from old.estado then
    if not (
      (old.estado = 'pendiente'             and new.estado in ('entrevista_programada', 'rechazada')) or
      (old.estado = 'entrevista_programada' and new.estado in ('entrevista_realizada', 'pendiente', 'rechazada')) or
      (old.estado = 'entrevista_realizada'  and new.estado in ('aprobada', 'rechazada')) or
      (old.estado = 'aprobada'              and new.estado = 'cancelada')
    ) then
      raise exception 'Transición de solicitud no permitida: % -> % (RN-06).', old.estado, new.estado using errcode = '23514';
    end if;

    -- RN-19: solo se puede aprobar si cuenta con entrevista previa Realizada con valoración Favorable
    if new.estado = 'aprobada' then
      select exists (
        select 1 from public.entrevistas
        where solicitud_id = new.id
          and tipo = 'adopcion'
          and estado = 'realizada'
          and valoracion = 'favorable'
      ) into v_tiene_favorable;

      if not v_tiene_favorable then
        raise exception 'Una solicitud de adopción solo puede aprobarse si tiene una entrevista previa Realizada con valoración Favorable (RN-19).' using errcode = '23514';
      end if;

      select estado, eliminada_en into v_m from public.mascotas where id = new.mascota_id;
      if v_m.eliminada_en is not null or v_m.estado <> 'disponible' then
        raise exception 'La mascota no está disponible para aprobar la solicitud.' using errcode = '23514';
      end if;
    end if;

    if new.estado in ('aprobada', 'rechazada', 'cancelada') then
      new.resuelta_en  := coalesce(new.resuelta_en, now());
      new.resuelta_por := coalesce(new.resuelta_por, auth.uid());
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.trg_solicitudes_despues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mascota_nombre text;
  v_admin_id       uuid;
  v_titulo         text;
  v_cuerpo         text;
begin
  select m.nombre, r.responsable_id
    into v_mascota_nombre, v_admin_id
  from public.mascotas m
  join public.refugios r on r.id = m.refugio_id
  where m.id = new.mascota_id;

  if tg_op = 'INSERT' then
    perform public.registrar_bitacora('solicitud_adopcion', new.id, null, new.estado::text, null, new.adoptante_id);
    insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
    values (
      v_admin_id, 'panel', 'nueva_solicitud_adopcion',
      'Nueva solicitud de adopción',
      format('Recibiste una solicitud para adoptar a %s.', v_mascota_nombre),
      jsonb_build_object('solicitud_id', new.id, 'mascota_id', new.mascota_id)
    );
    return null;
  end if;

  if new.estado is distinct from old.estado then
    perform public.registrar_bitacora('solicitud_adopcion', new.id, old.estado::text, new.estado::text, new.motivo_decision, new.resuelta_por);

    if new.estado = 'aprobada' then
      update public.mascotas set estado = 'en_proceso_adopcion' where id = new.mascota_id and estado = 'disponible';
      v_titulo := '¡Tu solicitud fue aprobada!';
      v_cuerpo := format('El refugio aprobó tu solicitud para adoptar a %s.', v_mascota_nombre);
    elsif new.estado = 'rechazada' then
      v_titulo := 'Solicitud rechazada';
      v_cuerpo := format('Tu solicitud por %s fue rechazada: %s', v_mascota_nombre, new.motivo_decision);
      update public.entrevistas
      set estado = 'cancelada',
          motivo_cancelacion = new.motivo_decision
      where solicitud_id = new.id and estado in ('programada', 'confirmada');
    elsif new.estado = 'cancelada' then
      if not exists (select 1 from public.adopciones where mascota_id = new.mascota_id) then
        update public.mascotas set estado = 'disponible' where id = new.mascota_id and estado = 'en_proceso_adopcion';
      end if;
      update public.entrevistas
      set estado = 'cancelada',
          motivo_cancelacion = new.motivo_decision
      where solicitud_id = new.id and estado in ('programada', 'confirmada');
      v_titulo := 'Adopción cancelada';
      v_cuerpo := format('La adopción de %s fue cancelada: %s', v_mascota_nombre, new.motivo_decision);
    end if;

    if v_titulo is not null then
      insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
      values
        (new.adoptante_id, 'panel', 'solicitud_adopcion_resuelta', v_titulo, v_cuerpo, jsonb_build_object('solicitud_id', new.id)),
        (new.adoptante_id, 'push',  'solicitud_adopcion_resuelta', v_titulo, v_cuerpo, jsonb_build_object('solicitud_id', new.id));
    end if;
  end if;

  return null;
end;
$$;

create or replace function public.trg_adopciones_despues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy   date := public.hoy_sonora();
  v_dias  smallint;
  v_fecha date;
  v_est   public.estado_hito;
  v_prev  text := current_setting('app.actor_sistema', true);
begin
  -- 1. Mascota pasa a adoptada (RN-04)
  update public.mascotas set estado = 'adoptada' where id = new.mascota_id;

  -- 2. Cerrar demás solicitudes activas y cancelar sus citas (RN-11)
  perform set_config('app.actor_sistema', 'true', true);

  update public.solicitudes_adopcion
  set estado = 'rechazada',
      motivo_decision = 'La mascota ya fue entregada en adopción a otro hogar.'
  where mascota_id = new.mascota_id
    and id <> new.solicitud_id
    and estado in ('pendiente', 'entrevista_programada', 'entrevista_realizada');

  update public.entrevistas
  set estado = 'cancelada',
      motivo_cancelacion = 'La mascota fue entregada en adopción a otro hogar.'
  where solicitud_id in (
      select id from public.solicitudes_adopcion
      where mascota_id = new.mascota_id and id <> new.solicitud_id
    )
    and estado in ('programada', 'confirmada');

  -- 3. Generar los 5 hitos fijos: 7, 30, 90, 180, 365 días (RF-41, RN-12)
  foreach v_dias in array array[7, 30, 90, 180, 365] loop
    v_fecha := new.fecha_entrega + v_dias;
    if v_hoy < v_fecha then
      v_est := 'pendiente';
    elsif v_hoy <= v_fecha + 3 then
      v_est := 'disponible';
    else
      v_est := 'vencido';
    end if;

    insert into public.hitos (adopcion_id, dias, fecha_programada, estado, vencido_en)
    values (new.id, v_dias, v_fecha, v_est, case when v_est = 'vencido' then now() else null end)
    on conflict (adopcion_id, dias) do nothing;
  end loop;

  perform set_config('app.actor_sistema', coalesce(v_prev, ''), true);
  return null;
end;
$$;

-- =====================================================================
-- 4. Triggers de Entrevistas: RF-62..69, RN-17, RN-20, RN-21
-- =====================================================================

create or replace function public.trg_entrevistas_antes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_sol           public.solicitudes_adopcion;
  v_domicilio_sol text;
  v_hito_adopcion uuid;
  v_sol_adopcion  uuid;
begin
  if tg_op = 'INSERT' then
    select * into v_sol from public.solicitudes_adopcion where id = new.solicitud_id;

    if new.tipo = 'adopcion' and v_sol.estado <> 'pendiente' then
      raise exception 'La entrevista de adopción solo se agenda sobre una solicitud Pendiente (RF-62).' using errcode = '23514';
    end if;

    if new.estado in ('programada', 'confirmada') and new.fecha_hora <= now() then
      raise exception 'No se puede programar una entrevista en fecha u hora pasada (RF-62).' using errcode = '23514';
    end if;

    if new.tipo = 'hito' then
      select h.adopcion_id, a.solicitud_id
        into v_hito_adopcion, v_sol_adopcion
      from public.hitos h
      join public.adopciones a on a.id = h.adopcion_id
      where h.id = new.hito_id;

      if v_sol_adopcion is distinct from new.solicitud_id then
        raise exception 'El hito no corresponde a la solicitud indicada.' using errcode = '23514';
      end if;
    end if;

    -- El domicilio se toma del perfil vigente del adoptante (RF-28, RF-62)
    select format('%s, Col. %s, %s, C.P. %s', p.calle_numero, p.colonia, p.ciudad, p.codigo_postal)
      into v_domicilio_sol
    from public.perfiles_compatibilidad p
    where p.adoptante_id = v_sol.adoptante_id;

    new.refugio_id          := v_sol.refugio_id;
    new.adoptante_id        := v_sol.adoptante_id;
    new.direccion_domicilio := coalesce(v_domicilio_sol, 'Domicilio no registrado');
    return new;
  end if;

  -- Al reagendar (RF-66, RN-17, RN-20): exigir motivo y fecha futura
  if new.fecha_hora is distinct from old.fecha_hora then
    if new.estado in ('programada', 'confirmada') and new.fecha_hora <= now() then
      raise exception 'La nueva fecha de la entrevista debe ser futura (RF-66).' using errcode = '23514';
    end if;
    if length(btrim(coalesce(new.motivo_reagendado, ''))) = 0 then
      raise exception 'El motivo para reagendar la entrevista es obligatorio (RF-66, RN-17).' using errcode = '23514';
    end if;
    if new.estado = 'confirmada' then
      new.estado := 'programada';
    end if;
  end if;

  if new.estado is distinct from old.estado then
    if not (
      (old.estado = 'programada' and new.estado in ('confirmada', 'realizada', 'no_asistio', 'cancelada')) or
      (old.estado = 'confirmada' and new.estado in ('realizada', 'no_asistio', 'cancelada'))
    ) then
      raise exception 'Transición de entrevista no permitida: % -> % (RN-20).', old.estado, new.estado using errcode = '23514';
    end if;

    -- RF-65: no registrar resultado antes de la hora programada
    if new.estado in ('realizada', 'no_asistio') and now() < old.fecha_hora then
      raise exception 'No se puede registrar el resultado de una entrevista antes de la hora programada (RF-65).' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.trg_entrevistas_despues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mascota       text;
  v_fecha_txt     text;
  v_hora_txt      text;
  v_dia_antes     timestamptz;
  v_tres_horas    timestamptz;
  v_ver           text;
  v_inasistencias integer;
  v_prev          text := current_setting('app.actor_sistema', true);
begin
  select m.nombre
    into v_mascota
  from public.solicitudes_adopcion s
  join public.mascotas m on m.id = s.mascota_id
  where s.id = new.solicitud_id;

  v_fecha_txt := to_char(new.fecha_hora at time zone 'America/Hermosillo', 'DD/MM/YYYY');
  v_hora_txt  := to_char(new.fecha_hora at time zone 'America/Hermosillo', 'HH12:MI AM');

  if tg_op = 'INSERT' then
    perform public.registrar_bitacora('entrevista', new.id, null, new.estado::text, null, new.agendada_por);

    if new.tipo = 'adopcion' then
      if new.estado = 'realizada' then
        update public.solicitudes_adopcion
        set estado = 'entrevista_realizada'
        where id = new.solicitud_id;
      elsif new.estado in ('programada', 'confirmada') then
        update public.solicitudes_adopcion
        set estado = 'entrevista_programada'
        where id = new.solicitud_id and estado = 'pendiente';
      end if;
    end if;

  elsif new.fecha_hora is distinct from old.fecha_hora and new.estado = old.estado then
    perform public.registrar_bitacora('entrevista', new.id, old.estado::text, new.estado::text, coalesce(new.motivo_reagendado, 'Entrevista reagendada'), null);

  elsif new.estado is distinct from old.estado then
    perform public.registrar_bitacora('entrevista', new.id, old.estado::text, new.estado::text, new.motivo_cancelacion, null);

    if new.estado in ('realizada', 'no_asistio', 'cancelada') then
      update public.notificaciones
      set cancelada_en = now()
      where datos ->> 'entrevista_id' = new.id::text
        and tipo = 'entrevista_recordatorio'
        and enviada_en is null
        and cancelada_en is null;
    end if;

    if new.estado = 'realizada' and new.tipo = 'adopcion' then
      update public.solicitudes_adopcion
      set estado = 'entrevista_realizada'
      where id = new.solicitud_id;

    elsif new.estado = 'no_asistio' and new.tipo = 'adopcion' then
      select count(*) into v_inasistencias
      from public.entrevistas
      where solicitud_id = new.solicitud_id
        and tipo = 'adopcion'
        and estado = 'no_asistio';

      if v_inasistencias >= 2 then
        perform set_config('app.actor_sistema', 'true', true);

        update public.solicitudes_adopcion
        set estado = 'rechazada',
            motivo_decision = 'Inasistencia a entrevista'
        where id = new.solicitud_id;
        insert into public.bloqueos_adoptante (adoptante_id, refugio_id, solicitud_id, motivo, bloqueado_hasta)
        values (
          new.adoptante_id,
          new.refugio_id,
          new.solicitud_id,
          'Inasistencia a entrevista',
          now() + interval '30 days'
        )
        on conflict (adoptante_id, refugio_id) where levantado_en is null
        do update set
          solicitud_id = excluded.solicitud_id,
          motivo = excluded.motivo,
          bloqueado_hasta = excluded.bloqueado_hasta,
          creado_en = now();

        perform set_config('app.actor_sistema', coalesce(v_prev, ''), true);

        insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
        values
          (new.adoptante_id, 'panel', 'solicitud_adopcion_resuelta', 'Solicitud rechazada',
           format('Tu solicitud por %s fue rechazada por inasistencia a la entrevista. Se generó un bloqueo temporal de 30 días.', v_mascota),
           jsonb_build_object('solicitud_id', new.solicitud_id)),
          (new.adoptante_id, 'push',  'solicitud_adopcion_resuelta', 'Solicitud rechazada',
           format('Tu solicitud por %s fue rechazada por inasistencia a la entrevista.', v_mascota),
           jsonb_build_object('solicitud_id', new.solicitud_id));
      else
        update public.solicitudes_adopcion
        set estado = 'pendiente'
        where id = new.solicitud_id;
      end if;

    elsif new.estado = 'cancelada' then
      if new.tipo = 'adopcion' then
        update public.solicitudes_adopcion
        set estado = 'pendiente'
        where id = new.solicitud_id and estado = 'entrevista_programada';
      end if;

      insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
      values
        (new.adoptante_id, 'panel', 'entrevista_cancelada', 'Entrevista cancelada',
         format('Tu entrevista de %s fue cancelada: %s', v_mascota, coalesce(new.motivo_cancelacion, 'Sin motivo')),
         jsonb_build_object('entrevista_id', new.id)),
        (new.adoptante_id, 'push',  'entrevista_cancelada', 'Entrevista cancelada',
         format('Tu entrevista de %s fue cancelada: %s', v_mascota, coalesce(new.motivo_cancelacion, 'Sin motivo')),
         jsonb_build_object('entrevista_id', new.id));
    end if;
  end if;

  if (tg_op = 'INSERT' and new.estado in ('programada', 'confirmada'))
     or (tg_op = 'UPDATE' and new.estado in ('programada', 'confirmada') and new.fecha_hora is distinct from old.fecha_hora) then

    update public.notificaciones
    set cancelada_en = now()
    where datos ->> 'entrevista_id' = new.id::text
      and tipo = 'entrevista_recordatorio'
      and enviada_en is null
      and cancelada_en is null;

    v_ver := extract(epoch from new.fecha_hora)::bigint::text;

    insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos, dedupe_key)
    values
      (new.adoptante_id, 'panel', 'entrevista_agendada', 'Entrevista agendada',
       format('Tienes una entrevista en tu domicilio para %s el %s a las %s.', v_mascota, v_fecha_txt, v_hora_txt),
       jsonb_build_object('entrevista_id', new.id), 'ent_ag_panel:' || new.id || ':' || v_ver),
      (new.adoptante_id, 'push',  'entrevista_agendada', 'Entrevista agendada',
       format('Tienes una entrevista en tu domicilio para %s el %s a las %s.', v_mascota, v_fecha_txt, v_hora_txt),
       jsonb_build_object('entrevista_id', new.id), 'ent_ag_push:' || new.id || ':' || v_ver)
    on conflict (dedupe_key) do nothing;

    v_dia_antes := (((new.fecha_hora at time zone 'America/Hermosillo')::date - 1)::timestamp + time '12:00') at time zone 'America/Hermosillo';
    if v_dia_antes > now() then
      insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos, programada_para, dedupe_key)
      values (
        new.adoptante_id, 'push', 'entrevista_recordatorio',
        'Mañana tienes una entrevista',
        format('Mañana a las %s es tu entrevista en domicilio por %s.', v_hora_txt, v_mascota),
        jsonb_build_object('entrevista_id', new.id),
        v_dia_antes,
        'ent_rec_12pm:' || new.id || ':' || v_ver
      )
      on conflict (dedupe_key) do nothing;
    end if;

    v_tres_horas := new.fecha_hora - interval '3 hours';
    if v_tres_horas > now() then
      insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos, programada_para, dedupe_key)
      values (
        new.adoptante_id, 'push', 'entrevista_recordatorio',
        'Tu entrevista es en 3 horas',
        format('Hoy a las %s te visitará el refugio en tu domicilio por %s.', v_hora_txt, v_mascota),
        jsonb_build_object('entrevista_id', new.id),
        v_tres_horas,
        'ent_rec_3h:' || new.id || ':' || v_ver
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return null;
end;
$$;


-- =====================================================================
-- 5. Funciones RPC para Adoptante: Solicitar cambio de fecha y Confirmar (RF-63, RN-20, RN-21)
-- =====================================================================

create or replace function public.solicitar_cambio_fecha_entrevista(
  p_entrevista_id uuid,
  p_fecha_propuesta timestamptz,
  p_comentario text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.entrevistas;
  v_ref_admin uuid;
  v_adop_nombre text;
  v_mascota_nombre text;
begin
  select * into v_e from public.entrevistas where id = p_entrevista_id;

  if v_e.id is null then
    raise exception 'Entrevista no encontrada.' using errcode = 'P0002';
  end if;

  if v_e.adoptante_id <> auth.uid() then
    raise exception 'No tienes permiso para modificar esta entrevista.' using errcode = '42501';
  end if;

  if v_e.estado not in ('programada', 'confirmada') then
    raise exception 'Solo se puede solicitar cambio de fecha sobre una entrevista activa (RF-63).' using errcode = '23514';
  end if;

  if v_e.peticion_cambio_realizada then
    raise exception 'Ya solicitaste un cambio de fecha previamente para esta entrevista (RF-63, RN-21).' using errcode = '23514';
  end if;

  if p_fecha_propuesta is not null and p_fecha_propuesta <= now() then
    raise exception 'La fecha propuesta para la entrevista debe ser futura (RF-63).' using errcode = '23514';
  end if;

  if length(btrim(coalesce(p_comentario, ''))) = 0 then
    raise exception 'El comentario con el motivo del cambio de fecha es obligatorio (RF-63, RN-17).' using errcode = '23514';
  end if;

  update public.entrevistas
  set solicitud_cambio_fecha = true,
      fecha_propuesta_adoptante = p_fecha_propuesta,
      comentario_cambio_fecha = btrim(p_comentario),
      peticion_cambio_realizada = true
  where id = p_entrevista_id;

  select responsable_id into v_ref_admin from public.refugios where id = v_e.refugio_id;
  select nombre into v_adop_nombre from public.perfiles where id = v_e.adoptante_id;
  select m.nombre into v_mascota_nombre
  from public.solicitudes_adopcion s
  join public.mascotas m on m.id = s.mascota_id
  where s.id = v_e.solicitud_id;

  insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
  values (
    v_ref_admin, 'panel', 'entrevista_cambio_solicitado',
    'Solicitud de cambio de fecha de entrevista',
    format('%s solicitó cambiar la fecha de la cita para %s: "%s"', v_adop_nombre, v_mascota_nombre, btrim(p_comentario)),
    jsonb_build_object('entrevista_id', p_entrevista_id, 'solicitud_id', v_e.solicitud_id)
  );
end;
$$;

revoke all on function public.solicitar_cambio_fecha_entrevista(uuid, timestamptz, text) from public, anon;
grant execute on function public.solicitar_cambio_fecha_entrevista(uuid, timestamptz, text) to authenticated;

create or replace function public.confirmar_entrevista(p_entrevista_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.entrevistas;
  v_ref_admin uuid;
  v_adop_nombre text;
  v_mascota_nombre text;
begin
  select * into v_e from public.entrevistas where id = p_entrevista_id;

  if v_e.id is null then
    raise exception 'Entrevista no encontrada.' using errcode = 'P0002';
  end if;

  if v_e.adoptante_id <> auth.uid() then
    raise exception 'No tienes permiso para confirmar esta entrevista.' using errcode = '42501';
  end if;

  if v_e.estado <> 'programada' then
    raise exception 'Solo se puede confirmar una entrevista Programada (RN-20).' using errcode = '23514';
  end if;

  update public.entrevistas
  set estado = 'confirmada'
  where id = p_entrevista_id;

  select responsable_id into v_ref_admin from public.refugios where id = v_e.refugio_id;
  select nombre into v_adop_nombre from public.perfiles where id = v_e.adoptante_id;
  select m.nombre into v_mascota_nombre
  from public.solicitudes_adopcion s
  join public.mascotas m on m.id = s.mascota_id
  where s.id = v_e.solicitud_id;

  insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos)
  values (
    v_ref_admin, 'panel', 'entrevista_confirmada',
    'Entrevista confirmada',
    format('%s confirmó su entrevista en domicilio para %s.', v_adop_nombre, v_mascota_nombre),
    jsonb_build_object('entrevista_id', p_entrevista_id, 'solicitud_id', v_e.solicitud_id)
  );
end;
$$;

revoke all on function public.confirmar_entrevista(uuid) from public, anon;
grant execute on function public.confirmar_entrevista(uuid) to authenticated;

-- =====================================================================
-- 6. Tarea programada actualizada: Alerta de 48 h sin resultado (RF-65, RNF-24)
-- =====================================================================

drop function if exists public.ejecutar_tareas_programadas();

create or replace function public.ejecutar_tareas_programadas()
returns table (
  hitos_disponibles          integer,
  recordatorios_hito         integer,
  hitos_vencidos             integer,
  donaciones_expiradas       integer,
  entrevistas_alerta_sin_res integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy       date := public.hoy_sonora();
  v_prev      text := current_setting('app.actor_sistema', true);
  v_disp      integer := 0;
  v_rec       integer := 0;
  v_venc      integer := 0;
  v_don       integer := 0;
  v_ent_alert integer := 0;
begin
  perform set_config('app.actor_sistema', 'true', true);

  -- 1. Pasar a "disponible" los hitos cuya fecha ya llegó y no han vencido (RN-12)
  with act as (
    update public.hitos
    set estado = 'disponible'
    where estado = 'pendiente'
      and fecha_programada <= v_hoy
      and v_hoy <= fecha_programada + 3
    returning id
  )
  select count(*) into v_disp from act;

  -- 2. Recordatorios push de hitos: 1 día antes y el día del hito (RF-42, RNF-24)
  with ins as (
    insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos, dedupe_key)
    select
      a.adoptante_id,
      'push',
      'recordatorio_hito',
      case
        when h.fecha_programada = v_hoy + 1 then 'Mañana toca seguimiento'
        else 'Hoy toca seguimiento'
      end,
      case
        when h.fecha_programada = v_hoy + 1
          then format('Mañana se cumple el hito de %s días de %s. Prepárate para subir su foto.', h.dias, m.nombre)
        else format('Hoy se cumple el hito de %s días de %s. Regístralo en PetMatch.', h.dias, m.nombre)
      end,
      jsonb_build_object('hito_id', h.id, 'adopcion_id', a.id, 'dias', h.dias),
      case
        when h.fecha_programada = v_hoy + 1 then 'hito_rec_1d:' || h.id
        else 'hito_rec_0d:' || h.id
      end
    from public.hitos h
    join public.adopciones a on a.id = h.adopcion_id
    join public.mascotas m on m.id = a.mascota_id
    where h.estado in ('pendiente', 'disponible')
      and h.fecha_programada in (v_hoy, v_hoy + 1)
    on conflict (dedupe_key) do nothing
    returning id
  )
  select count(*) into v_rec from ins;

  -- 3. Marcar vencidos si pasaron > 3 días naturales sin registro (RF-45, RN-12)
  with venc as (
    update public.hitos
    set estado = 'vencido',
        vencido_en = now()
    where estado in ('pendiente', 'disponible')
      and v_hoy > fecha_programada + 3
    returning id
  )
  select count(*) into v_venc from venc;

  -- 4. Expirar donaciones pendientes después de 30 minutos sin confirmación (RN-07)
  with exp as (
    update public.donaciones
    set estado = 'fallida',
        motivo_fallo = 'Tiempo de espera agotado sin confirmación de Stripe.'
    where estado = 'pendiente'
      and expira_en <= now()
    returning id
  )
  select count(*) into v_don from exp;

  -- 5. RF-65: Alerta al Admin de Refugio si pasan 48 horas desde la cita sin resultado registrado
  with alert as (
    update public.entrevistas e
    set alerta_sin_resultado_en = now()
    where e.estado in ('programada', 'confirmada')
      and e.fecha_hora + interval '48 hours' <= now()
      and e.alerta_sin_resultado_en is null
    returning e.id, e.refugio_id, e.fecha_hora, e.solicitud_id
  ),
  notif as (
    insert into public.notificaciones (usuario_id, canal, tipo, titulo, cuerpo, datos, dedupe_key)
    select
      r.responsable_id,
      'panel',
      'entrevista_sin_resultado',
      'Entrevista sin resultado registrado',
      format('Han pasado más de 48 horas desde la entrevista para %s sin resultado registrado (RF-65).', m.nombre),
      jsonb_build_object('entrevista_id', a.id, 'solicitud_id', a.solicitud_id),
      'ent_sin_res:' || a.id
    from alert a
    join public.refugios r on r.id = a.refugio_id
    join public.solicitudes_adopcion s on s.id = a.solicitud_id
    join public.mascotas m on m.id = s.mascota_id
    on conflict (dedupe_key) do nothing
    returning id
  )
  select count(*) into v_ent_alert from alert;

  perform set_config('app.actor_sistema', coalesce(v_prev, ''), true);

  return query select v_disp, v_rec, v_venc, v_don, v_ent_alert;
end;
$$;

revoke all on function public.ejecutar_tareas_programadas() from public, anon, authenticated;
grant execute on function public.ejecutar_tareas_programadas() to service_role;






