# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SnapRetro is a free, real-time retrospective meeting tool built as a React SPA (Vite), Supabase, and Tailwind CSS. It's an alternative to Parabol, featuring encrypted messaging, AI-powered summaries, and collaborative session management.

### Migration in progress (branch `feat/spa`)
The app is moving from Next.js (SSR) to a static SPA backed directly by Supabase:
1. **Phase 1 (done)**: UI runs on Vite + React Router.
2. **Phase 2 (done)**: data goes straight to Supabase through SQL functions (RPC). Prisma, axios and the Next.js CRUD routes are gone.
3. **Phase 3 (done)**: the AI summary and card sorting run on Supabase Edge Functions (`supabase/functions`), and the posts are decrypted in the browser. Next.js is gone.
4. **Phase 4 (optional)**: Supabase anonymous auth + strict RLS (real admin checks, secret word verified in the database, private realtime channels).

## Development Commands

### Core Commands
- `pnpm run dev` - Start the SPA at http://localhost:3000 (Vite)
- `pnpm run dev:functions` - Serve the AI Edge Functions (summary, card sorting) at http://127.0.0.1:54321/functions/v1/* with the secrets of `.env`. Needs the local stack (`pnpm db:start`)
- `pnpm run build` - Type-check and build the SPA into `dist/`
- `pnpm run preview` - Serve the production build at http://localhost:3000
- `pnpm run typecheck` - Type-check the SPA
- `pnpm run typecheck:functions` - Type-check the Edge Functions with Deno (`pnpm dlx deno@2`, no install needed; `--no-lock`, so no `deno.lock` is written)
- `pnpm run lint` - Broken: still calls `next lint`, which no longer exists. Needs an ESLint 9 setup.

### Database (Supabase CLI, needs Docker)
- `pnpm db:start` / `pnpm db:stop` - Start/stop the local Supabase stack (API on :54321, Studio on :54323)
- `pnpm db:reset` - Recreate the local database from `supabase/migrations`
- `pnpm db:types` - Regenerate `src/types/database.ts` from the local database
- `pnpm supabase migration new <name>` - Create a new migration file

