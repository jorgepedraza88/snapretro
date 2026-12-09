-- =====================================================================
-- Card sorting: the host asks an AI to stack duplicate posts and to group
-- each column's posts by topic. Posts never change columns: a category
-- belongs to one section and only holds posts of that section.
--
-- Same security model as 20261130100100_rpc_api.sql (RLS without policies,
-- SECURITY DEFINER functions with an empty search_path, knowing the
-- retrospective id is the capability).
--
-- The AI writes the category names from the posts, so they are user
-- content too: the browser encrypts them with the retrospective's key
-- before saving them, like posts. The database only stores ciphertext.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------

create table public.retrospective_categories (
  id text not null default gen_random_uuid()::text,
  section_id text not null,
  -- Encrypted, like retrospective_posts.content.
  name text not null,
  sort_order integer not null,
  constraint retrospective_categories_pkey primary key (id),
  constraint retrospective_categories_section_id_fkey
    foreign key (section_id) references public.retrospective_sections (id)
    on delete cascade on update cascade
);

create index retrospective_categories_section_id_idx
  on public.retrospective_categories (section_id);

-- category_id is NULL until the host sorts the cards, and for posts added after that.
-- duplicate_of is the post this one repeats, in the same category. Deleting the original
-- turns its duplicates back into standalone posts.
alter table public.retrospective_posts
  add column category_id text,
  add column duplicate_of text,
  add constraint retrospective_posts_category_id_fkey
    foreign key (category_id) references public.retrospective_categories (id)
    on delete set null on update cascade,
  add constraint retrospective_posts_duplicate_of_fkey
    foreign key (duplicate_of) references public.retrospective_posts (id)
    on delete set null on update cascade,
  add constraint retrospective_posts_duplicate_of_check check (duplicate_of <> id);

create index retrospective_posts_category_id_idx
  on public.retrospective_posts (category_id);

create index retrospective_posts_duplicate_of_idx
  on public.retrospective_posts (duplicate_of);

-- No direct access for clients, like the other tables.
alter table public.retrospective_categories enable row level security;

revoke all on table public.retrospective_categories from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Internal helpers
-- ---------------------------------------------------------------------

-- Posts now carry their category and the post they repeat.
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
    'created_at', (p_post).created_at,
    'category_id', (p_post).category_id,
    'duplicate_of', (p_post).duplicate_of
  );
$$;

-- One row per post listed in save_post_categories' argument, with the position of its
-- category in the list. Only called once the argument's shape has been validated.
create or replace function private.category_entries(p_categories jsonb)
returns table (category_position bigint, section_id text, post_id text, duplicate_of text)
language sql
immutable
set search_path = ''
as $$
  select c.position,
         c.value ->> 'section_id',
         e.value ->> 'id',
         e.value ->> 'duplicate_of'
    from jsonb_array_elements(p_categories) with ordinality as c(value, position),
         jsonb_array_elements(c.value -> 'posts') as e(value);
$$;

revoke all on all functions in schema private from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. API
-- ---------------------------------------------------------------------

-- Same as before, plus each section's categories (in order) and the new post fields.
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
            -- Empty until the host sorts the cards.
            'categories', coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object('id', c.id, 'name', c.name, 'sort_order', c.sort_order)
                  order by c.sort_order, c.id
                )
                  from public.retrospective_categories c
                 where c.section_id = s.id
              ),
              '[]'::jsonb
            ),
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


