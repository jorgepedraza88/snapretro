---
trigger: model_decision
description: When need information about this specific project. 
---

This file provides guidance to AI Agent when working with code in this repository.

## Project Overview

SnapRetro is a free, real-time retrospective meeting tool built as a React SPA (Vite), Supabase, and Tailwind CSS. It's an alternative to Parabol, featuring encrypted messaging, AI-powered summaries, and collaborative session management.

### Migration in progress (branch `feat/spa`)
The app is moving from Next.js (SSR) to a static SPA backed directly by Supabase:
1. **Phase 1 (done)**: UI runs on Vite + React Router. The REST API in `src/app/api` is still served by Next.js route handlers (Prisma) — a temporary bridge.
2. **Phase 2**: data layer talks to Supabase directly (`supabase-js`, RPC functions, SQL migrations). Removes Next.js, Prisma, `src/app/api`, `tsconfig.next.json` and `next.config.ts`.
3. **Phase 3**: AI summary moves to a Supabase Edge Function, decrypting posts in the browser.
4. **Phase 4 (optional)**: Supabase anonymous auth + strict RLS.

## Development Commands

### Core Commands
- `pnpm run dev` - Start the SPA at http://localhost:3000 (Vite) and the temporary API at http://localhost:3001 (Next.js). Vite proxies `/api` to the API.
- `pnpm run dev:web` / `pnpm run dev:api` - Start only one of them
- `pnpm run build` - Type-check and build the SPA into `dist/`
- `pnpm run preview` - Serve the production build at http://localhost:3000
- `pnpm run typecheck` - Type-check the SPA (`tsc --noEmit -p tsconfig.next.json` checks the temporary API)
- `pnpm run lint` - Broken: still calls `next lint`, which Next.js 16 removed. Needs an ESLint 9 setup.

### Database Migrations
- `pnpm run migrate:development --name <migration_name>` - Run Prisma migration for development
- `pnpm run migrate:production --name <migration_name>` - Run Prisma migration for production