### Testing
- `pnpm test:db` - Database API tests (`tests/db`): run the real migrations in PGlite (Postgres in WASM, no Docker) and call the functions as the `anon` role
- `pnpm test:unit` - Unit tests of pure modules (`tests/unit`, `node --test`; import sources with their `.ts` extension and keep those modules free of runtime `@/` imports)
- `npx playwright test` - Run all E2E tests (expects the app on http://localhost:3000; ignores `tests/db` and `tests/unit`). The AI specs (`sort-cards`, `summarize`) mock the Edge Functions with `page.route('**/functions/v1/<name>')`, CORS included, so they need neither `dev:functions` nor an OpenRouter key
- `npx playwright test --ui` - Run tests in UI mode
- `npx playwright show-report` - Show test report
- `pnpm check:contrast` - WCAG AA contrast check of the theme tokens in `src/globals.css` (light and dark). Run it after changing a color.

## Architecture

### Tech Stack
- **Frontend**: Vite 8 + React 19 SPA, React Router 7 (data mode, `createBrowserRouter`)
- **Data fetching**: TanStack Query (React Query) over `supabase-js` RPC calls
- **Backend**: Supabase — Postgres functions as the data API, Realtime for presence/broadcast, Edge Functions (Deno) for the AI features
- **Database**: PostgreSQL, schema and API defined by SQL migrations in `supabase/migrations`
- **State Management**: Zustand
- **UI Components**: shadcn/ui, style `radix-vega` (unified `radix-ui` package) + Tailwind CSS 4 (`@tailwindcss/vite`, no `tailwind.config`), lucide icons, sonner toasts, Geist font, `@dnd-kit/react` (column reordering)
- **Encryption**: TweetNaCl (XSalsa20-Poly1305 `secretbox`)
- **AI**: Google Gemini through OpenRouter (via Vercel AI SDK, `zod` schemas) for retrospective summaries and card sorting

### Project Structure
```
index.html                     # SPA entry (title, meta, #root, inline script that applies the theme before paint)
vite.config.ts                 # Vite config: React + Tailwind plugins, @ alias, port 3000
vercel.json                    # Vercel: Vite build into dist/, SPA fallback, cached assets
components.json                # shadcn/ui config (style radix-vega, CSS variables)
scripts/check-contrast.ts      # WCAG check of the theme tokens (pnpm check:contrast)
supabase/
├── config.toml                # Supabase CLI config (local stack, verify_jwt of the functions)
├── migrations/                # Schema + RPC data API (SQL)
└── functions/                 # Edge Functions (Deno), each with a deno.json that pins its npm imports
    ├── _shared/               # ai.ts (OpenRouter model, error log), cors.ts
    ├── summarize/             # AI summary, streamed
    └── categorize/            # AI card sorting
tests/
├── db/                        # Database API tests (node:test + PGlite)
├── unit/                      # Unit tests of pure modules (node:test)
└── *.spec.ts                  # Playwright E2E tests
src/
├── main.tsx                   # Mounts providers + RouterProvider
├── router.tsx                 # Route table (lazy-loaded pages)
├── globals.css                # Tailwind entry + theme tokens (light/dark) + summary markdown styles
├── supabaseClient.ts          # Typed supabase-js client
├── routes/                    # Pages
│   ├── HomePage.tsx
│   ├── create-retro/          # Retro creation page + form
│   ├── retro/                 # /retro/:id page, layout and components
│   │   └── join/              # Guest join page: retro name, host, who is in (live), board preview, name form
│   ├── DisconnectedPage.tsx
│   └── NotFoundPage.tsx       # Also the catch-all (*) route
├── components/                # React components
│   └── ui/                    # shadcn/ui components (add more with `pnpm shadcn add <name>`)
├── hooks/
│   ├── api/query|mutation/    # React Query hooks over src/lib/retrospectiveApi.ts
│   ├── useRetrospectiveId.ts  # Reads :id inside /retro/:id
│   ├── useRealtimeSubscription.ts  # Supabase Realtime setup
│   ├── useLobbyPresence.ts         # Who is in a retro, watched from the join page without joining
│   └── useRealtimeActions.ts       # Realtime broadcast helpers
├── stores/                    # Zustand stores
├── providers/QueryProvider.tsx
├── types/
│   ├── database.ts            # supabase-js Database type (RPC signatures)
│   └── Retro.ts               # UI types + raw RPC record types
├── constants/                 # Routes, external links and realtime event keys
└── lib/
    ├── retrospectiveApi.ts    # One typed wrapper per RPC function
    ├── cryptoClient.ts        # Encryption/decryption utilities
    ├── realtimeChannel.ts     # createRealtimeChannel(): safe supabase.channel() for components
    ├── presence.ts            # getOnlineUsers(): one presence entry per user
    ├── lobby.ts               # Wording of the join page's "who is in" panel (pure, unit-tested)
    ├── retroUtils.ts          # Timer formatting, summary without AI (markdown), print dialog
    ├── summary.ts             # AI summary: what the browser sends to the summarize function (pure, unit-tested)
    ├── categorization.ts      # Card sorting: AI answer -> categories to save, and grouping for display
    └── utils.ts               # cn() helper
```

### Database Schema
Tables in `public` (the first three were created by Prisma; `supabase/migrations/*_baseline_schema.sql` reproduces them and is a no-op where they exist):
- **retrospectives**: `name`, `admin_id`, `status` ('active' | 'ended'), `settings` JSON (timer, enableChat, enablePassword, allowVotes, allowMessages), `secret_word`, `created_at`/`end_date` (timestamptz)
- **retrospective_sections**: columns of a retro, `name`, `sort_order`
- **retrospective_posts**: encrypted `content`, `user_id`, `votes` (text[] of user ids), `created_at`, `category_id` and `duplicate_of` (card sorting, both nullable, `ON DELETE SET NULL`)
- **retrospective_categories**: topics the AI card sorting grouped a section's posts under: `section_id`, encrypted `name`, `sort_order`

Ids are text UUIDs generated by the database. Legacy CamelCase tables from the old Prisma schema may still exist in production; only the old Next.js app reads them, through Prisma as their owner. `*_close_legacy_tables.sql` closes them to the API roles: their policies let anyone read them.

Retrospectives are short-lived: ended ones are deleted 10 minutes after `end_date`, and unfinished ones 6 hours after `created_at`, with their sections, posts and categories (cascade). A `pg_cron` job (`delete-expired-retrospectives`, every minute) calls `private.delete_expired_retrospectives()`; where pg_cron is missing (PGlite) the migration only creates the function. Production also has older cron jobs for the legacy tables, created by hand.

### Key Architectural Patterns

#### Routing (React Router)
- Routes live in `src/router.tsx`; pages other than Home/NotFound are lazy-loaded.
- Navigate with `<Link to>` / `useNavigate()`; redirect during render with `<Navigate to replace />`.
- Inside `/retro/:id`, read the id with `useRetrospectiveId()`.
- The host must serve `index.html` for every path (SPA fallback) so deep links like `/retro/:id` work. On Vercel, `vercel.json` does it and also sets the framework: the Vercel project's own preset is still Next.js.

#### Data layer (Supabase RPC)
- Clients use the public anon key, so the tables are closed to them: RLS is enabled with no policies and table privileges are revoked from `anon`/`authenticated`. Otherwise anyone could list every retrospective.
- The data API is a set of `SECURITY DEFINER` functions in `public` (`create_retrospective`, `get_retrospective`, `set_retrospective_admin`, `end_retrospective`, `update_retrospective_settings`, `update_section_name`, `reorder_sections`, `save_post_categories`, `create_post`, `delete_post`, `add_vote`, `remove_vote`). Knowing a retrospective id is the capability, as with a shared link. Helpers live in the non-exposed `private` schema.
- The functions validate input and state: posts/sections must belong to the given retro, writes require an active retro, `allowMessages`/`allowVotes` are enforced, votes are atomic and idempotent, column names and `enablePassword` are derived in SQL.
- There is no identity yet: `admin_id`/`user_id` are client-generated and `get_retrospective` returns `secret_word` for the client-side join check. Phase 4 fixes this.
- Frontend: `src/lib/retrospectiveApi.ts` wraps each function (`supabase.rpc(...).throwOnError()`), React Query hooks in `src/hooks/api/` call it, and `useRetrospectiveQuery` maps the snake_case record to the camelCase `RetrospectiveData`.
- Changing the API: add a new migration (`pnpm supabase migration new ...`), update `src/types/database.ts` (or run `pnpm db:types`), the wrapper, and `tests/db`.

#### Realtime System (Supabase)
The app uses Supabase Realtime for:
1. **Presence tracking**: Who's online, who's the admin/host
2. **Broadcast events**: Admin changes, timer controls, user kicks, etc.

Data changes are not streamed from the database: after a mutation the client broadcasts `revalidate` and the other clients refetch the retrospective. Clients also refetch when they (re)subscribe and when someone joins, to catch up on changes nobody announced to them.

**Key files:**
- `useRealtimeSubscription.ts` - The only place that creates and listens on the retro channel; handlers read the stores with `getState()` when an event arrives (no stale closures)
- `useRealtimeActions.ts` - Broadcast helpers; they send only through the channel that hook joined (stored in `usePresenceStore.channel`) and drop messages until then
- `src/lib/realtimeChannel.ts` - `createRealtimeChannel()`: use it instead of `supabase.channel()` in components (see below)
- `realtimeEventKeys.ts` - Event name constants

**Realtime flow:**
1. Each retro has a channel: `retrospective:{retroId}`, with the user id as presence key. Chat uses `messages:{retroId}` and `notifications:{retroId}`.
2. Users track `{ id, name, avatarUrl, joinedAt }` with the Presence API.
3. Broadcast events propagate actions (timer, typing, host changes, the key, etc.).
4. Host: `admin_id` in the database is the source of truth (`usePresenceStore.adminId` follows the fetched retro). If the host is offline for more than 5 s, the user connected the longest saves themselves with `set_retrospective_admin` and broadcasts `assign-new-admin`; the others refetch.
5. "Typing..." comes from `writing` broadcasts (renewed every 2 s while typing) and expires after 6 s without one.
6. Join page (`src/routes/retro/join`, shown while `currentUser` is the guest): `useLobbyPresence` subscribes to the retro channel **without tracking**, so it shows the host and who is in while staying invisible (no "joined" toast, no key handed over, not a host candidate). It refetches on `revalidate`/`assign-new-admin`/`end-retro`. Joining unmounts it and `useRealtimeSubscription` takes the channel over.

**supabase-js pitfalls** (why `createRealtimeChannel` exists): `supabase.channel(topic)` returns any existing channel with that topic and ignores the new options, and a removed channel stays in that list until the server confirms it left. Removing the last channel also disconnects the socket, and `subscribe()` cannot reconnect while it is still disconnecting. Never call `supabase.channel()` just to send.

#### Column reordering (host only)
- The host drags a column by its grip (`ColumnDragHandle`); the order is `retrospective_sections.sort_order`, saved with `reorder_sections` (the full list of section ids, rejected if stale) and announced with `revalidate`.
- `RetroCardGroup` wraps the columns in `DragDropProvider` + `SortableColumn` (`src/components/SortableColumn.tsx`) and shows the new order with `useOptimistic` until the saved one is fetched.
- dnd-kit moves the column's DOM node while dragging, so `onDragEnd` must update React state right away. Participants' columns are not attached to dnd-kit: its accessibility plugin would make them focusable "draggables" even when disabled.
- `KeepFocusOnReorder` gives the focus back to a participant whose column moved while they were typing (moving a DOM node drops its focus).

#### Card sorting (host only, AI)
- The host's **Sort** button (`SortCardsPopover` in the host controls) runs `useSortCards`: it decrypts each column's readable posts in the browser and sends only their text, column by column, to the `categorize` Edge Function with `supabase.functions.invoke` (no ids, authors, votes or key). The function asks the model (`generateObject` + zod schema), once per column, for the groups of duplicates and the categories, as card numbers.
- `src/lib/categorization.ts` (pure, unit-tested) distrusts the answer: `buildColumnCategories()` keeps every card in exactly one category ("Other" for the ones left out), merges same-name categories, stacks each group of duplicates under its most-voted card (in that card's category) and orders categories by size. The names are encrypted before `save_post_categories` stores them.
- `save_post_categories` replaces the retro's categories atomically (an empty list ungroups) and only puts a post in a category of its own section: **sorting never moves a post to another column**. Unknown ids (deleted meanwhile) are skipped; posts added later have no category.
- `RetroCard` shows a column grouped only once it has categories: `groupColumnPosts()` builds the groups ("Added after sorting" first, then the categories in order) and the stacks (sorted by unique voters); `RetroPost`/`PostGroup` render them, duplicates collapsed under "N similar".

#### End-to-End Encryption
All post content is encrypted client-side using TweetNaCl:
1. **Key generation**: Admin generates symmetric key on retro creation
2. **Key distribution**: Every participant holding the key broadcasts it when someone else joins, so newcomers and people who reload get it even after the host left
3. **Encryption/Decryption**: Posts encrypted before DB write, decrypted on read (`tryDecryptMessage()` in render, so a post encrypted with another key is hidden instead of crashing the page)
4. **Utilities**: `src/lib/cryptoClient.ts` - `encryptMessage()`, `decryptMessage()`, `tryDecryptMessage()`, `generateSymmetricKey()`

The symmetric key is stored in Zustand (`usePresenceStore`) and never sent to the server. It lives only in memory: if everyone leaves or reloads, the posts can no longer be decrypted. The AI features get the decrypted text of the posts instead of the key, and the card sorting's category names are encrypted like posts.

#### State Management (Zustand)
Main stores:
- **usePresenceStore**: Online users, admin ID, symmetric key, participant history, scoped to `retrospectiveId` (`enterRetrospective()` clears them when switching retros). Only `currentUser` is persisted, in `sessionStorage` key `snapretro-session`
- **useTypingStore**: Who else is typing, per section
- **useAdminStore**: Timer state, time remaining, admin controls
- **useRetroSummaryStore**: AI summary display content
- **useThemeStore**: Light / dark / system theme, saved in `localStorage` key `snapretro-theme`; toggles `.dark` on `<html>`. The inline script in `index.html` applies it before the first paint and must stay in sync with it

#### AI Edge Functions
- `summarize` and `categorize` in `supabase/functions` (Deno). Both use the Vercel AI SDK with OpenRouter (`getAiModel()` in `_shared/ai.ts`), validate the body with zod and answer CORS (`_shared/cors.ts`): the SPA calls them from another origin.
- Secrets `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`: locally from `.env` (`pnpm dev:functions`), in production with `supabase secrets set`. Deploy with `supabase functions deploy summarize categorize`.
- `verify_jwt = false` in `supabase/config.toml`: the Publishable key is not a JWT and there are no user sessions yet. They are public endpoints, like the data API; phase 4 can check the caller.
- npm imports are pinned in each function's `deno.json` (same versions as the SPA's AI SDK). Do not commit `deno.lock`.
- Functions cannot import from `src/`: the request/response shapes are mirrored by hand (`src/lib/summary.ts`, `src/lib/categorization.ts`).

#### AI Summary Generation
- The host turns on "Generate Summary with AI" when ending the retro. `useSummarize` decrypts the posts in the browser and `buildSummaryInput()` (`src/lib/summary.ts`) keeps only the host, date, participants and, per column, each readable post's text and vote count, most-voted first.
- It streams from the `summarize` function through `useCompletion` (`edgeFunctionRequest()` in `src/supabaseClient.ts` gives the URL and headers).
- `RetroContextProvider` broadcasts the final text with `end-retro`. If the AI summary fails, the host gets a toast and the summary without AI (`generateMarkdownFromJSON()`) is broadcast instead, so the retro still ends for everyone.

### Local Development Setup

**Prerequisites:** Node.js >= 22.18, pnpm, Docker (for `pnpm db:start`).

**First-time setup:**
1. `pnpm install` (also downloads the Supabase CLI binary)
2. `pnpm db:start` - applies `supabase/migrations` and prints the Project URL and the Publishable key
3. Copy `.env.development_copy` to `.env` (it already has the local stack's defaults):
   ```
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_ANON_KEY=<Publishable key (sb_publishable_...) or legacy anon key>
   OPENROUTER_API_KEY=<your_key>
   OPENROUTER_MODEL=google/gemini-2.5-flash-lite
   ```
   `VITE_*` variables are inlined at build time: they must be set when running `pnpm build`.
4. `pnpm dev`, plus `pnpm dev:functions` for the AI features

### Path Aliases
The project uses `@/*` to reference `src/*` (tsconfig `paths`, resolved by Vite via `resolve.tsconfigPaths`):
```typescript
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
```

### Important Conventions
- **No `'use client'` / `'use server'`**: everything under `src/` is browser code. Server code lives only in `supabase/` (SQL functions, Edge Functions).
- **Data access only through RPC**: never query tables from the client; go through `src/lib/retrospectiveApi.ts`.
- **Env vars**: read with `import.meta.env.VITE_*`; declare new ones in `src/vite-env.d.ts`. Never put secrets in `VITE_*` variables.
- **Encryption**: All user-generated content (posts) must be encrypted before DB write
- **Admin Role**: The creator hosts; if the host leaves, the longest-connected participant takes over and it is saved in the database
- **StrictMode is off** (matches the old `reactStrictMode: false`); check the realtime subscriptions before enabling it.
- **Colors only from theme tokens**: use `bg-background`, `text-muted-foreground`, `bg-primary`, `bg-surface`... never palette colors (`violet-500`, `neutral-800`) or `dark:` color overrides. Light and dark differ only in `src/globals.css`; after changing a token run `pnpm check:contrast`. Tinted backgrounds stay at `bg-x/10` (`/15` on hover), the range that check covers.
- **Printing**: the summary's "Export PDF" opens the browser's print dialog (`printWithTitle`). Hide what should not be on paper with `print:hidden`. The dark tokens are wrapped in `@media screen`, so paper always uses the light theme.
- **Toasts**: `import { toast } from 'sonner'` (`toast()`, `toast.success()`, `toast.error()`).
- **Icons**: lucide-react; brand marks lucide lacks live in `src/components/icons.tsx`.
