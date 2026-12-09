// Database tests for the Supabase RPC API defined in supabase/migrations.
// They run the real migrations in PGlite (PostgreSQL compiled to WASM), so no Docker or
// Supabase stack is needed:
//   node --test tests/db/rpc-api.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

interface Migration {
  file: string;
  sql: string;
}

const MIGRATIONS_DIR = new URL('../../supabase/migrations/', import.meta.url);

const MIGRATIONS: Migration[] = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => ({ file, sql: readFileSync(new URL(file, MIGRATIONS_DIR), 'utf8') }));

const API_FUNCTIONS = [
  'add_vote',
  'create_post',
  'create_retrospective',
  'delete_post',
  'end_retrospective',
  'get_retrospective',
  'remove_vote',
  'reorder_sections',
  'save_post_categories',
  'set_retrospective_admin',
  'update_retrospective_settings',
  'update_section_name'
];

const TABLES = [
  'retrospectives',
  'retrospective_sections',
  'retrospective_posts',
  'retrospective_categories'
];

// What a Supabase project has before any migration runs: the API roles (service_role
// bypasses RLS) and default privileges that grant them everything created in `public`.
const SUPABASE_BOOTSTRAP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

type Role = 'anon' | 'authenticated' | 'service_role';

async function applyMigration(db: PGlite, migration: Migration) {
  try {
    await db.exec(migration.sql);
  } catch (error) {
    throw new Error(`Migration ${migration.file} failed: ${(error as Error).message}`);
  }
}

async function createDatabase(migrationCount = MIGRATIONS.length): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  for (const migration of MIGRATIONS.slice(0, migrationCount)) {
    await applyMigration(db, migration);
  }
  return db;
}

// Runs a statement as a client role, the way PostgREST does for a request.
async function queryAs<T>(db: PGlite, role: Role, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    const result = await tx.query<T>(sql, params);
    return result.rows;
  });
}

// Calls an API function with named arguments, like supabase.rpc(fn, args). Objects are sent
// as JSON text; arrays as they are, so PGlite serializes them for the parameter's type (text[]
// or jsonb). Undefined arguments are left out so the SQL defaults apply.
async function rpc<T = unknown>(
  db: PGlite,
  fn: string,
  args: Record<string, unknown>,
  role: Role = 'anon'
): Promise<T> {
  const entries = Object.entries(args).filter(([, value]) => value !== undefined);
  const call = entries.map(([name], index) => `${name} => $${index + 1}`).join(', ');
  const params = entries.map(([, value]) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? JSON.stringify(value)
      : value
  );
  const rows = await queryAs<{ result: T }>(
    db,
    role,
    `select public.${fn}(${call}) as result`,
    params
  );
  return rows[0].result;
}

