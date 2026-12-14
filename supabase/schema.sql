-- ==========================================================
-- Concurso de Miniplatos UFV × 80 Grados · Base de datos (Supabase)
-- Pegar ENTERO en  SQL Editor  y pulsar  Run.  Se puede ejecutar más de una vez.
-- ==========================================================

-- ---------- Ajustes del concurso (una sola fila) ----------
create table if not exists public.ajustes (
  id             int primary key default 1 check (id = 1),
  max_plazas     int not null default 80,
  max_finalistas int not null default 8,
  abre           timestamptz not null default '2026-12-15 00:00:00+01',
  cierra         timestamptz not null default '2027-01-15 23:59:59+01'
);
insert into public.ajustes (id) values (1) on conflict (id) do nothing;

-- ---------- Organizadores con acceso al panel ----------
create table if not exists public.admins (
  email text primary key
);

-- ---------- Candidaturas ----------
create table if not exists public.candidaturas (
  id                uuid primary key,
  numero            int not null unique,          -- orden de llegada
  estado            text not null default 'recibida'
                    check (estado in ('recibida', 'lista_espera', 'finalista', 'ganadora', 'descartada')),
  creado            timestamptz not null default now(),
  nombre            text not null,
  apellidos         text not null,
  email             text not null,
  telefono          text not null,
  grado             text not null,
  curso             text not null,
  plato             text not null,
  resumen           text not null,
  concepto          text not null,
  ingredientes      jsonb not null,               -- [{ "n": "Caldo", "q": "200", "u": "ml" }, ...]
  elaboracion       text not null,
  alergenos         text[] not null default '{}',
  foto              text not null,                -- ruta dentro del almacén "candidaturas"
  fotos             text[] not null default '{}',
  video             text,
  acepta_bases      boolean not null,
  acepta_privacidad boolean not null,
  notas             text not null default ''      -- notas internas de los organizadores
);
-- Participación individual o en pareja. En pareja se guardan los datos de la segunda persona:
-- { "nombre", "apellidos", "email", "estudios", "curso" }  (las primeras guardaban "grupo" en vez de "estudios")
alter table public.candidaturas
  add column if not exists modalidad text not null default 'individual',
  add column if not exists pareja    jsonb;
alter table public.candidaturas drop constraint if exists candidaturas_modalidad_check;
alter table public.candidaturas add constraint candidaturas_modalidad_check check (
  (modalidad = 'individual' and pareja is null) or (modalidad = 'pareja' and jsonb_typeof(pareja) = 'object'));
-- Un plato por persona (las descartadas no cuentan); vale también para la segunda persona de una pareja
create unique index if not exists candidaturas_email_unico
  on public.candidaturas (lower(email)) where estado <> 'descartada';
create unique index if not exists candidaturas_pareja_email_unico
  on public.candidaturas (lower(pareja ->> 'email')) where estado <> 'descartada' and pareja is not null;

-- ---------- Registro de emails enviados ----------
create table if not exists public.emails (
  id             bigint generated always as identity primary key,
  candidatura_id uuid references public.candidaturas (id) on delete cascade,
  tipo           text not null,                   -- confirmacion | finalista | personalizado
  destinatario   text not null,
  asunto         text not null default '',
  estado         text not null,                   -- enviado | error
  detalle        text not null default '',
  creado         timestamptz not null default now()
);
create index if not exists emails_candidatura on public.emails (candidatura_id);

-- ==========================================================
-- Funciones
-- ==========================================================

-- ¿Quien llama es organizador?
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Lo único que ve la landing: plazas y si el plazo está abierto
create or replace function public.estado_concurso()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'max_plazas', a.max_plazas,
    'ocupadas', (select count(*) from public.candidaturas where estado in ('recibida', 'finalista', 'ganadora')),
    'abierto', now() between a.abre and a.cierra,
    'aun_no', now() < a.abre
  )
  from public.ajustes a where a.id = 1;
$$;

