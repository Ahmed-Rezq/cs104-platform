-- CS104 platform — schema for a hosted Postgres (Supabase).
-- Run this once in the project's SQL editor. Nothing here creates an account or a project.
--
-- Design notes
--  * The site is a public static page, so the browser only ever holds the anon key.
--  * Anon has no direct table access. Every student write goes through a SECURITY DEFINER
--    function that checks the student code first, so one student cannot touch another's row.
--  * The owner reads through an Edge Function that holds the service key server-side.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.students (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 60),
  code        text not null unique check (code ~ '^CS104-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  created_at  timestamptz not null default now(),
  last_active timestamptz
);

create table if not exists public.part_progress (
  student_id       uuid not null references public.students(id) on delete cascade,
  part_id          int  not null check (part_id between 1 and 5),
  position_seconds int  not null default 0 check (position_seconds >= 0),
  duration_seconds int  not null default 0 check (duration_seconds >= 0),
  watch_seconds    int  not null default 0 check (watch_seconds >= 0),
  finished         boolean not null default false,
  updated_at       timestamptz not null default now(),
  primary key (student_id, part_id)
);

create table if not exists public.note_opens (
  id         bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  part_id    int  not null check (part_id between 1 and 5),
  opened_at  timestamptz not null default now()
);

-- One row per page load. No names, only a random id kept in the visitor's browser.
create table if not exists public.visits (
  id         bigint generated always as identity primary key,
  browser_id text not null check (char_length(browser_id) between 6 and 64),
  path       text,
  created_at timestamptz not null default now()
);

create index if not exists visits_created_at_idx on public.visits (created_at desc);
create index if not exists note_opens_student_idx on public.note_opens (student_id);

-- ---------- row level security ----------
-- No policies for anon/authenticated: the tables are closed. Only the functions below
-- (SECURITY DEFINER, owned by postgres) and the service role can read or write.
alter table public.students      enable row level security;
alter table public.part_progress enable row level security;
alter table public.note_opens    enable row level security;
alter table public.visits        enable row level security;

revoke all on public.students, public.part_progress, public.note_opens, public.visits from anon, authenticated;

-- ---------- student functions ----------
-- Codes are the student credential, so every function takes the code and verifies it.
create or replace function public.cs104_new_code()
returns text language plpgsql as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i int;
begin
  loop
    candidate := 'CS104-';
    for i in 1..8 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
      if i = 4 then candidate := candidate || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.students s where s.code = candidate);
  end loop;
  return candidate;
end $$;

create or replace function public.cs104_register(p_name text)
returns table (code text, name text)
language plpgsql security definer set search_path = public as $$
declare
  v_code text := public.cs104_new_code();
  v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'name must be 2..60 characters';
  end if;
  insert into public.students (name, code, last_active) values (v_name, v_code, now());
  return query select v_code, v_name;
end $$;

create or replace function public.cs104_touch(p_code text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.students s set last_active = now() where s.code = upper(btrim(p_code));
end $$;

create or replace function public.cs104_state(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
begin
  select * into v_student from public.students s where s.code = upper(btrim(p_code));
  if not found then return null; end if;
  return jsonb_build_object(
    'name', v_student.name,
    'code', v_student.code,
    'joined', v_student.created_at,
    'lastActive', v_student.last_active,
    'progress', coalesce((
      select jsonb_object_agg(p.part_id, jsonb_build_object(
        'position', p.position_seconds, 'duration', p.duration_seconds,
        'played', p.watch_seconds, 'completed', p.finished))
      from public.part_progress p where p.student_id = v_student.id), '{}'::jsonb),
    'notes', coalesce((
      select jsonb_object_agg(n.part_id, n.n)
      from (select part_id, count(*) as n from public.note_opens
            where student_id = v_student.id group by part_id) n), '{}'::jsonb)
  );
end $$;

-- The player calls this every few seconds. It only ever moves forward.
create or replace function public.cs104_track(
  p_code text, p_part int, p_position int, p_duration int, p_finished boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_prev int := 0;
begin
  if p_part < 1 or p_part > 5 then raise exception 'bad part'; end if;
  select id into v_id from public.students where code = upper(btrim(p_code));
  if v_id is null then raise exception 'unknown code'; end if;

  select position_seconds into v_prev from public.part_progress
   where student_id = v_id and part_id = p_part;
  v_prev := coalesce(v_prev, 0);

  insert into public.part_progress as pp
    (student_id, part_id, position_seconds, duration_seconds, watch_seconds, finished, updated_at)
  values
    (v_id, p_part, greatest(v_prev, p_position), greatest(p_duration, 0), greatest(v_prev, p_position), p_finished, now())
  on conflict (student_id, part_id) do update set
    position_seconds = greatest(pp.position_seconds, excluded.position_seconds),
    duration_seconds = greatest(pp.duration_seconds, excluded.duration_seconds),
    watch_seconds    = greatest(pp.watch_seconds, excluded.watch_seconds),
    finished         = pp.finished or excluded.finished,
    updated_at       = now();

  update public.students set last_active = now() where id = v_id;
end $$;

create or replace function public.cs104_note_opened(p_code text, p_part int)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n int;
begin
  select id into v_id from public.students where code = upper(btrim(p_code));
  if v_id is null then raise exception 'unknown code'; end if;
  insert into public.note_opens (student_id, part_id) values (v_id, p_part);
  select count(*) into v_n from public.note_opens where student_id = v_id and part_id = p_part;
  return v_n;
end $$;

create or replace function public.cs104_visit(p_browser_id text, p_path text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(coalesce(p_browser_id, '')) < 6 then return; end if;
  insert into public.visits (browser_id, path) values (left(p_browser_id, 64), left(coalesce(p_path, ''), 200));
end $$;

-- anon may call only these
grant execute on function public.cs104_register(text) to anon;
grant execute on function public.cs104_touch(text) to anon;
grant execute on function public.cs104_state(text) to anon;
grant execute on function public.cs104_track(text, int, int, int, boolean) to anon;
grant execute on function public.cs104_note_opened(text, int) to anon;
grant execute on function public.cs104_visit(text, text) to anon;

-- ---------- owner read ----------
-- Called only by the Edge Function with the service key; not granted to anon.
create or replace function public.cs104_admin_report()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', s.name, 'code', s.code, 'joined', s.created_at, 'lastActive', s.last_active,
        'progress', coalesce((select jsonb_object_agg(p.part_id, jsonb_build_object(
            'position', p.position_seconds, 'duration', p.duration_seconds,
            'played', p.watch_seconds, 'completed', p.finished))
          from public.part_progress p where p.student_id = s.id), '{}'::jsonb),
        'notes', coalesce((select jsonb_object_agg(n.part_id, n.n) from (
            select part_id, count(*) n from public.note_opens where student_id = s.id group by part_id) n), '{}'::jsonb)
      ) order by s.created_at desc)
      from public.students s), '[]'::jsonb),
    'visits', jsonb_build_object(
      'total', (select count(*) from public.visits),
      'browsers', (select count(distinct browser_id) from public.visits),
      'firstAt', (select min(created_at) from public.visits),
      'lastAt', (select max(created_at) from public.visits),
      'byDay', coalesce((select jsonb_object_agg(d, n) from (
          select to_char(date_trunc('day', created_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD') d, count(*) n
          from public.visits where created_at > now() - interval '30 days' group by 1) x), '{}'::jsonb)
    )
  );
end $$;

revoke all on function public.cs104_admin_report() from anon, authenticated;