async function assertSqlState(promise: Promise<unknown>, code: string, message?: RegExp) {
  await assert.rejects(promise, (error: unknown) => {
    const { code: actual, message: text = '' } = error as { code?: string; message?: string };
    assert.equal(actual, code, `expected SQLSTATE ${code}, got ${actual}: ${text}`);
    if (message) {
      assert.match(text, message);
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Domain helpers
// ---------------------------------------------------------------------------

interface PostJson {
  id: string;
  section_id: string;
  user_id: string;
  content: string;
  votes: string[];
  created_at: string;
  category_id: string | null;
  duplicate_of: string | null;
}

interface CategoryJson {
  id: string;
  name: string;
  sort_order: number;
}

interface SectionJson {
  id: string;
  retrospective_id: string;
  name: string;
  sort_order: number;
  categories: CategoryJson[];
  posts: PostJson[];
}

interface RetrospectiveJson {
  id: string;
  name: string;
  admin_id: string;
  created_at: string;
  end_date: string | null;
  settings: Record<string, unknown>;
  secret_word: string | null;
  status: string;
  sections: SectionJson[];
}

const ADMIN = 'user_admin000001';
const ALICE = 'user_alice000001';
const BOB = 'user_bob00000001';
const CIPHERTEXT = 'bm9uY2UrY2lwaGVydGV4dA==';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function createRetrospective(db: PGlite, args: Record<string, unknown> = {}) {
  return rpc<string>(db, 'create_retrospective', {
    p_name: 'Sprint 42',
    p_admin_id: ADMIN,
    p_settings: { timer: 300, enableChat: true, enablePassword: false },
    ...args
  });
}

async function getRetrospective(db: PGlite, id: string): Promise<RetrospectiveJson> {
  const retrospective = await rpc<RetrospectiveJson | null>(db, 'get_retrospective', { p_id: id });
  assert.ok(retrospective, `retrospective ${id} should exist`);
  return retrospective;
}

function createPost(
  db: PGlite,
  retrospectiveId: string,
  sectionId: string,
  userId = ALICE,
  content = CIPHERTEXT
) {
  return rpc<PostJson>(db, 'create_post', {
    p_retrospective_id: retrospectiveId,
    p_section_id: sectionId,
    p_user_id: userId,
    p_content: content
  });
}

function vote(
  db: PGlite,
  fn: 'add_vote' | 'remove_vote',
  retroId: string,
  postId: string,
  userId: string
) {
  return rpc(db, fn, { p_retrospective_id: retroId, p_post_id: postId, p_user_id: userId });
}

function updateSettings(db: PGlite, id: string, args: Record<string, unknown>) {
  return rpc(db, 'update_retrospective_settings', { p_id: id, ...args });
}

function reorderSections(db: PGlite, retroId: string, sectionIds: unknown) {
  return rpc(db, 'reorder_sections', { p_retrospective_id: retroId, p_section_ids: sectionIds });
}

function savePostCategories(db: PGlite, retroId: string, categories: unknown) {
  return rpc(db, 'save_post_categories', {
    p_retrospective_id: retroId,
    p_categories: categories
  });
}

function sectionOrder(retrospective: RetrospectiveJson) {
  return retrospective.sections.map((section) => [section.sort_order, section.id]);
}

function findPost(retrospective: RetrospectiveJson, postId: string) {
  return retrospective.sections
    .flatMap((section) => section.posts)
    .find((post) => post.id === postId);
}

function assertIsoTimestamp(value: unknown) {
  assert.equal(typeof value, 'string');
  assert.match(value as string, ISO_TIMESTAMP);
  // The browser builds dates with `new Date(value)`: it must parse.
  assert.ok(!Number.isNaN(new Date(value as string).getTime()), `${value} should parse as a date`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Migrations
// ---------------------------------------------------------------------------

describe('migrations', () => {
  it('apply on an empty database and create the tables', async () => {
    const db = await createDatabase();
    try {
      const { rows } = await db.query<{ table_name: string }>(
        `select table_name from information_schema.tables
          where table_schema = 'public' order by table_name`
      );
      assert.deepEqual(
        rows.map((row) => row.table_name),
        [
          'retrospective_categories',
          'retrospective_posts',
          'retrospective_sections',
          'retrospectives'
        ]
      );
    } finally {
      await db.close();
    }
  });

  it('baseline is a no-op when the schema already exists', async () => {
    const db = await createDatabase(1);
    try {
      await applyMigration(db, MIGRATIONS[0]);
      for (const migration of MIGRATIONS.slice(1)) {
        await applyMigration(db, migration);
      }
      assert.match(await createRetrospective(db), UUID);
    } finally {
      await db.close();
    }
  });

  it('upgrades a Prisma-migrated database, keeping its rows and the legacy tables', async () => {
    const db = new PGlite();
    try {
      await db.exec(SUPABASE_BOOTSTRAP);
      // A table of the old CamelCase schema: the migrations must keep its rows.
      await db.exec(`
        create table "Retrospective" (id text primary key, "adminName" text);
        insert into "Retrospective" values ('old-retro', 'Ada');
      `);
      await applyMigration(db, MIGRATIONS[0]);
      // Rows as Prisma wrote them: text ids, UTC wall-clock TIMESTAMP, NULL votes.
      await db.exec(`
        insert into public.retrospectives
          (id, admin_id, created_at, end_date, settings, secret_word, status, name)
        values
          ('legacy-retro', 'user_legacy', '2026-01-01 10:00:00', null,
           '{"timer": 300, "allowVotes": true, "allowMessages": true, "enablePassword": false}',
           null, 'active', 'Legacy retro');
        insert into public.retrospective_sections (id, sort_order, retrospective_id, name)
        values ('legacy-section', 0, 'legacy-retro', 'What went well?');
        insert into public.retrospective_posts (id, section_id, user_id, content, votes)
        values ('legacy-post', 'legacy-section', 'user_legacy', 'legacy-ciphertext', null);
      `);
      for (const migration of MIGRATIONS.slice(1)) {
        await applyMigration(db, migration);
      }

      const { rows: retroRows } = await db.query<{ created_at_utc: string; type: string }>(
        `select (created_at at time zone 'UTC')::text as created_at_utc,
                pg_typeof(created_at)::text as type
           from public.retrospectives where id = 'legacy-retro'`
      );
      assert.deepEqual(retroRows[0], {
        created_at_utc: '2026-01-01 10:00:00',
        type: 'timestamp with time zone'
      });

      const { rows: postRows } = await db.query<{ votes: string[]; has_created_at: boolean }>(
        `select votes, created_at is not null as has_created_at
           from public.retrospective_posts where id = 'legacy-post'`
      );
      assert.deepEqual(postRows[0], { votes: [], has_created_at: true });

      const { rows: nullable } = await db.query<{ is_nullable: string }>(
        `select is_nullable from information_schema.columns
          where table_schema = 'public' and table_name = 'retrospective_posts'
            and column_name = 'votes'`
      );
      assert.equal(nullable[0].is_nullable, 'NO');

      const retrospective = await getRetrospective(db, 'legacy-retro');
      assert.equal(retrospective.name, 'Legacy retro');
      assert.equal(new Date(retrospective.created_at).toISOString(), '2026-01-01T10:00:00.000Z');
      assert.deepEqual(retrospective.sections[0].posts[0].votes, []);

      // The API keeps working on legacy rows (ids now come from the database).
      const post = await createPost(db, 'legacy-retro', 'legacy-section', ALICE);
      assert.match(post.id, UUID);
      await vote(db, 'add_vote', 'legacy-retro', 'legacy-post', ALICE);
      assert.deepEqual(findPost(await getRetrospective(db, 'legacy-retro'), 'legacy-post')?.votes, [
        ALICE
      ]);

      const { rows: legacy } = await db.query<{ adminName: string }>(
        `select "adminName" from "Retrospective" where id = 'old-retro'`
      );
      assert.equal(legacy[0].adminName, 'Ada');
    } finally {
      await db.close();
    }
  });

  it('closes the legacy CamelCase tables to the API roles, keeping their rows', async () => {
    const legacyTables = ['Retrospective', 'RetrospectiveSection', 'RetrospectivePost'];
    const db = new PGlite();
    try {
      await db.exec(SUPABASE_BOOTSTRAP);
      // As found in production: RLS on, plus a policy that lets anyone read every row.
      for (const table of legacyTables) {
        await db.exec(`
          create table "${table}" (id text primary key, password text);
          insert into "${table}" values ('old-row', 'secret');
          alter table "${table}" enable row level security;
          create policy "Allow all users to read" on "${table}" for select using (true);
        `);
      }
      assert.deepEqual(await queryAs(db, 'anon', 'select id from "Retrospective"'), [
        { id: 'old-row' }
      ]);

      for (const migration of MIGRATIONS) {
        await applyMigration(db, migration);
      }

      for (const table of legacyTables) {
        for (const role of ['anon', 'authenticated'] as const) {
          await assertSqlState(queryAs(db, role, `select id from "${table}"`), '42501');
          await assertSqlState(
            queryAs(db, role, `insert into "${table}" (id) values ('new-row')`),
            '42501'
          );
        }
      }
      const { rows: policies } = await db.query(
        `select 1 from pg_policies where tablename = any($1)`,
        [legacyTables]
      );
      assert.equal(policies.length, 0);

      // The owner, the role Prisma connects as, still reads them.
      const { rows } = await db.query<{ password: string }>(
        `select password from "RetrospectivePost" where id = 'old-row'`
      );
      assert.equal(rows[0].password, 'secret');
    } finally {
      await db.close();
    }
  });
});

// ---------------------------------------------------------------------------
// Security
// ---------------------------------------------------------------------------

describe('security', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
    await createRetrospective(db);
  });

  after(() => db.close());

  it('clients cannot read or write the tables directly', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      for (const table of TABLES) {
        await assertSqlState(queryAs(db, role, `select * from public.${table}`), '42501');
        await assertSqlState(
          queryAs(db, role, `insert into public.${table} default values`),
          '42501'
        );
        await assertSqlState(queryAs(db, role, `update public.${table} set id = id`), '42501');
        await assertSqlState(queryAs(db, role, `delete from public.${table}`), '42501');
      }
    }
  });

  it('service_role keeps direct access to the tables', async () => {
    const rows = await queryAs<{ count: number }>(
      db,
      'service_role',
      'select count(*)::int as count from public.retrospectives'
    );
    assert.equal(rows[0].count, 1);
  });

  it('clients cannot use the private schema', async () => {
    await assertSqlState(queryAs(db, 'anon', 'select private.default_section_name(0)'), '42501');

    const { rows } = await db.query<{ usage: boolean; executable: number }>(
      `select has_schema_privilege('anon', 'private', 'usage')
              or has_schema_privilege('authenticated', 'private', 'usage') as usage,
              (select count(*)::int
                 from pg_catalog.pg_proc p
                 join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'private'
                  and (has_function_privilege('anon', p.oid, 'execute')
                       or has_function_privilege('authenticated', p.oid, 'execute'))) as executable`
    );
    assert.deepEqual(rows[0], { usage: false, executable: 0 });
  });

  it('client roles can execute exactly the API functions', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const { rows } = await db.query<{ proname: string }>(
        `select p.proname
           from pg_catalog.pg_proc p
           join pg_catalog.pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public'
            and has_function_privilege($1::name, p.oid, 'execute')
          order by p.proname`,
        [role]
      );
      assert.deepEqual(
        rows.map((row) => row.proname),
        API_FUNCTIONS,
        `${role} should execute exactly the API`
      );
    }
  });

  it('every API function is SECURITY DEFINER with an empty search_path and no overloads', async () => {
    const { rows } = await db.query<{
      proname: string;
      prosecdef: boolean;
      proconfig: string[] | null;
    }>(
      `select p.proname, p.prosecdef, p.proconfig
         from pg_catalog.pg_proc p
         join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
        order by p.proname`
    );
    // Nothing else lives in public, and each name appears once (no overloads).
    assert.deepEqual(
      rows.map((row) => row.proname),
      API_FUNCTIONS
    );
    for (const row of rows) {
      assert.equal(row.prosecdef, true, `${row.proname} should be SECURITY DEFINER`);
      assert.deepEqual(row.proconfig, ['search_path=""'], `${row.proname} should pin search_path`);
    }
  });
});