-- Datos de la segunda persona de una pareja, comprobados y recortados.
-- Se piden nombre, apellidos, email, estudios y curso. Hasta el 14 dic 2026 se pedía «grupo»
-- en vez de «estudios»: se sigue aceptando para las candidaturas de entonces.
create or replace function public.pareja_limpia(pa jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  campo  text;
  v_mail text;
begin
  if jsonb_typeof(pa) is distinct from 'object' then raise exception 'PAREJA_INCOMPLETA'; end if;
  foreach campo in array array['nombre', 'apellidos', 'email', 'curso'] loop
    if trim(coalesce(pa ->> campo, '')) = '' then raise exception 'PAREJA_INCOMPLETA'; end if;
  end loop;
  if trim(coalesce(pa ->> 'estudios', pa ->> 'grupo', '')) = '' then raise exception 'PAREJA_INCOMPLETA'; end if;
  v_mail := lower(trim(pa ->> 'email'));
  if v_mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'PAREJA_EMAIL_INVALIDO'; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'nombre', left(trim(pa ->> 'nombre'), 80),
    'apellidos', left(trim(pa ->> 'apellidos'), 120),
    'email', v_mail,
    'estudios', left(nullif(trim(coalesce(pa ->> 'estudios', '')), ''), 120),
    'curso', left(trim(pa ->> 'curso'), 20),
    'grupo', left(nullif(trim(coalesce(pa ->> 'grupo', '')), ''), 40)));
end;
$$;

