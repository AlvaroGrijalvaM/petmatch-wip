-- =====================================================================
-- PetMatch · Migración 010 · Actualizaciones SRS v1.1
-- SRS v1.1: RF-62 a RF-70 · RN-06, 10, 11, 16, 17, 19, 20, 21, 22, 23
--           RNF-07, RNF-15, RNF-24, RNF-32
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Modificaciones a la tabla 'entrevistas' y 'solicitudes_adopcion'
-- ---------------------------------------------------------------------

alter table public.entrevistas
  add column if not exists valoracion public.valoracion_entrevista,
  add column if not exists observaciones text,
  add column if not exists solicitud_cambio_fecha boolean not null default false,
  add column if not exists fecha_propuesta_adoptante timestamptz,
  add column if not exists comentario_cambio_fecha text,
  add column if not exists peticion_cambio_realizada boolean not null default false,
  add column if not exists alerta_sin_resultado_en timestamptz;

comment on column public.entrevistas.valoracion is 'Valoración favorable o no favorable (RN-19). Obligatorio para tipo adopción y estado realizada.';
comment on column public.entrevistas.observaciones is 'Observaciones del refugio tras la visita (RN-20). Obligatorio si estado es realizada.';
comment on column public.entrevistas.solicitud_cambio_fecha is 'Indica si el adoptante solicitó otra fecha/hora (RF-63).';
comment on column public.entrevistas.peticion_cambio_realizada is 'Impide un segundo intento de cambio sobre la misma cita (RF-63).';
comment on column public.entrevistas.alerta_sin_resultado_en is 'Marca cuando se generó la alerta de 48 h sin resultado (RF-65).';

-- Restricciones de validación en entrevistas
alter table public.entrevistas
  drop constraint if exists entrevistas_realizada_observaciones_obligatorias,
  add constraint entrevistas_realizada_observaciones_obligatorias check (
    estado <> 'realizada'
    or length(btrim(coalesce(observaciones, ''))) > 0
  ),
  drop constraint if exists entrevistas_adopcion_realizada_valoracion_obligatoria,
  add constraint entrevistas_adopcion_realizada_valoracion_obligatoria check (
    tipo <> 'adopcion' or estado <> 'realizada' or valoracion is not null
  ),
  drop constraint if exists entrevistas_cambio_fecha_comentario_obligatorio,
  add constraint entrevistas_cambio_fecha_comentario_obligatorio check (
    not solicitud_cambio_fecha
    or length(btrim(coalesce(comentario_cambio_fecha, ''))) > 0
  );

-- RN-20: Solo una entrevista Programada o Confirmada por solicitud
drop index if exists public.entrevistas_adopcion_programada_idx;

create unique index if not exists entrevistas_adopcion_activa_idx
  on public.entrevistas (solicitud_id)
  where tipo = 'adopcion' and estado in ('programada', 'confirmada');

-- RN-20: En seguimiento por hito, también considerar 'confirmada' como activa
drop index if exists public.entrevistas_hito_activa_idx;

create unique index if not exists entrevistas_hito_activa_idx
  on public.entrevistas (hito_id)
  where tipo = 'hito' and estado in ('programada', 'confirmada', 'realizada');

-- RN-10 (mod. v1.1): Un adoptante no puede tener dos solicitudes activas
-- (pendiente, entrevista_programada o entrevista_realizada) para la misma mascota
drop index if exists public.solicitudes_pendiente_unica_idx;

create unique index if not exists solicitudes_activa_unica_idx
  on public.solicitudes_adopcion (mascota_id, adoptante_id)
  where estado in ('pendiente', 'entrevista_programada', 'entrevista_realizada');


-- ---------------------------------------------------------------------
-- 2. Tabla de Bloqueos de Adoptante por Inasistencia (RF-67, RF-68, RN-21, RN-22)
-- ---------------------------------------------------------------------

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
  using (refugio_id = public.mi_refugio_id() or public.es_super_admin());