// ---------------------------------------------------------------------------
// create_retrospective / get_retrospective
// ---------------------------------------------------------------------------

describe('create_retrospective and get_retrospective', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  it('creates an active retrospective and returns it with the documented shape', async () => {
    const id = await createRetrospective(db, { p_name: '  Sprint 42  ', p_sections_number: 3 });
    assert.match(id, UUID);

    const retrospective = await getRetrospective(db, id);
    assert.deepEqual(Object.keys(retrospective).sort(), [
      'admin_id',
      'created_at',
      'end_date',
      'id',
      'name',
      'secret_word',
      'sections',
      'settings',
      'status'
    ]);
    assert.equal(retrospective.id, id);
    assert.equal(retrospective.name, 'Sprint 42');
    assert.equal(retrospective.admin_id, ADMIN);
    assert.equal(retrospective.status, 'active');
    assert.equal(retrospective.end_date, null);
    assert.equal(retrospective.secret_word, null);
    assert.deepEqual(retrospective.settings, {
      allowVotes: true,
      allowMessages: true,
      timer: 300,
      enableChat: true,
      enablePassword: false
    });
    assertIsoTimestamp(retrospective.created_at);
    assert.ok(Math.abs(Date.now() - Date.parse(retrospective.created_at)) < 60_000);

    assert.deepEqual(
      retrospective.sections.map((section) => [section.sort_order, section.name]),
      [
        [0, 'What went well?'],
        [1, 'What could be improved?'],
        [2, 'Action items']
      ]
    );
    for (const section of retrospective.sections) {
      assert.deepEqual(Object.keys(section).sort(), [
        'categories',
        'id',
        'name',
        'posts',
        'retrospective_id',
        'sort_order'
      ]);
      assert.match(section.id, UUID);
      assert.equal(section.retrospective_id, id);
      assert.deepEqual(section.categories, []);
      assert.deepEqual(section.posts, []);
    }
  });

  it('applies the defaults when only the name and the admin are given', async () => {
    const id = await rpc<string>(db, 'create_retrospective', {
      p_name: 'Defaults',
      p_admin_id: ADMIN
    });
    const retrospective = await getRetrospective(db, id);
    assert.deepEqual(retrospective.settings, {
      allowVotes: true,
      allowMessages: true,
      enablePassword: false
    });
    assert.equal(retrospective.sections.length, 3);

    // SQL NULL and JSON null settings behave like {}.
    for (const settings of [null, 'null']) {
      const otherId = await createRetrospective(db, { p_settings: settings });
      assert.deepEqual((await getRetrospective(db, otherId)).settings, {
        allowVotes: true,
        allowMessages: true,
        enablePassword: false
      });
    }
  });

  it('keeps enablePassword true exactly when there is a secret word', async () => {
    const withSecret = await getRetrospective(
      db,
      await createRetrospective(db, {
        p_settings: { enablePassword: true },
        p_secret_word: 'pa55'
      })
    );
    assert.equal(withSecret.secret_word, 'pa55');
    assert.equal(withSecret.settings.enablePassword, true);

    // A leftover secret word with the password disabled is dropped.
    for (const settings of [{ enablePassword: false }, {}]) {
      const retrospective = await getRetrospective(
        db,
        await createRetrospective(db, { p_settings: settings, p_secret_word: 'leftover' })
      );
      assert.equal(retrospective.secret_word, null);
      assert.equal(retrospective.settings.enablePassword, false);
    }
  });

  it('rejects invalid input with SQLSTATE 22023', async () => {
    const invalid: Record<string, unknown>[] = [
      { p_name: '   ' },
      { p_name: null },
      { p_name: 'x'.repeat(201) },
      { p_admin_id: '' },
      { p_admin_id: '   ' },
      { p_admin_id: 'u'.repeat(101) },
      { p_sections_number: 0 },
      { p_sections_number: 5 },
      { p_sections_number: null },
      { p_settings: [1, 2] },
      { p_settings: '"text"' },
      { p_settings: { enablePassword: 'yes' } },
      { p_settings: { enablePassword: true } },
      { p_settings: { enablePassword: true }, p_secret_word: '' },
      { p_settings: { enablePassword: true }, p_secret_word: 's'.repeat(101) }
    ];
    for (const args of invalid) {
      await assertSqlState(createRetrospective(db, args), '22023');
    }

    // The limits themselves are accepted.
    await createRetrospective(db, {
      p_name: 'x'.repeat(200),
      p_admin_id: 'u'.repeat(100),
      p_settings: { enablePassword: true },
      p_secret_word: 's'.repeat(100),
      p_sections_number: 1
    });
    await createRetrospective(db, { p_sections_number: 4 });
  });

  it('returns null for an unknown id', async () => {
    assert.equal(await rpc(db, 'get_retrospective', { p_id: 'missing' }), null);
    assert.equal(
      await rpc(db, 'get_retrospective', { p_id: '00000000-0000-0000-0000-000000000000' }),
      null
    );
  });

  it('works for the authenticated role too', async () => {
    const id = await rpc<string>(
      db,
      'create_retrospective',
      { p_name: 'Signed in', p_admin_id: ADMIN },
      'authenticated'
    );
    const retrospective = await rpc<RetrospectiveJson>(
      db,
      'get_retrospective',
      { p_id: id },
      'authenticated'
    );
    assert.equal(retrospective.name, 'Signed in');
  });
});

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

