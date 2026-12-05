-- =====================================================================
-- Phase 2: the SPA talks to Supabase directly. This migration adapts the
-- schema and defines the whole data API as SQL functions (RPC).
--
-- Security model
-- --------------
-- The browser uses the public anon key, so anything `anon` can do, anyone
-- on the internet can do. If the tables were readable, a single request
-- could list every retrospective with its name, its column names and its
-- secret word. Therefore:
--   * RLS is enabled on the three tables with NO policies, and every table
--     privilege is revoked from public/anon/authenticated: clients cannot
--     select, insert, update or delete rows directly. service_role keeps
--     its access for admin tooling.
--   * The only entry points are the SECURITY DEFINER functions below. Each
--     one needs the retrospective id and checks that the section or post it
--     touches belongs to that retrospective. Knowing a retrospective id (a
--     random UUID) is the capability, exactly like the old REST API.
--   * Every function runs with `search_path = ''` and fully-qualified
--     names, so callers cannot hijack name resolution.
--   * Internal helpers live in the `private` schema, which clients cannot
--     use (no USAGE on the schema, no EXECUTE on its functions).
--
-- Still NOT protected (as before; phase 4 = anonymous auth + RLS): user and
-- admin ids are client-generated strings, so whoever knows a retrospective
-- id can act as any participant of it, and get_retrospective returns the
-- secret word.
--
-- Errors: 'P0002' not found, '22023' invalid input, '55000' wrong state
-- (retrospective ended, messages or votes disabled).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Schema adjustments (safe on databases that already contain rows)
-- ---------------------------------------------------------------------

-- Prisma generated the ids in the application; the database does it now.
alter table public.retrospectives alter column id set default gen_random_uuid()::text;
alter table public.retrospective_sections alter column id set default gen_random_uuid()::text;
alter table public.retrospective_posts alter column id set default gen_random_uuid()::text;

-- Prisma stored UTC wall-clock times in TIMESTAMP columns. As TIMESTAMPTZ the
-- JSON sent to the browser carries an explicit offset (a bare
-- "2026-01-01T10:00:00" would be read as local time by `new Date()`).
alter table public.retrospectives alter column created_at drop default;

alter table public.retrospectives
  alter column created_at type timestamptz using created_at at time zone 'UTC',
  alter column end_date type timestamptz using end_date at time zone 'UTC';

alter table public.retrospectives alter column created_at set default now();

-- Posts had no timestamp, so their order was whatever the table returned.
-- Existing posts all get the migration time; ties are broken by id.
alter table public.retrospective_posts
  add column if not exists created_at timestamptz not null default now();

update public.retrospective_posts set votes = '{}' where votes is null;

alter table public.retrospective_posts
  alter column votes set default '{}',
  alter column votes set not null;


-- ---------------------------------------------------------------------
-- 2. No direct table access for clients
-- ---------------------------------------------------------------------

-- The SECURITY DEFINER functions below read the tables as the role running
-- this migration. RLS without policies hides every row, except from the
-- tables' owner and from roles with BYPASSRLS. Fail loudly here instead of
-- shipping an API that silently finds nothing.
do $$
declare
  v_table text;
begin
  if not (
    select r.rolsuper or r.rolbypassrls
      from pg_catalog.pg_roles r
     where r.rolname = current_user
  ) then
    foreach v_table in array array['retrospectives', 'retrospective_sections', 'retrospective_posts']
    loop
      if (
        select pg_catalog.pg_get_userbyid(c.relowner)
          from pg_catalog.pg_class c
         where c.oid = pg_catalog.to_regclass('public.' || v_table)
      ) <> current_user then
        raise exception 'public.% must be owned by %, the role that owns the API functions',
          v_table, current_user;
      end if;
    end loop;
  end if;
end
$$;

alter table public.retrospectives enable row level security;
alter table public.retrospective_sections enable row level security;
alter table public.retrospective_posts enable row level security;

revoke all on table
  public.retrospectives,
  public.retrospective_sections,
  public.retrospective_posts