-- Alta de una candidatura. Es la única vía de entrada: comprueba plazo, datos,
-- un plato por email y el cupo, todo dentro de un mismo bloqueo para que dos envíos
-- simultáneos no puedan ocupar la misma plaza.
create or replace function public.registrar_candidatura(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a         public.ajustes;
  v_id      uuid;
  v_email   text := lower(trim(coalesce(p ->> 'email', '')));
  v_foto    text := coalesce(p ->> 'foto', '');
  v_fotos   text[];
  v_video   text := nullif(p ->> 'video', '');
  v_ruta    text;
  v_ocup    int;
  v_numero  int;
  v_estado  text;
  campo     text;
  v_mod     text := coalesce(nullif(p ->> 'modalidad', ''), 'individual');
  v_pareja  jsonb;
  v_pemail  text;
begin
  select * into a from public.ajustes where id = 1;
  if now() < a.abre then raise exception 'AUN_NO_ABIERTO'; end if;
  if now() > a.cierra then raise exception 'CERRADO'; end if;

  begin
    v_id := (p ->> 'id')::uuid;
  exception when others then
    raise exception 'DATOS_INCOMPLETOS';
  end;
  if v_id is null then raise exception 'DATOS_INCOMPLETOS'; end if;

  foreach campo in array array['nombre', 'apellidos', 'telefono', 'grado', 'curso', 'plato', 'resumen', 'concepto', 'elaboracion'] loop
    if trim(coalesce(p ->> campo, '')) = '' then raise exception 'DATOS_INCOMPLETOS'; end if;
  end loop;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then raise exception 'EMAIL_INVALIDO'; end if;
  if jsonb_typeof(p -> 'ingredientes') is distinct from 'array' or jsonb_array_length(p -> 'ingredientes') = 0
     or jsonb_array_length(p -> 'ingredientes') > 60 then
    raise exception 'DATOS_INCOMPLETOS';
  end if;
  -- En pareja, todos los datos de la segunda persona son obligatorios
  if v_mod not in ('individual', 'pareja') then raise exception 'DATOS_INCOMPLETOS'; end if;
  if v_mod = 'pareja' then
    if jsonb_typeof(p -> 'pareja') is distinct from 'object' then raise exception 'PAREJA_INCOMPLETA'; end if;
    v_pareja := public.pareja_limpia(p -> 'pareja');
    v_pemail := v_pareja ->> 'email';
    if v_pemail = v_email then raise exception 'PAREJA_EMAIL_IGUAL'; end if;
    if coalesce((p ->> 'pareja_acepta')::boolean, false) is not true then raise exception 'FALTA_CONSENTIMIENTO'; end if;
  end if;
  if coalesce((p ->> 'acepta_bases')::boolean, false) is not true
     or coalesce((p ->> 'acepta_privacidad')::boolean, false) is not true then
    raise exception 'FALTA_CONSENTIMIENTO';
  end if;

  -- Los archivos tienen que estar ya subidos, dentro de la carpeta de esta candidatura
  select coalesce(array_agg(x), '{}') into v_fotos
  from jsonb_array_elements_text(coalesce(p -> 'fotos', '[]'::jsonb)) as t(x);
  if coalesce(array_length(v_fotos, 1), 0) > 4 then raise exception 'ARCHIVO_INVALIDO'; end if;
  foreach v_ruta in array array_remove(array[v_foto, v_video] || v_fotos, null) loop
    if v_ruta not like v_id::text || '/%' or not exists (
      select 1 from storage.objects where bucket_id = 'candidaturas' and name = v_ruta
    ) then
      raise exception 'ARCHIVO_INVALIDO';
    end if;
  end loop;

  perform pg_advisory_xact_lock(8080);

  if exists (select 1 from public.candidaturas where estado <> 'descartada'
             and (lower(email) = v_email or lower(pareja ->> 'email') = v_email)) then
    raise exception 'EMAIL_REPETIDO';
  end if;
  if v_pemail is not null and exists (select 1 from public.candidaturas where estado <> 'descartada'
             and (lower(email) = v_pemail or lower(pareja ->> 'email') = v_pemail)) then
    raise exception 'PAREJA_EMAIL_REPETIDO';
  end if;

  select count(*) into v_ocup from public.candidaturas where estado in ('recibida', 'finalista', 'ganadora');
  v_estado := case when v_ocup < a.max_plazas then 'recibida' else 'lista_espera' end;
  select coalesce(max(numero), 0) + 1 into v_numero from public.candidaturas;

  insert into public.candidaturas (
    id, numero, estado, nombre, apellidos, email, telefono, grado, curso,
    plato, resumen, concepto, ingredientes, elaboracion, alergenos,
    foto, fotos, video, acepta_bases, acepta_privacidad, modalidad, pareja
  ) values (
    v_id, v_numero, v_estado,
    left(trim(p ->> 'nombre'), 80), left(trim(p ->> 'apellidos'), 120), v_email,
    left(trim(p ->> 'telefono'), 30), left(trim(p ->> 'grado'), 120), left(trim(p ->> 'curso'), 20),
    left(trim(p ->> 'plato'), 80), left(trim(p ->> 'resumen'), 160), left(trim(p ->> 'concepto'), 1200),
    p -> 'ingredientes', left(trim(p ->> 'elaboracion'), 3000),
    coalesce(array(select left(x, 40) from jsonb_array_elements_text(coalesce(p -> 'alergenos', '[]'::jsonb)) as t(x) limit 14), '{}'),
    v_foto, v_fotos, v_video, true, true, v_mod, v_pareja
  );

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'estado', v_estado, 'max_plazas', a.max_plazas);
end;
$$;

revoke all on function public.registrar_candidatura(jsonb) from public;
revoke all on function public.estado_concurso() from public;
revoke all on function public.es_admin() from public;
grant execute on function public.registrar_candidatura(jsonb) to anon, authenticated;
grant execute on function public.estado_concurso() to anon, authenticated;
grant execute on function public.es_admin() to authenticated;

-- ==========================================================
-- Permisos: el público no lee ni escribe tablas; solo los organizadores
-- ==========================================================
alter table public.candidaturas enable row level security;
alter table public.emails enable row level security;
alter table public.admins enable row level security;
alter table public.ajustes enable row level security;