describe('posts', () => {
  let db: PGlite;
  let retroId: string;
  let sectionIds: string[];
  let otherRetroId: string;
  let otherSectionId: string;

  before(async () => {
    db = await createDatabase();
    retroId = await createRetrospective(db);
    sectionIds = (await getRetrospective(db, retroId)).sections.map((section) => section.id);
    otherRetroId = await createRetrospective(db, { p_name: 'Other team' });
    otherSectionId = (await getRetrospective(db, otherRetroId)).sections[0].id;
  });

  after(() => db.close());

  it('creates a post and returns it; get_retrospective lists it in its section', async () => {
    const post = await createPost(db, retroId, sectionIds[1], ALICE);
    assert.deepEqual(Object.keys(post).sort(), [
      'category_id',
      'content',
      'created_at',
      'duplicate_of',
      'id',
      'section_id',
      'user_id',
      'votes'
    ]);
    assert.match(post.id, UUID);
    assert.equal(post.section_id, sectionIds[1]);
    assert.equal(post.user_id, ALICE);
    assert.equal(post.content, CIPHERTEXT);
    assert.deepEqual(post.votes, []);
    assert.equal(post.category_id, null);
    assert.equal(post.duplicate_of, null);
    assertIsoTimestamp(post.created_at);

    const section = (await getRetrospective(db, retroId)).sections[1];
    assert.deepEqual(section.posts, [post]);
  });

  it('lists posts in creation order', async () => {
    const first = await createPost(db, retroId, sectionIds[2], ALICE, 'Zmlyc3Q=');
    await sleep(5);
    const second = await createPost(db, retroId, sectionIds[2], BOB, 'c2Vjb25k');
    const posts = (await getRetrospective(db, retroId)).sections[2].posts;
    assert.deepEqual(
      posts.map((post) => post.id),
      [first.id, second.id]
    );
  });

  it('rejects sections of another retrospective and unknown ids (P0002)', async () => {
    await assertSqlState(createPost(db, retroId, otherSectionId), 'P0002', /Section not found/);
    await assertSqlState(createPost(db, retroId, 'missing-section'), 'P0002', /Section not found/);
    await assertSqlState(
      createPost(db, 'missing-retro', sectionIds[0]),
      'P0002',
      /Retrospective not found/
    );
  });

  it('validates the author and the content (22023)', async () => {
    await assertSqlState(createPost(db, retroId, sectionIds[0], ''), '22023');
    await assertSqlState(createPost(db, retroId, sectionIds[0], '  '), '22023');
    await assertSqlState(createPost(db, retroId, sectionIds[0], ALICE, ''), '22023');
    await assertSqlState(createPost(db, retroId, sectionIds[0], ALICE, 'a'.repeat(10001)), '22023');
    const longest = await createPost(db, retroId, sectionIds[0], ALICE, 'a'.repeat(10000));
    assert.equal(longest.content.length, 10000);
  });

  it('deletes posts idempotently and only inside the given retrospective', async () => {
    const post = await createPost(db, retroId, sectionIds[0], ALICE);
    const foreign = await createPost(db, otherRetroId, otherSectionId, BOB);

    await rpc(db, 'delete_post', { p_retrospective_id: retroId, p_post_id: post.id });
    assert.equal(findPost(await getRetrospective(db, retroId), post.id), undefined);

    // Deleting again, or deleting an unknown post, is a silent no-op.
    await rpc(db, 'delete_post', { p_retrospective_id: retroId, p_post_id: post.id });
    await rpc(db, 'delete_post', { p_retrospective_id: retroId, p_post_id: 'missing-post' });

    // A post of another retrospective cannot be deleted through this one.
    await rpc(db, 'delete_post', { p_retrospective_id: retroId, p_post_id: foreign.id });
    assert.ok(findPost(await getRetrospective(db, otherRetroId), foreign.id));

    await assertSqlState(
      rpc(db, 'delete_post', { p_retrospective_id: 'missing-retro', p_post_id: foreign.id }),
      'P0002'
    );
  });

  it('refuses to create or delete posts when messages are disabled (55000)', async () => {
    const id = await createRetrospective(db, { p_name: 'Quiet retro' });
    const sectionId = (await getRetrospective(db, id)).sections[0].id;
    const post = await createPost(db, id, sectionId, ALICE);

    await updateSettings(db, id, { p_settings: { allowMessages: false } });
    await assertSqlState(createPost(db, id, sectionId, ALICE), '55000', /Messages are disabled/);
    await assertSqlState(
      rpc(db, 'delete_post', { p_retrospective_id: id, p_post_id: post.id }),
      '55000'
    );

    await updateSettings(db, id, { p_settings: { allowMessages: true } });
    await createPost(db, id, sectionId, ALICE);
  });

  it('refuses posts in an ended retrospective (55000)', async () => {
    const id = await createRetrospective(db, { p_name: 'Finished retro' });
    const sectionId = (await getRetrospective(db, id)).sections[0].id;
    const post = await createPost(db, id, sectionId, ALICE);
    await rpc(db, 'end_retrospective', { p_id: id });

    await assertSqlState(createPost(db, id, sectionId, ALICE), '55000', /no longer active/);
    await assertSqlState(
      rpc(db, 'delete_post', { p_retrospective_id: id, p_post_id: post.id }),
      '55000'
    );
  });
});

// ---------------------------------------------------------------------------
// Votes
// ---------------------------------------------------------------------------

