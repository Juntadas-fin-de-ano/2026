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
  created_at   timestamptz not null default now()
);

-- ---------- Votos ----------
create table if not exists public.votes (
  id            uuid primary key default gen_random_uuid(),
  award_id      uuid not null references public.awards(id) on delete cascade,
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  voter_name    text,
  content_type  text not null default 'none'
                check (content_type in ('text', 'image', 'video', 'link', 'none')),
  text          text,
  media_url     text,
  featured      boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists votes_award_idx on public.votes (award_id);
create index if not exists votes_candidate_idx on public.votes (candidate_id);

-- ---------- Settings (una sola fila, id = 1) ----------
create table if not exists public.settings (
  id                int primary key default 1 check (id = 1),
  voting_open       boolean not null default true,
  show_award_index  int not null default 0,
  show_step         int not null default 0,
  updated_at        timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- RLS: permisivo a propósito ----------
-- No hay usuarios. Cualquiera con la anon key puede leer y votar.
-- Las escrituras de admin pasan por /api/admin (que valida ADMIN_KEY),
-- pero esa ruta usa la misma anon key, así que las políticas también
-- permiten update/delete. Para una juntada entre amigos alcanza y sobra.
alter table public.candidates enable row level security;
alter table public.awards     enable row level security;
alter table public.votes      enable row level security;
alter table public.settings   enable row level security;

drop policy if exists "public select" on public.candidates;
drop policy if exists "public write"  on public.candidates;
create policy "public select" on public.candidates for select using (true);
create policy "public write"  on public.candidates for all using (true) with check (true);

drop policy if exists "public select" on public.awards;
drop policy if exists "public write"  on public.awards;
create policy "public select" on public.awards for select using (true);
create policy "public write"  on public.awards for all using (true) with check (true);

drop policy if exists "public select" on public.votes;
drop policy if exists "public insert" on public.votes;
drop policy if exists "public write"  on public.votes;
create policy "public select" on public.votes for select using (true);
create policy "public insert" on public.votes for insert with check (true);
create policy "public write"  on public.votes for all using (true) with check (true);

drop policy if exists "public select" on public.settings;
drop policy if exists "public write"  on public.settings;
create policy "public select" on public.settings for select using (true);
create policy "public write"  on public.settings for all using (true) with check (true);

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