drop policy if exists bloqueos_update_refugio on public.bloqueos_adoptante;
create policy bloqueos_update_refugio
  on public.bloqueos_adoptante for update to authenticated
  using (public.es_admin_refugio_activo(refugio_id) or public.es_super_admin())
  with check (public.es_admin_refugio_activo(refugio_id) or public.es_super_admin());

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

  if not (public.es_super_admin() or public.es_admin_refugio_activo(v_b.refugio_id)) then
    raise exception 'No tienes permiso para levantar este bloqueo.' using errcode = '42501';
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

-- ---------------------------------------------------------------------
-- 3. Actualización de triggers de Solicitudes y Adopciones
--    (RN-06, RN-11, RN-19, RF-32, RF-39, RF-40)
-- ---------------------------------------------------------------------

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

    -- RF-32 / RN-22: Verificar si el adoptante está bloqueado por este refugio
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

    -- RN-19: Solo se puede aprobar si cuenta con entrevista realizada y valoración Favorable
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

  -- 2. Cerrar demás solicitudes activas y cancelar sus citas (RN-11 mod. v1.1)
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

-- ---------------------------------------------------------------------
-- 4. Actualización de triggers de Entrevistas (RF-62..69, RN-20, RN-21)
-- ---------------------------------------------------------------------

create or replace function public.trg_entrevistas_antes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_sol public.solicitudes_adopcion;
  v_hito_adopcion uuid;
  v_sol_adopcion  uuid;
begin
  if tg_op = 'INSERT' then
    select * into v_sol from public.solicitudes_adopcion where id = new.solicitud_id;

    if new.tipo = 'adopcion' and v_sol.estado not in ('pendiente', 'entrevista_programada') then
      raise exception 'La entrevista de adopción solo se agenda sobre una solicitud Pendiente.' using errcode = '23514';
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

    new.refugio_id          := v_sol.refugio_id;
    new.adoptante_id        := v_sol.adoptante_id;
    new.direccion_domicilio := v_sol.direccion_domicilio;
    return new;
  end if;

  -- Al reagendar (RF-66)
  if new.fecha_hora is distinct from old.fecha_hora then
    if new.estado in ('programada', 'confirmada') and new.fecha_hora <= now() then
      raise exception 'La nueva fecha de la entrevista debe ser futura (RF-66).' using errcode = '23514';
    end if;
    -- Al reagendar regresa a 'programada' (RN-20, RF-66) y exige motivo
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

    -- RF-65: No se puede registrar resultado antes de la fecha/hora de la cita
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

  elsif new.estado is distinct from old.estado then
    perform public.registrar_bitacora('entrevista', new.id, old.estado::text, new.estado::text, new.motivo_cancelacion, null);

    -- Cancelar recordatorios pendientes si ya no está programada ni confirmada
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
        do update set bloqueado_hasta = excluded.bloqueado_hasta;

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
  -- Reprogramación / Creación de recordatorios (RF-64)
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

    -- Recordatorio 1 día antes a las 12:00 PM (hora de Sonora)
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

    -- Recordatorio 3 horas antes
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
-- ---------------------------------------------------------------------
-- 5. Funciones RPC para Adoptante: Solicitar cambio de fecha y Confirmar (RF-63, RN-20)
-- ---------------------------------------------------------------------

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

  if v_e.peticion_cambio_realizada then
    raise exception 'Ya solicitaste un cambio de fecha previamente para esta entrevista (RF-63).' using errcode = '23514';
  end if;

  if length(btrim(coalesce(p_comentario, ''))) = 0 then
    raise exception 'El comentario con el motivo del cambio de fecha es obligatorio (RF-63).' using errcode = '23514';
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
    raise exception 'Solo se puede confirmar una entrevista Programada.' using errcode = '23514';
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

-- ---------------------------------------------------------------------
-- 6. Tarea programada actualizada: Alerta de 48 h sin resultado (RF-65)
-- ---------------------------------------------------------------------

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