describe('votes', () => {
  let db: PGlite;
  let retroId: string;
  let postId: string;
  let otherRetroId: string;

  before(async () => {
    db = await createDatabase();
    retroId = await createRetrospective(db);
    const sectionId = (await getRetrospective(db, retroId)).sections[0].id;
    postId = (await createPost(db, retroId, sectionId, ALICE)).id;
    otherRetroId = await createRetrospective(db, { p_name: 'Other team' });
  });

  after(() => db.close());

  async function votesOf(id: string) {
    return findPost(await getRetrospective(db, retroId), id)?.votes;
  }

  it('adds votes idempotently, without duplicates', async () => {
    await vote(db, 'add_vote', retroId, postId, BOB);
    await vote(db, 'add_vote', retroId, postId, BOB);
    assert.deepEqual(await votesOf(postId), [BOB]);

    await vote(db, 'add_vote', retroId, postId, ADMIN);
    assert.deepEqual(await votesOf(postId), [BOB, ADMIN]);
  });

  it('does not let authors vote their own posts (22023)', async () => {
    await assertSqlState(vote(db, 'add_vote', retroId, postId, ALICE), '22023', /own posts/);
    await assertSqlState(vote(db, 'add_vote', retroId, postId, ''), '22023');
  });

  it('removes votes; removing a missing vote is a no-op', async () => {
    await vote(db, 'remove_vote', retroId, postId, BOB);
    assert.deepEqual(await votesOf(postId), [ADMIN]);
    await vote(db, 'remove_vote', retroId, postId, BOB);
    assert.deepEqual(await votesOf(postId), [ADMIN]);
  });

  it('rejects unknown posts and posts of another retrospective (P0002)', async () => {
    for (const fn of ['add_vote', 'remove_vote'] as const) {
      await assertSqlState(vote(db, fn, retroId, 'missing-post', BOB), 'P0002', /Post not found/);
      await assertSqlState(vote(db, fn, otherRetroId, postId, BOB), 'P0002', /Post not found/);
      await assertSqlState(vote(db, fn, 'missing-retro', postId, BOB), 'P0002');
    }
  });

  it('refuses votes when they are disabled (55000)', async () => {
    await updateSettings(db, retroId, { p_settings: { allowVotes: false } });
    await assertSqlState(vote(db, 'add_vote', retroId, postId, BOB), '55000', /Votes are disabled/);
    await assertSqlState(vote(db, 'remove_vote', retroId, postId, ADMIN), '55000');

    await updateSettings(db, retroId, { p_settings: { allowVotes: true } });
    await vote(db, 'add_vote', retroId, postId, BOB);
    assert.deepEqual(await votesOf(postId), [ADMIN, BOB]);
  });
});

// ---------------------------------------------------------------------------
// Sections and settings
// ---------------------------------------------------------------------------

describe('update_section_name and update_retrospective_settings', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  it('renames a section of the retrospective', async () => {
    const id = await createRetrospective(db);
    const otherId = await createRetrospective(db, { p_name: 'Other team' });
    const sectionId = (await getRetrospective(db, id)).sections[0].id;
    const otherSectionId = (await getRetrospective(db, otherId)).sections[0].id;
    const rename = (retro: string, section: string, name: unknown) =>
      rpc(db, 'update_section_name', {
        p_retrospective_id: retro,
        p_section_id: section,
        p_name: name
      });

    await rename(id, sectionId, '  Kudos  ');
    assert.equal((await getRetrospective(db, id)).sections[0].name, 'Kudos');

    await assertSqlState(rename(id, sectionId, '   '), '22023');
    await assertSqlState(rename(id, sectionId, 'n'.repeat(201)), '22023');
    await assertSqlState(rename(id, otherSectionId, 'Hijack'), 'P0002', /Section not found/);
    await assertSqlState(rename('missing-retro', sectionId, 'Nope'), 'P0002');
    assert.equal((await getRetrospective(db, otherId)).sections[0].name, 'What went well?');
  });

  it('merges settings and never takes enablePassword from the client', async () => {
    const id = await createRetrospective(db);

    await updateSettings(db, id, { p_settings: { allowVotes: false, timer: 600 } });
    assert.deepEqual((await getRetrospective(db, id)).settings, {
      allowVotes: false,
      allowMessages: true,
      timer: 600,
      enableChat: true,
      enablePassword: false
    });

    await updateSettings(db, id, { p_settings: { enablePassword: true } });
    const retrospective = await getRetrospective(db, id);
    assert.equal(retrospective.settings.enablePassword, false);
    assert.equal(retrospective.secret_word, null);

    // Arguments left out (or JSON null settings) change nothing.
    await updateSettings(db, id, {});
    await updateSettings(db, id, { p_settings: 'null' });
    assert.deepEqual((await getRetrospective(db, id)).settings, retrospective.settings);
  });

  it('turns the join prompt on and off with the secret word', async () => {
    const id = await createRetrospective(db);

    await updateSettings(db, id, { p_secret_word: 'abc' });
    let retrospective = await getRetrospective(db, id);
    assert.equal(retrospective.secret_word, 'abc');
    assert.equal(retrospective.settings.enablePassword, true);
    assert.equal(retrospective.settings.timer, 300);

    await updateSettings(db, id, { p_secret_word: '' });
    retrospective = await getRetrospective(db, id);
    assert.equal(retrospective.secret_word, null);
    assert.equal(retrospective.settings.enablePassword, false);
  });

  it('grows sections after the last one, named by absolute position', async () => {
    const id = await createRetrospective(db, { p_sections_number: 2 });
    await updateSettings(db, id, { p_sections_number: 4 });

    assert.deepEqual(
      (await getRetrospective(db, id)).sections.map((section) => [
        section.sort_order,
        section.name
      ]),
      [
        [0, 'What went well?'],
        [1, 'What could be improved?'],
        [2, 'Action items'],
        [3, 'Untitled Section']
      ]
    );
  });

  it('shrinks sections from the end, deleting their posts', async () => {
    const id = await createRetrospective(db, { p_sections_number: 4 });
    const sections = (await getRetrospective(db, id)).sections;
    const kept = await createPost(db, id, sections[0].id, ALICE);
    const removed: PostJson[] = [];
    for (const section of sections.slice(1)) {
      removed.push(await createPost(db, id, section.id, BOB));
    }

    await updateSettings(db, id, { p_sections_number: 1 });
    const retrospective = await getRetrospective(db, id);
    assert.deepEqual(
      retrospective.sections.map((section) => section.id),
      [sections[0].id]
    );
    assert.deepEqual(
      retrospective.sections[0].posts.map((post) => post.id),
      [kept.id]
    );

    const { rows } = await db.query<{ count: number }>(
      `select count(*)::int as count from public.retrospective_posts where id = any($1::text[])`,
      [`{${removed.map((post) => post.id).join(',')}}`]
    );
    assert.equal(rows[0].count, 0);
  });

  it('validates every argument before writing anything (22023)', async () => {
    const id = await createRetrospective(db);
    const before = await getRetrospective(db, id);

    await assertSqlState(updateSettings(db, id, { p_sections_number: 0 }), '22023');
    await assertSqlState(updateSettings(db, id, { p_sections_number: 5 }), '22023');
    await assertSqlState(updateSettings(db, id, { p_settings: [1] }), '22023');
    await assertSqlState(updateSettings(db, id, { p_settings: '"text"' }), '22023');
    await assertSqlState(updateSettings(db, id, { p_secret_word: 's'.repeat(101) }), '22023');
    await assertSqlState(
      updateSettings(db, id, {
        p_settings: { timer: 60 },
        p_secret_word: 'x',
        p_sections_number: 9
      }),
      '22023'
    );

    assert.deepEqual(await getRetrospective(db, id), before);
  });

  it('rejects unknown retrospectives (P0002)', async () => {
    await assertSqlState(updateSettings(db, 'missing-retro', { p_sections_number: 2 }), 'P0002');
  });
});

