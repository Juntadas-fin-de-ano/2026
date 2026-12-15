-- =========================================================
--  Premios entre amigos · esquema
--  Pegá todo esto en Supabase → SQL Editor → Run
-- =========================================================

create extension if not exists "pgcrypto";

-- ---------- Candidatos ----------
create table if not exists public.candidates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  photo_url   text,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------- Premios ----------
create table if not exists public.awards (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  emoji        text,
  sort_order   int  not null default 0,
  -- Qué se pide además del voto: none (porque sí), text (frase), video, text_video (frase o video).
  reason_mode  text not null default 'none' check (reason_mode in ('none', 'text', 'video', 'text_video')),
  created_at   timestamptz not null default now()
);

alter table public.awards add column if not exists reason_mode text not null default 'none'
  check (reason_mode in ('none', 'text', 'video', 'text_video'));

-- ---------- Votos ----------
create table if not exists public.votes (
  id            uuid primary key default gen_random_uuid(),
  award_id      uuid not null references public.awards(id) on delete cascade,
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  voter_name    text not null,
  content_type  text not null default 'none'
                check (content_type in ('text', 'image', 'video', 'link', 'none')),
  text          text,
  media_url     text,
  featured      boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists votes_award_idx on public.votes (award_id);
create index if not exists votes_candidate_idx on public.votes (candidate_id);
-- Un voto por persona y por premio
create unique index if not exists votes_one_per_voter_award on public.votes (award_id, voter_name);

-- ---------- Settings (una sola fila, id = 1) ----------
create table if not exists public.settings (
  id                int primary key default 1 check (id = 1),
  voting_open       boolean not null default true,
  runoff_open       boolean not null default false,
  -- -2 = rewind del año; -1 = mapa de la isla; 0..n-1 = premio; n = pantalla final.
  show_award_index  int not null default -1,
  show_step         int not null default 0,
  -- Premios ya entregados en la gala (en el mapa se ven con el ganador).
  show_done         uuid[] not null default '{}',
  updated_at        timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

alter table public.settings add column if not exists show_done uuid[] not null default '{}';
-- Empates que se definieron a mano en la gala: id del premio -> id del candidato elegido.
alter table public.settings add column if not exists tiebreaks jsonb not null default '{}'::jsonb;

-- ---------- RLS ----------
-- La anon key (la que está en el navegador) solo puede leer candidatos,
-- premios y settings, e insertar votos. NO puede leer votos ni modificar nada.
-- Todo lo de admin/gala/control pasa por las API routes, que validan ADMIN_KEY
-- y usan SUPABASE_SECRET_KEY (ignora RLS).
alter table public.candidates enable row level security;
alter table public.awards     enable row level security;
alter table public.votes      enable row level security;
alter table public.settings   enable row level security;

drop policy if exists "public select" on public.candidates;
drop policy if exists "public write"  on public.candidates;
create policy "public select" on public.candidates for select using (true);

drop policy if exists "public select" on public.awards;
drop policy if exists "public write"  on public.awards;
create policy "public select" on public.awards for select using (true);

drop policy if exists "public select" on public.votes;
drop policy if exists "public insert" on public.votes;
drop policy if exists "public write"  on public.votes;
create policy "public insert" on public.votes for insert with check (true);

-- settings necesita select público para que Realtime entregue los cambios.
drop policy if exists "public select" on public.settings;
drop policy if exists "public write"  on public.settings;
create policy "public select" on public.settings for select using (true);

-- ---------- Votos en texto plano ----------
-- El trigger guarda el título del premio y el nombre del votado como texto
-- en cada voto, así queda legible aunque después se editen premios o candidatos.
alter table public.votes add column if not exists award_title text;
alter table public.votes add column if not exists candidate_name text;

create or replace function public.votes_fill_names()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select a.title into new.award_title from public.awards a where a.id = new.award_id;
  select c.name into new.candidate_name from public.candidates c where c.id = new.candidate_id;
  if new.voter_name = new.candidate_name then
    raise exception 'No te podés votar a vos mismo' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists votes_fill_names on public.votes;
create trigger votes_fill_names
before insert or update of award_id, candidate_id on public.votes
for each row execute function public.votes_fill_names();

-- Vista para leer quién votó qué: Table Editor → votos_legibles
create or replace view public.votos_legibles
with (security_invoker = on) as
select
  v.created_at     as fecha,
  v.voter_name     as votante,
  v.award_title    as premio,
  v.candidate_name as votado,
  v.content_type   as tipo,
  v.text           as frase,
  v.media_url      as archivo_o_link,
  v.featured       as destacado
from public.votes v
order by v.created_at, v.voter_name;

-- ---------- Segunda vuelta (balotaje) ----------
-- Los finalistas los arma el admin (/api/admin, acción startRunoff) con los votos del momento:
-- los 2 más votados de cada premio, más todos los empatados con el segundo puesto.
alter table public.settings add column if not exists runoff_open boolean not null default false;

create table if not exists public.runoff_finalists (
  award_id      uuid not null references public.awards(id) on delete cascade,
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  primary key (award_id, candidate_id)
);

create table if not exists public.runoff_votes (
  id              uuid primary key default gen_random_uuid(),
  award_id        uuid not null references public.awards(id) on delete cascade,
  candidate_id    uuid not null references public.candidates(id) on delete cascade,
  voter_name      text not null,
  -- La frase o video de la primera vuelta que eligió (null si el finalista no tenía).
  vote_id         uuid references public.votes(id) on delete set null,
  award_title     text,
  candidate_name  text,
  created_at      timestamptz not null default now()
);

alter table public.runoff_votes add column if not exists vote_id uuid references public.votes(id) on delete set null;

create unique index if not exists runoff_one_per_voter_award on public.runoff_votes (award_id, voter_name);

alter table public.runoff_finalists enable row level security;
alter table public.runoff_votes     enable row level security;

drop policy if exists "public select" on public.runoff_finalists;
create policy "public select" on public.runoff_finalists for select using (true);
-- Igual que votes: se puede insertar, no leer.
drop policy if exists "public insert" on public.runoff_votes;
create policy "public insert" on public.runoff_votes for insert with check (true);

-- security definer: tiene que poder leer votes (que la anon key no puede leer) para validar vote_id.
create or replace function public.runoff_votes_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select s.runoff_open from public.settings s where s.id = 1), false) then
    raise exception 'La segunda vuelta está cerrada' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.runoff_finalists f
    where f.award_id = new.award_id and f.candidate_id = new.candidate_id
  ) then
    raise exception 'Ese candidato no está en la segunda vuelta' using errcode = 'P0001';
  end if;
  if new.vote_id is not null and not exists (
    select 1 from public.votes v
    where v.id = new.vote_id and v.award_id = new.award_id and v.candidate_id = new.candidate_id
  ) then
    raise exception 'Esa frase o video no corresponde a ese candidato' using errcode = 'P0001';
  end if;
  select a.title into new.award_title from public.awards a where a.id = new.award_id;
  select c.name into new.candidate_name from public.candidates c where c.id = new.candidate_id;
  if new.voter_name = new.candidate_name then
    raise exception 'No te podés votar a vos mismo' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.runoff_votes_check() from public, anon, authenticated;

