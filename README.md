# SnapRetro

SnapRetro is a free tool to create and manage retrospective meetings. It is an alternative to Parabol, built as a React single-page app (Vite) on top of Supabase, with Tailwind CSS.

## How to Run the Project Locally

Requirements: Node.js 22.18 or newer, pnpm, and Docker (the local Supabase stack runs in containers).

1. **Install dependencies**

   ```bash
   pnpm install
   ```

   This also downloads the Supabase CLI used by the `db:*` scripts.

2. **Start Supabase**

   ```bash
   pnpm db:start
   ```

   The first run pulls the Supabase Docker images (a few GB). When it finishes it prints the Project URL, the Publishable key and the Studio URL (http://127.0.0.1:54323). The schema and the database API in `supabase/migrations` are applied automatically; `pnpm db:reset` rebuilds the database from them at any time.

3. **Configure the environment**

   Copy `.env.development_copy` to `.env`. It already has the local stack's default values:

   ```bash
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_ANON_KEY=<Publishable key printed by pnpm db:start>
   OPENROUTER_API_KEY=<only needed for AI summaries>
   OPENROUTER_MODEL=google/gemini-2.5-flash-lite
   ```

   `VITE_SUPABASE_ANON_KEY` accepts a Publishable key (`sb_publishable_...`) or a legacy anon key.
   AI summaries use Gemini through OpenRouter. Set `OPENROUTER_API_KEY` and use the OpenRouter model ID in `OPENROUTER_MODEL`. Both variables are read by the Next.js API server.

4. **Start the app**

   ```bash
   pnpm dev
   ```

   Open http://localhost:3000.

### Tests

- `pnpm test:db` - database API tests. They run the migrations in an in-memory Postgres (PGlite), so they need no Docker.
- `npx playwright test` - end-to-end tests against the app running on http://localhost:3000.

## Alternative: Self-hosted Supabase (docker-compose)

The repository also keeps `docker-compose.yml` and `.env-copy-supabase` to run a self-hosted Supabase instead of the CLI stack. Follow the steps below, then apply the migrations with `pnpm supabase db push --db-url <postgres connection string>` and point `VITE_SUPABASE_URL` to http://localhost:8000.

1. **Choose a Folder for Supabase**

   Select a folder where you will host Supabase.

2. **Get the Code**

   Clone the Supabase repository:

   ```bash
   git clone --depth 1 https://github.com/supabase/supabase
   ```

3. **Copy Configuration Files**

   After installation (this may take a few minutes), copy the following files into the `/supabase/docker` folder:

   - `.env-copy-supabase`
   - `docker-compose.yml`

4. **Navigate to the Docker Folder**

   Open your terminal and go to the docker folder:

   ```bash
   cd supabase/docker
   ```

5. **Copy the Fake Environment Variables**

   Run the following command:

   ```bash
   cp .env-copy-supabase .env
   ```

6. **Pull the Latest Docker Images**

   Execute:

   ```bash
   docker compose pull
   ```

7. **Start the Services**

   Before starting, ensure that no other instances are running on the required ports. Then, start the services in detached mode:

   ```bash
   docker compose up -d
   ```

   With these steps, your local environment with Supabase is ready.

8. **Access the Supabase Dashboard**

   - Visit: [http://localhost:8000](http://localhost:8000)
   - Login using the following credentials:
     - **User:** supabase
     - **Password:** password

   From the dashboard, you can manage your database and other Supabase functionalities. For more details, visit the [Supabase Documentation](https://supabase.com/docs).

## Project Status

This project is still a Work in Progress (WIP). The following changes are planned for future updates:

- **Complete Dark Mode Implementation**: Clean up CSS classes added by shadcn and handle dark mode manually with `dark:` classes
- **Add More E2E Tests**: Improve test coverage with additional end-to-end tests
- **Code Cleanup**: Review and refactor components where possible to improve code quality
- **Complete Homepage**: Add documentation, GIFs, and information about data usage
- **Improve ESLint Rules**: Enhance code consistency with better linting rules
- **Additional Export Options**: Enable more ways to export retrospective data