from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Internal helpers (schema `private`, unreachable for clients)
-- ---------------------------------------------------------------------

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

-- Default column name for a 0-based position.
create or replace function private.default_section_name(p_position integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    (array['What went well?', 'What could be improved?', 'Action items'])[p_position + 1],
    'Untitled Section'
  );
$$;

-- allowMessages / allowVotes are on unless they are explicitly false.
create or replace function private.setting_enabled(p_settings jsonb, p_key text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_settings -> p_key) is distinct from 'false'::jsonb;
$$;

-- Validates a client-generated user or admin id. Ids are stored exactly as
-- sent, because the browser compares them with its own copy.
create or replace function private.assert_valid_user_id(p_user_id text, p_label text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_user_id is null or btrim(p_user_id) = '' or char_length(p_user_id) > 100 then
    raise exception '% must be between 1 and 100 characters', p_label
      using errcode = '22023';
  end if;
end;
$$;

-- Locks the retrospective row in SHARE mode, checks that it can be written
-- and returns its settings. SHARE lets posts and votes run in parallel, while
-- settings changes and end_retrospective (FOR UPDATE / UPDATE on the same
-- row) wait for them: nothing is written into a retrospective that has just
-- ended, and sections are never removed under a concurrent post or vote.
create or replace function private.lock_writable_retrospective(p_id text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_settings jsonb;
begin
  select r.status, r.settings
    into v_status, v_settings
    from public.retrospectives r
   where r.id = p_id
     for share;

  if not found then
    raise exception 'Retrospective not found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'Retrospective is no longer active' using errcode = '55000';
  end if;

  return v_settings;
end;
$$;

-- JSON shape of a post, shared by get_retrospective and create_post.
create or replace function private.post_json(p_post public.retrospective_posts)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (p_post).id,
    'section_id', (p_post).section_id,
    'user_id', (p_post).user_id,
    'content', (p_post).content,
    'votes', (p_post).votes,
    'created_at', (p_post).created_at
  );
$$;

revoke all on all functions in schema private from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 4. API (the only functions clients can execute)
-- ---------------------------------------------------------------------

create or replace function public.create_retrospective(
  p_name text,
  p_admin_id text,
  p_settings jsonb default '{}'::jsonb,
  p_secret_word text default null,
  p_sections_number integer default 3
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_settings jsonb := coalesce(p_settings, '{}'::jsonb);
  v_enable_password boolean;
  v_secret_word text;
  v_id text;
begin
  if v_name is null or v_name = '' or char_length(v_name) > 200 then
    raise exception 'Retrospective name must be between 1 and 200 characters'
      using errcode = '22023';
  end if;

  perform private.assert_valid_user_id(p_admin_id, 'Admin id');

  if p_sections_number is null or p_sections_number not between 1 and 4 then
    raise exception 'A retrospective has between 1 and 4 sections' using errcode = '22023';
  end if;

  if jsonb_typeof(v_settings) = 'null' then
    v_settings := '{}'::jsonb;
  elsif jsonb_typeof(v_settings) <> 'object' then
    raise exception 'Settings must be a JSON object' using errcode = '22023';
  end if;

  if coalesce(jsonb_typeof(v_settings -> 'enablePassword'), 'null') = 'null' then
    v_enable_password := false;
  elsif jsonb_typeof(v_settings -> 'enablePassword') = 'boolean' then
    v_enable_password := (v_settings ->> 'enablePassword')::boolean;
  else
    raise exception 'Setting enablePassword must be a boolean' using errcode = '22023';
  end if;

  -- Invariant kept by every function: settings.enablePassword is true
  -- exactly when secret_word is a non-empty string. A secret word sent with
  -- the password disabled is dropped.
  v_secret_word := case when v_enable_password then nullif(p_secret_word, '') end;

  if v_enable_password and v_secret_word is null then
    raise exception 'A secret word is required when the password is enabled'
      using errcode = '22023';
  end if;

  if char_length(v_secret_word) > 100 then
    raise exception 'The secret word can have at most 100 characters' using errcode = '22023';
  end if;

  v_settings := '{"allowVotes": true, "allowMessages": true}'::jsonb
    || (v_settings - 'enablePassword')
    || jsonb_build_object('enablePassword', v_secret_word is not null);

  insert into public.retrospectives (name, admin_id, settings, secret_word, status)
  values (v_name, p_admin_id, v_settings, v_secret_word, 'active')
  returning id into v_id;

  insert into public.retrospective_sections (retrospective_id, sort_order, name)
  select v_id, g.i, private.default_section_name(g.i)
    from generate_series(0, p_sections_number - 1) as g(i);

  return v_id;
end;
$$;

revoke all on function public.create_retrospective(text, text, jsonb, text, integer)
  from public, anon, authenticated;
grant execute on function public.create_retrospective(text, text, jsonb, text, integer)
  to anon, authenticated, service_role;
comment on function public.create_retrospective(text, text, jsonb, text, integer) is
  'Creates an active retrospective with 1-4 default sections and returns its id.';


create or replace function public.get_retrospective(p_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'name', r.name,
    'admin_id', r.admin_id,
    'created_at', r.created_at,
    'end_date', r.end_date,
    'settings', r.settings,
    -- Still sent to every participant because the join dialog compares it in
    -- the browser. Phase 4 (anonymous auth + RLS) moves that check here.
    'secret_word', r.secret_word,
    'status', r.status,
    'sections', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', s.id,
            'retrospective_id', s.retrospective_id,
            'name', s.name,
            'sort_order', s.sort_order,
            'posts', coalesce(
              (
                select jsonb_agg(private.post_json(p) order by p.created_at, p.id)
                  from public.retrospective_posts p
                 where p.section_id = s.id
              ),
              '[]'::jsonb
            )
          )
          order by s.sort_order, s.id
        )
          from public.retrospective_sections s
         where s.retrospective_id = r.id
      ),
      '[]'::jsonb
    )
  )
  from public.retrospectives r
  where r.id = p_id;