-- p_categories, in display order:
--   [{ "section_id": "...", "name": "<ciphertext>",
--      "posts": [{ "id": "...", "duplicate_of": "<post id>" | null }, ...] }, ...]
create or replace function public.save_post_categories(
  p_retrospective_id text,
  p_categories jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_category jsonb;
  v_position bigint;
  v_category_id text;
begin
  -- FOR UPDATE, like reorder_sections: saves run one at a time, never interleave with a resize
  -- (which deletes sections with their categories), and wait for the posts and votes in flight.
  select r.status
    into v_status
    from public.retrospectives r
   where r.id = p_retrospective_id
     for update;

  if not found then
    raise exception 'Retrospective not found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'Retrospective is no longer active' using errcode = '55000';
  end if;

  -- Validate everything before writing anything.
  if jsonb_typeof(p_categories) is distinct from 'array' then
    raise exception 'Categories must be a JSON array' using errcode = '22023';
  end if;

  if jsonb_array_length(p_categories) > 100 then
    raise exception 'A retrospective has at most 100 categories' using errcode = '22023';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_categories) as c(value)
     where jsonb_typeof(c.value) is distinct from 'object'
        or jsonb_typeof(c.value -> 'section_id') is distinct from 'string'
        or jsonb_typeof(c.value -> 'name') is distinct from 'string'
        or jsonb_typeof(c.value -> 'posts') is distinct from 'array'
        or char_length(c.value ->> 'name') not between 1 and 1000
  ) then
    raise exception 'Each category needs a section_id, a name (1-1000 characters) and a posts array'
      using errcode = '22023';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_categories) as c(value),
           jsonb_array_elements(c.value -> 'posts') as e(value)
     where jsonb_typeof(e.value) is distinct from 'object'
        or jsonb_typeof(e.value -> 'id') is distinct from 'string'
        or coalesce(jsonb_typeof(e.value -> 'duplicate_of'), 'null') not in ('string', 'null')
  ) then
    raise exception 'Each post needs an id and, for a duplicate, the id of the post it repeats'
      using errcode = '22023';
  end if;

  if exists (
    select 1
      from private.category_entries(p_categories) e
     group by e.post_id
    having count(*) > 1
  ) then
    raise exception 'A post can only be in one category' using errcode = '22023';
  end if;

  -- A duplicate points to another post of its category that is not a duplicate itself: the
  -- board shows one stack per original, never chains.
  if exists (
    select 1
      from private.category_entries(p_categories) d
     where d.duplicate_of is not null
       and not exists (
         select 1
           from private.category_entries(p_categories) o
          where o.category_position = d.category_position
            and o.post_id = d.duplicate_of
            and o.post_id <> d.post_id
            and o.duplicate_of is null
       )
  ) then
    raise exception 'A duplicate must point to another post of its category that is not a duplicate'
      using errcode = '22023';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_categories) as c(value)
     where not exists (
       select 1
         from public.retrospective_sections s
        where s.id = c.value ->> 'section_id'
          and s.retrospective_id = p_retrospective_id
     )
  ) then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;

  -- Start over: the previous categories go (ON DELETE SET NULL empties category_id) and so do
  -- the previous duplicate links.
  delete from public.retrospective_categories c
   using public.retrospective_sections s
   where s.id = c.section_id
     and s.retrospective_id = p_retrospective_id;

  update public.retrospective_posts p
     set duplicate_of = null
    from public.retrospective_sections s
   where s.id = p.section_id
     and s.retrospective_id = p_retrospective_id
     and p.duplicate_of is not null;

  for v_category, v_position in
    select c.value, c.position
      from jsonb_array_elements(p_categories) with ordinality as c(value, position)
  loop
    insert into public.retrospective_categories (section_id, name, sort_order)
    values (v_category ->> 'section_id', v_category ->> 'name', v_position - 1)
    returning id into v_category_id;

    -- Only posts of the category's own section: sorting never moves a post to another column.
    -- Other ids (e.g. a post deleted while the AI was working) are skipped.
    update public.retrospective_posts p
       set category_id = v_category_id
     where p.section_id = v_category ->> 'section_id'
       and p.id in (
         select e.value ->> 'id'
           from jsonb_array_elements(v_category -> 'posts') as e(value)
       );
  end loop;

  -- Duplicates whose original was skipped stay standalone posts.
  update public.retrospective_posts p
     set duplicate_of = e.duplicate_of
    from private.category_entries(p_categories) e
    join public.retrospective_posts original on original.id = e.duplicate_of
   where p.id = e.post_id
     and p.section_id = e.section_id
     and p.category_id = original.category_id;
end;
$$;

revoke all on function public.save_post_categories(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_post_categories(text, jsonb)
  to anon, authenticated, service_role;
comment on function public.save_post_categories(text, jsonb) is
  'Replaces the categories of an active retrospective (encrypted names, order, posts and duplicates); an empty list ungroups every column.';
