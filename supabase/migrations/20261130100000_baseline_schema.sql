-- =====================================================================
-- Baseline: the schema Prisma left behind (prisma/migrations, final
-- state after 20251227085845_add_name).
--
-- * On a database that was already migrated with Prisma this file is a
--   no-op: every table, index and foreign key is created only if it is
--   missing, with the same names Prisma used.
-- * On a fresh database it creates that same schema, so the following
--   migrations always start from one known shape.
--
-- It deliberately does NOT touch the legacy CamelCase tables
-- ("Retrospective", "RetrospectiveSection", "RetrospectivePost") that older
-- deployments may still have: their data is left as it is.
-- =====================================================================

create table if not exists public.retrospectives (
  id text not null,
  admin_id text not null,
  created_at timestamp(3) not null default current_timestamp,
  end_date timestamp(3),
  settings jsonb not null default '{}',
  secret_word text,
  status text not null,
  name text not null,
  constraint retrospectives_pkey primary key (id)
);

create table if not exists public.retrospective_sections (
  id text not null,
  sort_order integer not null,
  retrospective_id text not null,
  name text not null,
  constraint retrospective_sections_pkey primary key (id)
);

create table if not exists public.retrospective_posts (
  id text not null,
  section_id text not null,
  user_id text not null,
  content text not null,
  votes text[],
  constraint retrospective_posts_pkey primary key (id)
);

create index if not exists retrospectives_admin_id_idx
  on public.retrospectives (admin_id);

create index if not exists retrospective_sections_retrospective_id_idx
  on public.retrospective_sections (retrospective_id);

create index if not exists retrospective_posts_section_id_idx
  on public.retrospective_posts (section_id);

create index if not exists retrospective_posts_user_id_idx
  on public.retrospective_posts (user_id);

-- ADD CONSTRAINT has no IF NOT EXISTS: check pg_constraint first.
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'retrospective_sections_retrospective_id_fkey'
      and conrelid = 'public.retrospective_sections'::regclass
  ) then
    alter table public.retrospective_sections
      add constraint retrospective_sections_retrospective_id_fkey
      foreign key (retrospective_id) references public.retrospectives (id)
      on delete cascade on update cascade;
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'retrospective_posts_section_id_fkey'
      and conrelid = 'public.retrospective_posts'::regclass
  ) then
    alter table public.retrospective_posts
      add constraint retrospective_posts_section_id_fkey
      foreign key (section_id) references public.retrospective_sections (id)
      on delete cascade on update cascade;
  end if;
end
$$;