// ---------------------------------------------------------------------------
// reorder_sections
// ---------------------------------------------------------------------------

describe('reorder_sections', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  async function sectionIdsOf(id: string) {
    return (await getRetrospective(db, id)).sections.map((section) => section.id);
  }

  it('saves the new column order and keeps each post in its column', async () => {
    const id = await createRetrospective(db, { p_sections_number: 4 });
    const [a, b, c, d] = await sectionIdsOf(id);
    const post = await createPost(db, id, b, ALICE);

    await reorderSections(db, id, [c, a, d, b]);

    const retrospective = await getRetrospective(db, id);
    assert.deepEqual(sectionOrder(retrospective), [
      [0, c],
      [1, a],
      [2, d],
      [3, b]
    ]);
    assert.equal(retrospective.sections[0].name, 'Action items');
    assert.deepEqual(retrospective.sections[3].posts, [post]);

    // Sending the current order again changes nothing.
    await reorderSections(db, id, [c, a, d, b]);
    assert.deepEqual(await getRetrospective(db, id), retrospective);
  });

  it('rejects any list that is not exactly the sections of the retrospective (22023)', async () => {
    const id = await createRetrospective(db);
    const otherId = await createRetrospective(db, { p_name: 'Other team' });
    const [a, b, c] = await sectionIdsOf(id);
    const [foreign] = await sectionIdsOf(otherId);
    const before = await getRetrospective(db, id);

    const invalid: unknown[] = [
      null,
      [],
      [c, a],
      [c, b, a, foreign],
      [c, b, foreign],
      [c, b, b],
      [c, b, a, a],
      [c, b, null],
      [c, b, 'missing-section']
    ];
    for (const sectionIds of invalid) {
      await assertSqlState(reorderSections(db, id, sectionIds), '22023', /exactly once/);
    }

    assert.deepEqual(await getRetrospective(db, id), before);
    assert.deepEqual(sectionOrder(await getRetrospective(db, otherId))[0], [0, foreign]);
  });

  it('rejects unknown retrospectives (P0002)', async () => {
    await assertSqlState(reorderSections(db, 'missing-retro', ['missing-section']), 'P0002');
  });

  it('resizing follows the new order: new columns go last, removed ones come from the end', async () => {
    const id = await createRetrospective(db, { p_sections_number: 3 });
    const [a, b, c] = await sectionIdsOf(id);
    await reorderSections(db, id, [c, a, b]);

    await updateSettings(db, id, { p_sections_number: 4 });
    const grown = await getRetrospective(db, id);
    assert.deepEqual(sectionOrder(grown).slice(0, 3), [
      [0, c],
      [1, a],
      [2, b]
    ]);
    assert.equal(grown.sections[3].sort_order, 3);
    assert.equal(grown.sections[3].name, 'Untitled Section');

    await updateSettings(db, id, { p_sections_number: 2 });
    assert.deepEqual(sectionOrder(await getRetrospective(db, id)), [
      [0, c],
      [1, a]
    ]);
  });
});

// ---------------------------------------------------------------------------
// save_post_categories
// ---------------------------------------------------------------------------

