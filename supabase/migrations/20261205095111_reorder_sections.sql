-- =====================================================================
-- Column order: the host can rearrange the sections of a retrospective.
-- Same security model as 20261130100100_rpc_api.sql (SECURITY DEFINER,
-- empty search_path, knowing the retrospective id is the capability).
-- =====================================================================

create or replace function public.reorder_sections(
  p_retrospective_id text,
  p_section_ids text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_section_count integer;
  v_listed_count integer;
begin
  -- FOR UPDATE, like update_retrospective_settings: reorders run one at a time
  -- and never interleave with a resize, which adds or deletes sections.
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

  select count(*),
         count(*) filter (where s.id = any (p_section_ids))
    into v_section_count, v_listed_count
    from public.retrospective_sections s
   where s.retrospective_id = p_retrospective_id;

  -- The list must name every section of the retrospective exactly once: as
  -- many ids as sections, and every section among them. A stale list (a
  -- column was added or removed meanwhile) is rejected, never half applied.
  if p_section_ids is null
     or array_ndims(p_section_ids) is distinct from 1
     or cardinality(p_section_ids) <> v_section_count
     or v_listed_count <> v_section_count
  then
    raise exception 'The new order must list every section of the retrospective exactly once'
      using errcode = '22023';
  end if;

  -- Positions become 0..n-1, so growing (appends after the last section) and
  -- shrinking (keeps the first ones) follow the new order.
  update public.retrospective_sections s
     set sort_order = o.position - 1
    from unnest(p_section_ids) with ordinality as o(id, position)
   where s.id = o.id
     and s.retrospective_id = p_retrospective_id
     and s.sort_order is distinct from o.position - 1;
end;
$$;

revoke all on function public.reorder_sections(text, text[]) from public, anon, authenticated;
grant execute on function public.reorder_sections(text, text[])
  to anon, authenticated, service_role;
comment on function public.reorder_sections(text, text[]) is
  'Sets the column order of an active retrospective; the list must contain each of its sections once.';