drop policy if exists "organizadores leen candidaturas" on public.candidaturas;
create policy "organizadores leen candidaturas" on public.candidaturas
  for select to authenticated using (public.es_admin());
drop policy if exists "organizadores editan candidaturas" on public.candidaturas;
create policy "organizadores editan candidaturas" on public.candidaturas
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "organizadores leen emails" on public.emails;
create policy "organizadores leen emails" on public.emails
  for select to authenticated using (public.es_admin());

drop policy if exists "organizadores ven la lista de organizadores" on public.admins;
create policy "organizadores ven la lista de organizadores" on public.admins
  for select to authenticated using (public.es_admin());

drop policy if exists "organizadores leen ajustes" on public.ajustes;
create policy "organizadores leen ajustes" on public.ajustes
  for select to authenticated using (public.es_admin());
drop policy if exists "organizadores editan ajustes" on public.ajustes;
create policy "organizadores editan ajustes" on public.ajustes
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- ==========================================================
-- Almacén de fotos y vídeos (privado)
-- 50 MB por archivo es el máximo del plan gratuito; súbelo aquí si pasas a un plan de pago.
-- ==========================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'candidaturas', 'candidaturas', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- El público solo puede subir; no puede ver, cambiar ni borrar nada.
drop policy if exists "subida de archivos de candidaturas" on storage.objects;
create policy "subida de archivos de candidaturas" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'candidaturas');
drop policy if exists "organizadores ven los archivos" on storage.objects;
create policy "organizadores ven los archivos" on storage.objects
  for select to authenticated using (bucket_id = 'candidaturas' and public.es_admin());

-- ==========================================================
-- Evaluación de la fase de selección y finalistas automáticos
-- Cada organizador puntúa cada plato del 1 al 10 en viabilidad, creatividad y presentación.
-- Nota del plato = media de los tres criterios, promediada entre todos los que lo han evaluado.
-- Los 8 (max_finalistas) con mejor nota quedan como finalistas automáticamente; en empate va
-- antes el que se inscribió primero. Se puede cambiar a mano con la columna  fijado:
--   null = automático · 'dentro' = finalista sí o sí · 'fuera' = nunca finalista
-- ==========================================================
alter table public.candidaturas add column if not exists fijado text;
alter table public.candidaturas drop constraint if exists candidaturas_fijado_check;
alter table public.candidaturas add constraint candidaturas_fijado_check check (fijado in ('dentro', 'fuera'));

create table if not exists public.evaluaciones (
  candidatura_id uuid not null references public.candidaturas (id) on delete cascade,
  evaluador      text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  viabilidad     smallint not null check (viabilidad between 1 and 10),
  creatividad    smallint not null check (creatividad between 1 and 10),
  presentacion   smallint not null check (presentacion between 1 and 10),
  comentario     text not null default '',
  actualizado    timestamptz not null default now(),
  primary key (candidatura_id, evaluador)
);

-- Recalcula qué candidaturas son finalistas. Solo toca las que están en 'recibida' o 'finalista':
-- la ganadora, la lista de espera y las descartadas se quedan como están.
create or replace function public.recalcular_finalistas()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_max int;
begin
  perform pg_advisory_xact_lock(8081);
  select max_finalistas into v_max from public.ajustes where id = 1;
  with notas as (
    select candidatura_id, avg((viabilidad + creatividad + presentacion) / 3.0) as nota
    from public.evaluaciones group by candidatura_id
  ), elegibles as (
    select c.id, c.estado, c.fijado, c.numero, n.nota
    from public.candidaturas c left join notas n on n.candidatura_id = c.id
    where c.estado in ('recibida', 'finalista', 'ganadora')
  ), fijos as (
    select id from elegibles where estado = 'ganadora' or fijado = 'dentro'
  ), auto as (
    select id from elegibles
    where estado <> 'ganadora' and fijado is null and nota is not null
    order by nota desc, numero asc
    limit greatest(0, v_max - (select count(*) from fijos))
  ), dentro as (
    select id from fijos union select id from auto
  )
  update public.candidaturas c
     set estado = case when c.id in (select id from dentro) then 'finalista' else 'recibida' end
   where c.estado in ('recibida', 'finalista')
     and (c.estado = 'finalista') is distinct from (c.id in (select id from dentro));
