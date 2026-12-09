-- =====================================================================
-- Retrospectives are short-lived. Delete:
-- * ended ones 10 minutes after they ended (time to read and export the
--   summary), and
-- * ones that never ended 6 hours after they were created (abandoned).
-- Their sections, posts and categories go with them (ON DELETE CASCADE).
--
-- pg_cron runs the cleanup every minute. Where pg_cron is not available
-- (PGlite in tests/db) only the function is created.
-- =====================================================================

create or replace function private.delete_expired_retrospectives()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from public.retrospectives r
   where (r.status = 'ended'
          -- Rows from before end_date was always set fall back to the creation time.
          and coalesce(r.end_date, r.created_at) < now() - interval '10 minutes')
      or (r.status <> 'ended' and r.created_at < now() - interval '6 hours');

  get diagnostics deleted = row_count;
  return deleted;
end
$$;

revoke all on function private.delete_expired_retrospectives() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;

    -- Scheduling a job name that already exists updates that job.
    perform cron.schedule(
      'delete-expired-retrospectives',
      '* * * * *',
      'select private.delete_expired_retrospectives()'
    );
  end if;
end
$$;
