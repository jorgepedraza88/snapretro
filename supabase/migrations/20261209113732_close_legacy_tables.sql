-- =====================================================================
-- Close the legacy CamelCase tables to the API roles.
--
-- Databases migrated with the first Prisma schema still have
-- "Retrospective", "RetrospectiveSection" and "RetrospectivePost".
-- Supabase exposes every table in `public` through its REST API, and some
-- deployments gave them policies that let anyone read them, so the public
-- anon key could list every old retrospective, its password included.
--
-- Nothing reads them through the API: the old Next.js app uses Prisma,
-- connected as the table owner, which RLS does not apply to. So they are
-- closed like the current tables (20261130100100_rpc_api.sql): RLS on, no
-- policies, no privileges for public/anon/authenticated. Their rows stay as
-- they are. Databases without these tables are left alone.
-- =====================================================================

do $$
declare
  legacy_table text;
  legacy_policy record;
begin
  foreach legacy_table in array array['Retrospective', 'RetrospectiveSection', 'RetrospectivePost']
  loop
    continue when to_regclass(format('public.%I', legacy_table)) is null;

    for legacy_policy in
      select policyname from pg_policies
       where schemaname = 'public' and tablename = legacy_table
    loop
      execute format('drop policy %I on public.%I', legacy_policy.policyname, legacy_table);
    end loop;

    execute format('alter table public.%I enable row level security', legacy_table);
    execute format(
      'revoke all on table public.%I from public, anon, authenticated', legacy_table
    );
  end loop;
end
$$;