end;
$$;

create or replace function public.tr_recalcular_finalistas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;  -- el propio recálculo no se vuelve a lanzar
  perform public.recalcular_finalistas();
  return null;
end;
$$;

drop trigger if exists evaluaciones_recalcular on public.evaluaciones;
create trigger evaluaciones_recalcular after insert or update or delete on public.evaluaciones
  for each statement execute function public.tr_recalcular_finalistas();
drop trigger if exists candidaturas_recalcular on public.candidaturas;
create trigger candidaturas_recalcular after update of estado, fijado or delete on public.candidaturas
  for each statement execute function public.tr_recalcular_finalistas();
drop trigger if exists ajustes_recalcular on public.ajustes;
create trigger ajustes_recalcular after update of max_finalistas on public.ajustes
  for each statement execute function public.tr_recalcular_finalistas();

revoke all on function public.recalcular_finalistas() from public, anon, authenticated;
revoke all on function public.tr_recalcular_finalistas() from public, anon, authenticated;

-- Todos los organizadores ven todas las evaluaciones; cada uno solo escribe la suya
alter table public.evaluaciones enable row level security;
drop policy if exists "organizadores leen evaluaciones" on public.evaluaciones;
create policy "organizadores leen evaluaciones" on public.evaluaciones
  for select to authenticated using (public.es_admin());