### Testing
- `npx playwright test` - Run all E2E tests (expects the app on http://localhost:3000)
- `npx playwright test --ui` - Run tests in UI mode
- `npx playwright test tests/create-retro.spec.ts` - Run specific test file
- `npx playwright show-report` - Show test report

## Architecture

### Tech Stack
- **Frontend**: Vite 8 + React 19 SPA, React Router 7 (data mode, `createBrowserRouter`)
- **Data fetching**: TanStack Query (React Query) + axios
- **Backend**: Supabase for realtime and authentication; temporary Next.js 16 route handlers for the REST API
- **Database**: PostgreSQL via Prisma ORM (until phase 2)
- **State Management**: Zustand
- **UI Components**: shadcn/ui (Radix UI + Tailwind CSS 3)
- **Encryption**: TweetNaCl (XSalsa20-Poly1305 `secretbox`)
- **AI**: Google Gemini (via Vercel AI SDK) for retrospective summaries

### Project Structure
```
index.html                     # SPA entry (title, meta, #root)
vite.config.ts                 # Vite config: @ alias, port 3000, /api proxy
src/
├── main.tsx                   # Mounts providers + RouterProvider
├── router.tsx                 # Route table (lazy-loaded pages)
├── globals.css                # Tailwind entry
├── routes/                    # Pages (former Next.js app/ pages)
│   ├── HomePage.tsx
│   ├── create-retro/          # Retro creation page + form
│   ├── retro/                 # /retro/:id page, layout and components
│   ├── DisconnectedPage.tsx
│   └── NotFoundPage.tsx       # Also the catch-all (*) route
├── app/api/                   # TEMPORARY Next.js route handlers (REST API, Prisma)
├── components/                # React components
│   └── ui/                    # shadcn/ui components
├── hooks/
│   ├── api/query|mutation/    # React Query hooks calling the REST API
│   ├── useRetrospectiveId.ts  # Reads :id inside /retro/:id
│   ├── useRealtimeSubscription.ts  # Supabase Realtime setup
│   └── useRealtimeActions.ts       # Realtime broadcast helpers
├── stores/                    # Zustand stores
├── providers/QueryProvider.tsx
├── types/                     # TypeScript type definitions
├── constants/                 # Routes and realtime event keys
└── lib/
    ├── cryptoClient.ts        # Encryption/decryption utilities
    ├── retroUtils.ts          # Sections, timer formatting, markdown export
    ├── utils.ts               # cn() helper
    └── prisma.ts              # Prisma client singleton (temporary API only)

prisma/
└── schema.prisma              # Database schema
```

### Database Schema
Three tables (snake_case, mapped by Prisma models):
- **retrospectives** (`Retrospective`): name, `admin_id`, `status`, `settings` JSON (timer, enableChat, enablePassword, allowVotes, allowMessages), `secret_word`, dates
- **retrospective_sections** (`RetrospectiveSection`): columns of a retro, `name`, `sort_order`
- **retrospective_posts** (`RetrospectivePost`): encrypted `content`, `user_id`, `votes` (array of user ids)

`useRetrospectiveQuery` maps the API's snake_case shape to the camelCase `RetrospectiveData` type.

### Key Architectural Patterns

#### Routing (React Router)
- Routes live in `src/router.tsx`; pages other than Home/NotFound are lazy-loaded.
- Navigate with `<Link to>` / `useNavigate()`; redirect during render with `<Navigate to replace />`.
- Inside `/retro/:id`, read the id with `useRetrospectiveId()`.
- The host must serve `index.html` for every path (SPA fallback) so deep links like `/retro/:id` work.

#### Data layer (temporary REST API)
React Query hooks in `src/hooks/api/` call the route handlers in `src/app/api/retro/...`:
- `useRetrospectiveQuery` - GET a retro with sections and posts
- `useRetroMutations` / `usePostMutations` / `useSectionMutations` / `useVoteMutations` - create/end retro, settings, posts, section titles, votes

Two calls bypass the hooks with axios directly: `CreateRetroForm` (POST `/api/retro`) and `useRealtimeSubscription` (PATCH `/api/retro/:id` with the new `adminId`).

The API does no authorization checks and returns `secret_word` to every client; phase 2 replaces it.

#### Realtime System (Supabase)
The app uses Supabase Realtime for:
1. **Presence tracking**: Who's online, who's the admin/host
2. **Broadcast events**: Admin changes, timer controls, user kicks, etc.

**Key files:**
- `useRealtimeSubscription.ts` - Sets up channel subscriptions and event listeners
- `useRealtimeActions.ts` - Helper functions to broadcast events
- `realtimeEventKeys.ts` - Event name constants

**Realtime flow:**
1. Each retro has a channel: `retrospective:{retroId}`
2. Users join via Presence API with their user info
3. Broadcast events propagate actions (timer, admin changes, etc.)
4. Admin reassignment happens automatically if admin leaves

#### End-to-End Encryption
All post content is encrypted client-side using TweetNaCl:
1. **Key generation**: Admin generates symmetric key on retro creation
2. **Key distribution**: Distributed via Supabase broadcast to joining users
3. **Encryption/Decryption**: Posts encrypted before DB write, decrypted on read
4. **Utilities**: `src/lib/cryptoClient.ts` - `encryptMessage()`, `decryptMessage()`, `generateSymmetricKey()`

The symmetric key is stored in Zustand (`usePresenceStore`) and never sent to the server except during AI summary generation (passed via headers).

#### State Management (Zustand)
Three main stores:
- **usePresenceStore**: Online users, admin ID, symmetric key, participant history (only `currentUser` is persisted, in `sessionStorage` key `snapretro-session`)
- **useAdminStore**: Timer state, time remaining, admin controls
- **useRetroSummaryStore**: AI summary display content

#### AI Summary Generation
- Endpoint: `POST /api/summarize` (temporary Next.js route handler)
- Uses Vercel AI SDK with Google Gemini (gemini-2.5-flash-lite)
- Decrypts all posts server-side using symmetric key from request headers
- Generates markdown summary prioritizing posts by vote count
- Only admin can trigger summary generation
- Legacy endpoint (`/api/summarize-legacy`) uses older Google Generative AI SDK

### Local Development Setup

**Prerequisites:**
1. Supabase running locally via Docker (see README.md)
2. Environment variables in `.env` (template: `.env.development_copy`):
   ```
   VITE_SUPABASE_URL=http://localhost:8000
   VITE_SUPABASE_ANON_KEY=<anon_key>
   GOOGLE_GENERATIVE_AI_API_KEY=<your_key>
   DATABASE_URL=<pooled_connection>
   DIRECT_URL=<direct_connection>
   ```
   `VITE_*` variables are inlined at build time: they must be set when running `pnpm build`.

**First-time setup:**
1. Install dependencies: `pnpm install`
2. Run migration: `pnpm run migrate:development --name init`
3. Start dev servers: `pnpm run dev`

### Path Aliases
The project uses `@/*` to reference `src/*` (tsconfig `paths`, resolved by Vite via `resolve.tsconfigPaths`):
```typescript
import { useToast } from '@/hooks/useToast';
import { ROUTES } from '@/constants/routes';
```

### Important Conventions
- **No `'use client'` / `'use server'`**: everything under `src/` (except `src/app/api`) is browser code.
- **Env vars**: read with `import.meta.env.VITE_*`; declare new ones in `src/vite-env.d.ts`. Never put secrets in `VITE_*` variables.
- **Encryption**: All user-generated content (posts) must be encrypted before DB write
- **Admin Role**: Dynamically assigned - first user becomes admin, reassigns if admin leaves
- **StrictMode is off** (matches the old `reactStrictMode: false`); check the realtime subscriptions before enabling it.