describe('save_post_categories', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  /** A retrospective with posts a1, a2, a3 in its first column and b1 in the second. */
  async function sortableRetrospective() {
    const id = await createRetrospective(db);
    const [s0, s1] = (await getRetrospective(db, id)).sections.map((section) => section.id);
    const a1 = (await createPost(db, id, s0, ALICE)).id;
    const a2 = (await createPost(db, id, s0, BOB)).id;
    const a3 = (await createPost(db, id, s0, BOB)).id;
    const b1 = (await createPost(db, id, s1, ALICE)).id;
    return { id, s0, s1, a1, a2, a3, b1 };
  }

  function postsById(retrospective: RetrospectiveJson) {
    return new Map(
      retrospective.sections.flatMap((section) => section.posts).map((post) => [post.id, post])
    );
  }

  function postIdsBySection(retrospective: RetrospectiveJson) {
    return retrospective.sections.map((section) => section.posts.map((post) => post.id));
  }

  async function countCategories() {
    const rows = await queryAs<{ count: number }>(
      db,
      'service_role',
      'select count(*)::int as count from public.retrospective_categories'
    );
    return rows[0].count;
  }

  it('groups posts into categories of their own column, with their duplicates', async () => {
    const { id, s0, s1, a1, a2, a3, b1 } = await sortableRetrospective();
    const before = await getRetrospective(db, id);

    await savePostCategories(db, id, [
      { section_id: s0, name: 'Y2F0LTE=', posts: [{ id: a1 }, { id: a3, duplicate_of: a1 }] },
      { section_id: s1, name: 'Y2F0LTM=', posts: [{ id: b1, duplicate_of: null }] },
      { section_id: s0, name: 'Y2F0LTI=', posts: [{ id: a2 }] }
    ]);

    const retrospective = await getRetrospective(db, id);
    const [first, second, third] = retrospective.sections;

    for (const category of [...first.categories, ...second.categories]) {
      assert.deepEqual(Object.keys(category).sort(), ['id', 'name', 'sort_order']);
      assert.match(category.id, UUID);
    }
    // In the order they were sent; the positions only need to order them within a column.
    assert.deepEqual(
      first.categories.map((category) => category.name),
      ['Y2F0LTE=', 'Y2F0LTI=']
    );
    assert.ok(first.categories[0].sort_order < first.categories[1].sort_order);
    assert.deepEqual(
      second.categories.map((category) => category.name),
      ['Y2F0LTM=']
    );
    assert.deepEqual(third.categories, []);

    const posts = postsById(retrospective);
    const [teamwork, delivery] = first.categories;
    assert.deepEqual(
      [a1, a2, a3, b1].map((postId) => [
        posts.get(postId)?.category_id,
        posts.get(postId)?.duplicate_of
      ]),
      [
        [teamwork.id, null],
        [delivery.id, null],
        [teamwork.id, a1],
        [second.categories[0].id, null]
      ]
    );

    // Every post stays in its column, in creation order, with its content and votes.
    assert.deepEqual(postIdsBySection(retrospective), postIdsBySection(before));
    for (const post of before.sections.flatMap((section) => section.posts)) {
      assert.deepEqual(
        { ...posts.get(post.id), category_id: null, duplicate_of: null },
        { ...post, category_id: null, duplicate_of: null }
      );
    }
  });

  it('replaces the previous categories; an empty list ungroups every column', async () => {
    const { id, s0, a1, a2, a3 } = await sortableRetrospective();
    await savePostCategories(db, id, [
      { section_id: s0, name: 'b2xk', posts: [{ id: a1 }, { id: a2, duplicate_of: a1 }] },
      { section_id: s0, name: 'b2xkZXI=', posts: [{ id: a3 }] }
    ]);
    const previous = (await getRetrospective(db, id)).sections[0].categories;

    await savePostCategories(db, id, [
      { section_id: s0, name: 'bmV3', posts: [{ id: a2 }, { id: a3, duplicate_of: a2 }] }
    ]);
    let retrospective = await getRetrospective(db, id);
    const [category] = retrospective.sections[0].categories;
    assert.equal(retrospective.sections[0].categories.length, 1);
    assert.ok(!previous.some((old) => old.id === category.id));
    let posts = postsById(retrospective);
    assert.deepEqual(posts.get(a1), { ...posts.get(a1)!, category_id: null, duplicate_of: null });
    assert.equal(posts.get(a2)?.duplicate_of, null);
    assert.equal(posts.get(a3)?.duplicate_of, a2);

    await savePostCategories(db, id, []);
    retrospective = await getRetrospective(db, id);
    assert.ok(retrospective.sections.every((section) => section.categories.length === 0));
    posts = postsById(retrospective);
    for (const post of posts.values()) {
      assert.equal(post.category_id, null);
      assert.equal(post.duplicate_of, null);
    }
  });

  it('never moves a post to another column: posts of other sections are skipped', async () => {
    const { id, s0, a1, a2, b1 } = await sortableRetrospective();
    const other = await sortableRetrospective();
    const otherBefore = await getRetrospective(db, other.id);

    await savePostCategories(db, id, [
      {
        section_id: s0,
        name: 'bWl4ZWQ=',
        posts: [
          { id: a1, duplicate_of: b1 },
          { id: b1 },
          { id: other.a1 },
          { id: 'missing-post' },
          { id: a2, duplicate_of: 'missing-post' }
        ]
      }
    ]);

    const retrospective = await getRetrospective(db, id);
    const posts = postsById(retrospective);
    const [category] = retrospective.sections[0].categories;
    // a1 and a2 are in; their originals were skipped, so they are not duplicates.
    assert.deepEqual(
      [a1, a2, b1].map((postId) => [
        posts.get(postId)?.category_id,
        posts.get(postId)?.duplicate_of
      ]),
      [
        [category.id, null],
        [category.id, null],
        [null, null]
      ]
    );
    assert.deepEqual(retrospective.sections[1].categories, []);
    assert.deepEqual(await getRetrospective(db, other.id), otherBefore);
  });

  it('new posts have no category; deleting an original frees its duplicates', async () => {
    const { id, s0, a1, a2, a3 } = await sortableRetrospective();
    await savePostCategories(db, id, [
      {
        section_id: s0,
        name: 'Y2F0',
        posts: [{ id: a1 }, { id: a2, duplicate_of: a1 }, { id: a3, duplicate_of: a1 }]
      }
    ]);
    const categoryId = (await getRetrospective(db, id)).sections[0].categories[0].id;

    const newer = await createPost(db, id, s0, ALICE);
    assert.equal(newer.category_id, null);

    await rpc(db, 'delete_post', { p_retrospective_id: id, p_post_id: a1 });
    const posts = postsById(await getRetrospective(db, id));
    assert.deepEqual(
      [a2, a3, newer.id].map((postId) => [
        posts.get(postId)?.category_id,
        posts.get(postId)?.duplicate_of
      ]),
      [
        [categoryId, null],
        [categoryId, null],
        [null, null]
      ]
    );
  });

  it('removing a column removes its categories', async () => {
    const { id, s0, s1, a1, b1 } = await sortableRetrospective();
    const countBefore = await countCategories();
    await savePostCategories(db, id, [
      { section_id: s0, name: 'Zmlyc3Q=', posts: [{ id: a1 }] },
      { section_id: s1, name: 'c2Vjb25k', posts: [{ id: b1 }] }
    ]);
    assert.equal(await countCategories(), countBefore + 2);

    await updateSettings(db, id, { p_sections_number: 1 });
    assert.equal(await countCategories(), countBefore + 1);
    const [section] = (await getRetrospective(db, id)).sections;
    assert.equal(section.categories.length, 1);
    assert.equal(section.posts[0].category_id, section.categories[0].id);
  });

  it('rejects invalid input with SQLSTATE 22023 without writing anything', async () => {
    const { id, s0, a1, a2, a3 } = await sortableRetrospective();
    await savePostCategories(db, id, [{ section_id: s0, name: 'a2VwdA==', posts: [{ id: a1 }] }]);
    const before = await getRetrospective(db, id);
    const category = (posts: unknown, extra: Record<string, unknown> = {}) => ({
      section_id: s0,
      name: 'bmFtZQ==',
      posts,
      ...extra
    });

    const invalid: unknown[] = [
      null,
      {},
      [42],
      [{ name: 'bmFtZQ==', posts: [] }],
      [{ section_id: s0, posts: [] }],
      [{ section_id: s0, name: 'bmFtZQ==' }],
      [category([], { name: '' })],
      [category([], { name: 'x'.repeat(1001) })],
      [category([], { section_id: 7 })],
      [category({ id: a1 })],
      [category([a1])],
      [category([{ id: 5 }])],
      [category([{ id: a1, duplicate_of: 5 }])],
      // The same post twice, in one category or in two.
      [category([{ id: a1 }, { id: a1 }])],
      [category([{ id: a1 }]), category([{ id: a1 }])],
      // Duplicates of themselves, of a post that is not in their category, or of a duplicate.
      [category([{ id: a1, duplicate_of: a1 }])],
      [category([{ id: a1, duplicate_of: a2 }])],
      [category([{ id: a1 }]), category([{ id: a2, duplicate_of: a1 }])],
      [category([{ id: a1 }, { id: a2, duplicate_of: a1 }, { id: a3, duplicate_of: a2 }])],
      Array.from({ length: 101 }, () => category([]))
    ];
    for (const categories of invalid) {
      await assertSqlState(savePostCategories(db, id, categories), '22023');
    }

    assert.deepEqual(await getRetrospective(db, id), before);
  });

  it('rejects sections of another retrospective and unknown ids (P0002)', async () => {
    const { id, a1 } = await sortableRetrospective();
    const other = await sortableRetrospective();
    const before = await getRetrospective(db, id);

    await assertSqlState(
      savePostCategories(db, id, [{ section_id: other.s0, name: 'eA==', posts: [{ id: a1 }] }]),
      'P0002',
      /Section not found/
    );
    await assertSqlState(
      savePostCategories(db, id, [{ section_id: 'missing-section', name: 'eA==', posts: [] }]),
      'P0002',
      /Section not found/
    );
    await assertSqlState(savePostCategories(db, 'missing-retro', []), 'P0002');
    assert.deepEqual(await getRetrospective(db, id), before);
  });
});