drop trigger if exists runoff_votes_check on public.runoff_votes;
create trigger runoff_votes_check
before insert or update on public.runoff_votes
for each row execute function public.runoff_votes_check();

-- Table Editor → segunda_vuelta_legible
create or replace view public.segunda_vuelta_legible
with (security_invoker = on) as
select
  r.created_at     as fecha,
  r.voter_name     as votante,
  r.award_title    as premio,
  r.candidate_name as votado
from public.runoff_votes r
order by r.created_at, r.voter_name;

-- ---------- Premios con nominados (Video y Sticker del año) ----------
-- El admin carga los videos/stickers y dice de quién es cada uno; se vota el video o sticker,
-- y el voto suma para su dueño. En estos premios sí se puede votar lo propio.
alter table public.awards add column if not exists nominated boolean not null default false;

create table if not exists public.nominations (
  id            uuid primary key default gen_random_uuid(),
  award_id      uuid not null references public.awards(id) on delete cascade,
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  media_type    text not null check (media_type in ('image', 'video')),
  media_url     text not null,
  sort_order    int  not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists nominations_award_idx on public.nominations (award_id);
create index if not exists nominations_candidate_idx on public.nominations (candidate_id);

-- Finalistas de la segunda vuelta en estos premios: son nominados, no personas.
create table if not exists public.runoff_nominees (
  award_id       uuid not null references public.awards(id) on delete cascade,
  nomination_id  uuid primary key references public.nominations(id) on delete cascade
);
create index if not exists runoff_nominees_award_idx on public.runoff_nominees (award_id);

alter table public.votes add column if not exists nomination_id uuid references public.nominations(id) on delete cascade;
alter table public.runoff_votes add column if not exists nomination_id uuid references public.nominations(id) on delete cascade;
create index if not exists votes_nomination_idx on public.votes (nomination_id);
create index if not exists runoff_votes_nomination_idx on public.runoff_votes (nomination_id);

alter table public.nominations     enable row level security;
alter table public.runoff_nominees enable row level security;
drop policy if exists "public select" on public.nominations;
create policy "public select" on public.nominations for select using (true);
drop policy if exists "public select" on public.runoff_nominees;
create policy "public select" on public.runoff_nominees for select using (true);
grant select on public.nominations, public.runoff_nominees to anon, authenticated;

-- Reemplazan a las versiones de arriba: agregan los nominados.
create or replace function public.votes_fill_names()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_nominated boolean;
begin
  select a.title, a.nominated into new.award_title, is_nominated from public.awards a where a.id = new.award_id;
  if is_nominated then
    -- El dueño del voto sale del nominado, no de lo que mande el navegador.
    select n.candidate_id into new.candidate_id
    from public.nominations n where n.id = new.nomination_id and n.award_id = new.award_id;
    if not found then
      raise exception 'Ese nominado no está disponible' using errcode = 'P0001';
    end if;
  else
    new.nomination_id := null;
  end if;
  select c.name into new.candidate_name from public.candidates c where c.id = new.candidate_id;
  if new.nomination_id is null and new.voter_name = new.candidate_name then
    raise exception 'No te podés votar a vos mismo' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- security definer: tiene que poder leer votes (que la anon key no puede leer) para validar vote_id.
create or replace function public.runoff_votes_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_nominated boolean;
begin
  if not coalesce((select s.runoff_open from public.settings s where s.id = 1), false) then
    raise exception 'La segunda vuelta está cerrada' using errcode = 'P0001';
  end if;
  select a.title, a.nominated into new.award_title, is_nominated from public.awards a where a.id = new.award_id;
  if is_nominated then
    new.vote_id := null;
    select n.candidate_id into new.candidate_id
    from public.runoff_nominees f join public.nominations n on n.id = f.nomination_id
    where f.nomination_id = new.nomination_id and f.award_id = new.award_id;
    if not found then
      raise exception 'Ese nominado no está en la segunda vuelta' using errcode = 'P0001';
    end if;
  else
    new.nomination_id := null;
    if not exists (
      select 1 from public.runoff_finalists f
      where f.award_id = new.award_id and f.candidate_id = new.candidate_id
    ) then
      raise exception 'Ese candidato no está en la segunda vuelta' using errcode = 'P0001';
    end if;
    if new.vote_id is not null and not exists (
      select 1 from public.votes v
      where v.id = new.vote_id and v.award_id = new.award_id and v.candidate_id = new.candidate_id
    ) then
      raise exception 'Esa frase o video no corresponde a ese candidato' using errcode = 'P0001';
    end if;
  end if;
  select c.name into new.candidate_name from public.candidates c where c.id = new.candidate_id;
  if new.nomination_id is null and new.voter_name = new.candidate_name then
    raise exception 'No te podés votar a vos mismo' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.runoff_votes_check() from public, anon, authenticated;

-- ---------- Rewind del año (la fuente de la isla) ----------
create table if not exists public.recap_photos (
  id          uuid primary key default gen_random_uuid(),
  month       int  not null check (month between 1 and 12),
  url         text not null,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);
-- Sin policies a propósito: solo se lee y escribe por las API routes con ADMIN_KEY.
alter table public.recap_photos enable row level security;
alter table public.recap_photos add column if not exists caption text check (char_length(caption) <= 140);
alter table public.recap_photos add column if not exists media_type text not null default 'image' check (media_type in ('image','video'));

-- ---------- Realtime en settings ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'settings'
  ) then
    alter publication supabase_realtime add table public.settings;
  end if;
end $$;

-- ---------- Amigo invisible (aparte de los premios) ----------
-- Cada uno elige a quién le regala y deja una pista. Sin políticas: solo lo usa el servidor,
-- así nadie puede leer quién le regala a quién.
create table if not exists public.secret_gifts (
  giver_id      uuid primary key references public.candidates(id) on delete cascade,
  recipient_id  uuid not null references public.candidates(id) on delete cascade,
  clue          text not null check (char_length(clue) between 3 and 300),
  created_at    timestamptz not null default now(),
  check (giver_id <> recipient_id)
);
alter table public.secret_gifts enable row level security;
alter table public.secret_gifts drop constraint if exists secret_gifts_clue_check;
alter table public.secret_gifts add constraint secret_gifts_clue_check check (char_length(clue) between 3 and 1000);
-- Qué le regala (opcional): se ve en la gala cuando se descubre quién es.
alter table public.secret_gifts add column if not exists description text check (char_length(description) <= 200);