drop policy if exists "cada organizador crea su evaluacion" on public.evaluaciones;
create policy "cada organizador crea su evaluacion" on public.evaluaciones
  for insert to authenticated
  with check (public.es_admin() and evaluador = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "cada organizador cambia su evaluacion" on public.evaluaciones;
create policy "cada organizador cambia su evaluacion" on public.evaluaciones
  for update to authenticated
  using (public.es_admin() and evaluador = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (public.es_admin() and evaluador = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "cada organizador borra su evaluacion" on public.evaluaciones;
create policy "cada organizador borra su evaluacion" on public.evaluaciones
  for delete to authenticated
  using (public.es_admin() and evaluador = lower(coalesce(auth.jwt() ->> 'email', '')));
grant select, insert, update, delete on public.evaluaciones to authenticated;

select public.recalcular_finalistas();

-- ==========================================================
-- Cambios de la candidatura por quien la presenta, hasta el cierre de la inscripción.
-- Cada candidatura tiene un enlace secreto (token_edicion) que llega en el email de confirmación;
-- quien lo tiene puede cambiarlo todo menos su propio email, su número y su estado.
-- ==========================================================
alter table public.candidaturas
  add column if not exists token_edicion uuid not null default gen_random_uuid(),
  add column if not exists editado timestamptz;
create unique index if not exists candidaturas_token_edicion on public.candidaturas (token_edicion);

create or replace function public.editar_candidatura(p_token uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a        public.ajustes;
  c        public.candidaturas;
  v_foto   text := coalesce(p ->> 'foto', '');
  v_fotos  text[];
  v_video  text := nullif(p ->> 'video', '');
  v_ruta   text;
  campo    text;
  v_mod    text := coalesce(nullif(p ->> 'modalidad', ''), 'individual');
  v_pareja jsonb;
  v_pemail text;
begin
  select * into a from public.ajustes where id = 1;
  select * into c from public.candidaturas where token_edicion = p_token for update;
  if not found then raise exception 'ENLACE_INVALIDO'; end if;
  if now() > a.cierra then raise exception 'CERRADO'; end if;
  if c.estado = 'descartada' then raise exception 'NO_EDITABLE'; end if;

  foreach campo in array array['nombre', 'apellidos', 'telefono', 'grado', 'curso', 'plato', 'resumen', 'concepto', 'elaboracion'] loop
    if trim(coalesce(p ->> campo, '')) = '' then raise exception 'DATOS_INCOMPLETOS'; end if;
  end loop;
  if jsonb_typeof(p -> 'ingredientes') is distinct from 'array' or jsonb_array_length(p -> 'ingredientes') = 0
     or jsonb_array_length(p -> 'ingredientes') > 60 then
    raise exception 'DATOS_INCOMPLETOS';
  end if;
  if v_mod not in ('individual', 'pareja') then raise exception 'DATOS_INCOMPLETOS'; end if;
  if v_mod = 'pareja' then
    v_pareja := public.pareja_limpia(p -> 'pareja');
    v_pemail := v_pareja ->> 'email';
    if v_pemail = lower(c.email) then raise exception 'PAREJA_EMAIL_IGUAL'; end if;
    if coalesce((p ->> 'pareja_acepta')::boolean, false) is not true then raise exception 'FALTA_CONSENTIMIENTO'; end if;
  end if;

  -- Los archivos tienen que estar ya subidos, dentro de la carpeta de esta candidatura
  select coalesce(array_agg(x), '{}') into v_fotos
  from jsonb_array_elements_text(coalesce(p -> 'fotos', '[]'::jsonb)) as t(x);
  if coalesce(array_length(v_fotos, 1), 0) > 4 then raise exception 'ARCHIVO_INVALIDO'; end if;
  foreach v_ruta in array array_remove(array[v_foto, v_video] || v_fotos, null) loop
    if v_ruta not like c.id::text || '/%' or not exists (
      select 1 from storage.objects where bucket_id = 'candidaturas' and name = v_ruta
    ) then
      raise exception 'ARCHIVO_INVALIDO';
    end if;
  end loop;

  perform pg_advisory_xact_lock(8080);
  if v_pemail is not null and exists (select 1 from public.candidaturas where id <> c.id and estado <> 'descartada'
             and (lower(email) = v_pemail or lower(pareja ->> 'email') = v_pemail)) then
    raise exception 'PAREJA_EMAIL_REPETIDO';
  end if;

  update public.candidaturas set
    nombre = left(trim(p ->> 'nombre'), 80), apellidos = left(trim(p ->> 'apellidos'), 120),
    telefono = left(trim(p ->> 'telefono'), 30), grado = left(trim(p ->> 'grado'), 120), curso = left(trim(p ->> 'curso'), 20),
    plato = left(trim(p ->> 'plato'), 80), resumen = left(trim(p ->> 'resumen'), 160), concepto = left(trim(p ->> 'concepto'), 1200),
    ingredientes = p -> 'ingredientes', elaboracion = left(trim(p ->> 'elaboracion'), 3000),
    alergenos = coalesce(array(select left(x, 40) from jsonb_array_elements_text(coalesce(p -> 'alergenos', '[]'::jsonb)) as t(x) limit 14), '{}'),
    foto = v_foto, fotos = v_fotos, video = v_video,
    modalidad = v_mod, pareja = v_pareja, editado = now()
  where id = c.id;

  return jsonb_build_object('id', c.id, 'numero', c.numero, 'estado', c.estado);
end;
$$;

revoke all on function public.pareja_limpia(jsonb) from public, anon, authenticated;
revoke all on function public.editar_candidatura(uuid, jsonb) from public;
grant execute on function public.editar_candidatura(uuid, jsonb) to anon, authenticated;

-- Nombre con el que sale cada organizador en el panel (si está vacío, sale su email)
alter table public.admins add column if not exists nombre text;

-- ==========================================================
-- ÚLTIMO PASO: añade aquí el email de cada organizador y vuelve a ejecutar solo estas líneas.
-- (Además hay que crear ese usuario en  Authentication → Users → Add user.)
-- ==========================================================
-- insert into public.admins (email, nombre) values ('organizador@ejemplo.com', 'Nombre') on conflict (email) do update set nombre = excluded.nombre;