// ---------------------------------------------------------------------------
// end_retrospective / set_retrospective_admin
// ---------------------------------------------------------------------------

describe('end_retrospective and set_retrospective_admin', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  it('ends a retrospective once and returns it as JSON', async () => {
    const id = await createRetrospective(db);
    const sectionId = (await getRetrospective(db, id)).sections[0].id;
    await createPost(db, id, sectionId, ALICE);

    const ended = await rpc<RetrospectiveJson>(db, 'end_retrospective', { p_id: id });
    assert.equal(ended.id, id);
    assert.equal(ended.status, 'ended');
    assertIsoTimestamp(ended.end_date);
    assert.equal(ended.sections.length, 3);
    assert.equal(ended.sections[0].posts.length, 1);

    await sleep(5);
    const again = await rpc<RetrospectiveJson>(db, 'end_retrospective', { p_id: id });
    assert.equal(again.end_date, ended.end_date);
    assert.deepEqual(await getRetrospective(db, id), again);

    await assertSqlState(rpc(db, 'end_retrospective', { p_id: 'missing-retro' }), 'P0002');
  });

  it('rejects every change to an ended retrospective (55000)', async () => {
    const id = await createRetrospective(db);
    const sectionIds = (await getRetrospective(db, id)).sections.map((section) => section.id);
    const sectionId = sectionIds[0];
    const post = await createPost(db, id, sectionId, ALICE);
    await rpc(db, 'end_retrospective', { p_id: id });

    const attempts: (() => Promise<unknown>)[] = [
      () => reorderSections(db, id, [...sectionIds].reverse()),
      () => savePostCategories(db, id, []),
      () => createPost(db, id, sectionId, BOB),
      () => rpc(db, 'delete_post', { p_retrospective_id: id, p_post_id: post.id }),
      () => vote(db, 'add_vote', id, post.id, BOB),
      () => vote(db, 'remove_vote', id, post.id, BOB),
      () =>
        rpc(db, 'update_section_name', {
          p_retrospective_id: id,
          p_section_id: sectionId,
          p_name: 'Too late'
        }),
      () => updateSettings(db, id, { p_settings: { allowVotes: false } })
    ];
    for (const attempt of attempts) {
      await assertSqlState(attempt(), '55000');
    }
  });

  it('records the new host in any status and validates the id', async () => {
    const id = await createRetrospective(db);
    await rpc(db, 'set_retrospective_admin', { p_id: id, p_admin_id: BOB });
    assert.equal((await getRetrospective(db, id)).admin_id, BOB);

    await rpc(db, 'end_retrospective', { p_id: id });
    await rpc(db, 'set_retrospective_admin', { p_id: id, p_admin_id: ALICE });
    assert.equal((await getRetrospective(db, id)).admin_id, ALICE);

    await assertSqlState(
      rpc(db, 'set_retrospective_admin', { p_id: id, p_admin_id: ' ' }),
      '22023'
    );
    await assertSqlState(
      rpc(db, 'set_retrospective_admin', { p_id: 'missing-retro', p_admin_id: BOB }),
      'P0002'
    );
  });
});

// ---------------------------------------------------------------------------
// Expiry (pg_cron runs private.delete_expired_retrospectives() every minute)
// ---------------------------------------------------------------------------

describe('delete_expired_retrospectives', () => {
  let db: PGlite;

  before(async () => {
    db = await createDatabase();
  });

  after(() => db.close());

  /** A retrospective with a post in a category, created and maybe ended this long ago. */
  async function retrospectiveFrom(createdAgo: string, endedAgo?: string | null) {
    const id = await createRetrospective(db);
    const sectionId = (await getRetrospective(db, id)).sections[0].id;
    const post = await createPost(db, id, sectionId);
    await savePostCategories(db, id, [
      { section_id: sectionId, name: CIPHERTEXT, posts: [{ id: post.id }] }
    ]);
    if (endedAgo !== undefined) {
      await rpc(db, 'end_retrospective', { p_id: id });
    }
    await db.query(
      `update public.retrospectives
          set created_at = now() - $2::interval,
              end_date = case when $3::interval is null then null else now() - $3::interval end
        where id = $1`,
      [id, createdAgo, endedAgo ?? null]
    );
    return id;
  }

  async function remainingIds(ids: string[]) {
    const { rows } = await db.query<{ id: string }>(
      'select id from public.retrospectives where id = any($1) order by created_at',
      [ids]
    );
    return rows.map((row) => row.id);
  }

  it('deletes ended retros after 10 minutes and unfinished ones after 6 hours', async () => {
    const endedLongAgo = await retrospectiveFrom('1 hour', '11 minutes');
    const endedRecently = await retrospectiveFrom('1 hour', '9 minutes');
    // Ended before end_date was always set: the creation time counts.
    const endedWithoutDate = await retrospectiveFrom('11 minutes', null);
    const abandoned = await retrospectiveFrom('6 hours 1 minute');
    const running = await retrospectiveFrom('5 hours 59 minutes');
    const all = [endedLongAgo, endedRecently, endedWithoutDate, abandoned, running];

    const { rows } = await db.query<{ deleted: number }>(
      'select private.delete_expired_retrospectives() as deleted'
    );

    assert.equal(rows[0].deleted, 3);
    assert.deepEqual(await remainingIds(all), [running, endedRecently]);

    // Their sections, posts and categories went with them: only the two kept retros' are left.
    const { rows: left } = await db.query(
      `select (select count(distinct retrospective_id)::int
                 from public.retrospective_sections) as retros_with_sections,
              (select count(*)::int from public.retrospective_posts) as posts,
              (select count(*)::int from public.retrospective_categories) as categories`
    );
    assert.deepEqual(left[0], { retros_with_sections: 2, posts: 2, categories: 2 });
  });

  it('clients cannot run it', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await assertSqlState(
        queryAs(db, role, 'select private.delete_expired_retrospectives()'),
        '42501'
      );
    }
  });
});