$$;

revoke all on function public.get_retrospective(text) from public, anon, authenticated;
grant execute on function public.get_retrospective(text) to anon, authenticated, service_role;
comment on function public.get_retrospective(text) is
  'Returns a retrospective with its sections and posts as JSON, or NULL when it does not exist.';


create or replace function public.set_retrospective_admin(p_id text, p_admin_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_valid_user_id(p_admin_id, 'Admin id');

  -- Allowed in any status: the host can change while the summary is shown.
  update public.retrospectives
     set admin_id = p_admin_id
   where id = p_id;

  if not found then
    raise exception 'Retrospective not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_retrospective_admin(text, text) from public, anon, authenticated;
grant execute on function public.set_retrospective_admin(text, text)
  to anon, authenticated, service_role;
comment on function public.set_retrospective_admin(text, text) is
  'Records the participant id of the new host.';


create or replace function public.end_retrospective(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Idempotent: ending twice keeps the first end date.
  update public.retrospectives
     set status = 'ended',
         end_date = coalesce(end_date, now())
   where id = p_id;

  if not found then
    raise exception 'Retrospective not found' using errcode = 'P0002';
  end if;

  return public.get_retrospective(p_id);
end;
$$;

revoke all on function public.end_retrospective(text) from public, anon, authenticated;
grant execute on function public.end_retrospective(text) to anon, authenticated, service_role;
comment on function public.end_retrospective(text) is
  'Marks a retrospective as ended (keeping the first end date) and returns it as JSON.';


create or replace function public.update_retrospective_settings(
  p_id text,
  p_settings jsonb default null,
  p_secret_word text default null,
  p_sections_number integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_settings jsonb;
  v_section_count integer;
  v_max_sort_order integer;
begin
  -- FOR UPDATE serializes settings changes with each other and with posts and
  -- votes (which hold the row FOR SHARE).
  select r.status, r.settings
    into v_status, v_settings
    from public.retrospectives r
   where r.id = p_id
     for update;

  if not found then
    raise exception 'Retrospective not found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'Retrospective is no longer active' using errcode = '55000';
  end if;

  -- Validate every argument before writing anything.
  if p_settings is not null and jsonb_typeof(p_settings) not in ('object', 'null') then
    raise exception 'Settings must be a JSON object' using errcode = '22023';
  end if;

  if char_length(p_secret_word) > 100 then
    raise exception 'The secret word can have at most 100 characters' using errcode = '22023';
  end if;

  if p_sections_number is not null and p_sections_number not between 1 and 4 then
    raise exception 'A retrospective has between 1 and 4 sections' using errcode = '22023';
  end if;

  -- Settings are merged key by key. enablePassword is never taken from the
  -- client: it follows the secret word.
  if jsonb_typeof(p_settings) = 'object' then
    v_settings := v_settings || (p_settings - 'enablePassword');
  end if;

  -- A non-empty secret word turns the join prompt on, an empty one turns it
  -- off (what `main` did; the REST API had lost it).
  if p_secret_word is not null then
    v_settings := v_settings || jsonb_build_object('enablePassword', p_secret_word <> '');
  end if;

  update public.retrospectives
     set settings = v_settings,
         secret_word = case
           when p_secret_word is null then secret_word
           else nullif(p_secret_word, '')
         end
   where id = p_id;

  if p_sections_number is not null then
    select count(*), max(s.sort_order)
      into v_section_count, v_max_sort_order
      from public.retrospective_sections s
     where s.retrospective_id = p_id;

    if p_sections_number > v_section_count then
      -- New sections go after the last one and are named by their absolute
      -- position: growing 3 -> 4 adds 'Untitled Section', not a second
      -- 'What went well?' (the old REST API did that).
      insert into public.retrospective_sections (retrospective_id, sort_order, name)
      select p_id,
             coalesce(v_max_sort_order, -1) + 1 + g.i,
             private.default_section_name(v_section_count + g.i)
        from generate_series(0, p_sections_number - v_section_count - 1) as g(i);
    elsif p_sections_number < v_section_count then
      -- Keep the first p_sections_number sections; the rest go together with
      -- their posts (ON DELETE CASCADE).
      delete from public.retrospective_sections s
       where s.retrospective_id = p_id
         and s.id not in (
           select kept.id
             from public.retrospective_sections kept
            where kept.retrospective_id = p_id
            order by kept.sort_order, kept.id
            limit p_sections_number
         );
    end if;
  end if;
end;
$$;

revoke all on function public.update_retrospective_settings(text, jsonb, text, integer)
  from public, anon, authenticated;
grant execute on function public.update_retrospective_settings(text, jsonb, text, integer)
  to anon, authenticated, service_role;
comment on function public.update_retrospective_settings(text, jsonb, text, integer) is
  'Merges settings, sets or clears the secret word and resizes the sections (1-4); NULL arguments are left unchanged.';


create or replace function public.update_section_name(
  p_retrospective_id text,
  p_section_id text,
  p_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
begin
  perform private.lock_writable_retrospective(p_retrospective_id);

  if v_name is null or v_name = '' or char_length(v_name) > 200 then
    raise exception 'Section name must be between 1 and 200 characters' using errcode = '22023';
  end if;

  update public.retrospective_sections
     set name = v_name
   where id = p_section_id
     and retrospective_id = p_retrospective_id;

  if not found then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_section_name(text, text, text)
  from public, anon, authenticated;
grant execute on function public.update_section_name(text, text, text)
  to anon, authenticated, service_role;
comment on function public.update_section_name(text, text, text) is
  'Renames a section of an active retrospective.';


create or replace function public.create_post(
  p_retrospective_id text,
  p_section_id text,
  p_user_id text,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
  v_post public.retrospective_posts;
begin
  v_settings := private.lock_writable_retrospective(p_retrospective_id);

  if not private.setting_enabled(v_settings, 'allowMessages') then
    raise exception 'Messages are disabled in this retrospective' using errcode = '55000';
  end if;

  perform private.assert_valid_user_id(p_user_id, 'User id');

  -- The content is base64 ciphertext: stored as is, only its size is checked.
  if p_content is null or p_content = '' or char_length(p_content) > 10000 then
    raise exception 'Post content must be between 1 and 10000 characters' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from public.retrospective_sections s
     where s.id = p_section_id
       and s.retrospective_id = p_retrospective_id
  ) then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;

  insert into public.retrospective_posts (section_id, user_id, content)
  values (p_section_id, p_user_id, p_content)
  returning * into v_post;

  return private.post_json(v_post);
end;
$$;

revoke all on function public.create_post(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_post(text, text, text, text)
  to anon, authenticated, service_role;
comment on function public.create_post(text, text, text, text) is
  'Adds an encrypted post to a section of an active retrospective and returns it as JSON.';


create or replace function public.delete_post(p_retrospective_id text, p_post_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
begin
  v_settings := private.lock_writable_retrospective(p_retrospective_id);

  if not private.setting_enabled(v_settings, 'allowMessages') then
    raise exception 'Messages are disabled in this retrospective' using errcode = '55000';
  end if;

  -- Only posts of this retrospective. A missing post is not an error: the UI
  -- removes posts optimistically and may send the same delete twice.
  delete from public.retrospective_posts p
   using public.retrospective_sections s
   where p.id = p_post_id
     and s.id = p.section_id
     and s.retrospective_id = p_retrospective_id;
end;
$$;

revoke all on function public.delete_post(text, text) from public, anon, authenticated;
grant execute on function public.delete_post(text, text) to anon, authenticated, service_role;
comment on function public.delete_post(text, text) is
  'Deletes a post of an active retrospective; deleting a missing post does nothing.';


create or replace function public.add_vote(
  p_retrospective_id text,
  p_post_id text,
  p_user_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
  v_author_id text;
begin
  v_settings := private.lock_writable_retrospective(p_retrospective_id);

  if not private.setting_enabled(v_settings, 'allowVotes') then
    raise exception 'Votes are disabled in this retrospective' using errcode = '55000';
  end if;

  perform private.assert_valid_user_id(p_user_id, 'User id');

  select p.user_id
    into v_author_id
    from public.retrospective_posts p
    join public.retrospective_sections s on s.id = p.section_id
   where p.id = p_post_id
     and s.retrospective_id = p_retrospective_id;

  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  if v_author_id = p_user_id then
    raise exception 'Users cannot vote their own posts' using errcode = '22023';
  end if;

  -- One atomic statement: the condition is re-checked on the latest row
  -- version under the row lock, so concurrent votes are never lost and the
  -- same user is never added twice.
  update public.retrospective_posts p
     set votes = array_append(p.votes, p_user_id)
   where p.id = p_post_id
     and not (p_user_id = any (p.votes));
end;
$$;

revoke all on function public.add_vote(text, text, text) from public, anon, authenticated;
grant execute on function public.add_vote(text, text, text) to anon, authenticated, service_role;
comment on function public.add_vote(text, text, text) is
  'Adds a participant vote to a post (idempotent; authors cannot vote their own posts).';


create or replace function public.remove_vote(
  p_retrospective_id text,
  p_post_id text,
  p_user_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
begin
  v_settings := private.lock_writable_retrospective(p_retrospective_id);

  if not private.setting_enabled(v_settings, 'allowVotes') then
    raise exception 'Votes are disabled in this retrospective' using errcode = '55000';
  end if;

  perform private.assert_valid_user_id(p_user_id, 'User id');

  -- Atomic, like add_vote. Removing a vote that is not there is a no-op.
  update public.retrospective_posts p
     set votes = array_remove(p.votes, p_user_id)
    from public.retrospective_sections s
   where p.id = p_post_id
     and s.id = p.section_id
     and s.retrospective_id = p_retrospective_id;

  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.remove_vote(text, text, text) from public, anon, authenticated;
grant execute on function public.remove_vote(text, text, text) to anon, authenticated, service_role;
comment on function public.remove_vote(text, text, text) is
  'Removes a participant vote from a post.';
