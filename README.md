<h1 align="center">SnapRetro</h1>

<p align="center"><strong>Real-time retrospectives for agile teams</strong></p>

<p align="center">
  Create a board, share a link, and turn team feedback into next steps.<br>
  Free and open source. No account needed.
</p>

<p align="center">
  <a href="https://www.snapretro.app/"><strong>Open SnapRetro</strong></a> ·
  <a href="#quick-start">Run locally</a> ·
  <a href="#contributing">Contribute</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/retrospective-dark.png">
  <img src="docs/images/retrospective-light.png" alt="Example SnapRetro board with three columns, vote counts, a shared timer, and host controls." width="1200">
</picture>

## Run a retrospective

1. **Start a board and share the link.** Teammates join with a display name. The host can add a
   secret-word prompt when people join.
2. **Collect feedback together.** Rename the columns to fit your session. See who's online, use a
   shared countdown and optional chat, and vote on posts to decide what to discuss first. If
   you've configured OpenRouter, the host can **Sort** the cards: AI groups each column by topic
   and stacks repeated cards, without moving any card to another column.
3. **Wrap up and share the outcome.** Close the session, then copy the Markdown recap or save it as
   a PDF from the browser's print dialog. If you've configured OpenRouter, the recap can be an AI
   summary.

## Quick start

You'll need **Node.js 22.18 or newer**, **pnpm**, and a running **Docker** engine.

1. Clone the repository and install dependencies, including the Supabase CLI.

   ```bash
   git clone https://github.com/jorgepedraza88/snapretro.git
   cd snapretro
   pnpm install
   ```

2. Start the local Supabase stack. The first run downloads the Docker images and applies the
   database migrations.

   ```bash
   pnpm db:start
   ```

3. Copy [`.env.development_copy`](.env.development_copy) to `.env`. Use the **Project URL** and
   **Publishable key** printed by the CLI.

   ```dotenv
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_ANON_KEY=your-local-publishable-key
   ```

   A legacy Supabase `anon` key also works. To retrieve these values later, run
   `pnpm exec supabase status`. Supabase Studio is available at
   [http://127.0.0.1:54323](http://127.0.0.1:54323).

4. Start the web app and open [http://localhost:3000](http://localhost:3000).

   ```bash
   pnpm dev:web
   ```

### Optional AI features

Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` in `.env`. The template uses
`google/gemini-2.5-flash-lite` as the model ID. Run `pnpm dev` to start Vite and the Next.js AI API
together. When ending a retrospective, enable **Generate Summary with AI** to get an AI summary.
During the session, the host's **Sort** button groups the cards by topic.

The browser encrypts board posts before saving them. The session key lives in participants'
browser memory, so copy or export the recap before everyone leaves. When AI summarization is enabled
for a session, the summary API decrypts the posts and sends their contents to OpenRouter. Sorting
sends the text of the cards, decrypted in the host's browser, and saves the category names
encrypted.

## Development

| Command                     | What it does                                                                     |
| --------------------------- | -------------------------------------------------------------------------------- |
| `pnpm typecheck`            | Check the SPA's TypeScript types.                                                |
| `pnpm build`                | Type-check and build the SPA into `dist/`.                                       |
| `pnpm test:db`              | Apply the migrations and test the database API with PGlite. Runs without Docker. |
| `pnpm test:unit`            | Run the unit tests of the pure modules (card sorting logic).                     |
| `pnpm exec playwright test` | Run browser tests with the app and Supabase already running.                     |
| `pnpm db:reset`             | Recreate the local database from migrations, clearing existing local data.       |

Before your first Playwright run, install its browsers with `pnpm exec playwright install`.

### Architecture

- **Web app** · A React and TypeScript SPA built with Vite, React Router, Tailwind CSS, and shadcn/ui.
- **Database and collaboration** · Supabase serves the data API through Postgres functions and
  synchronizes sessions through Realtime. The schema and API live in
  [`supabase/migrations/`](supabase/migrations/).
- **AI features** · Optional Next.js API routes for [summaries](src/app/api/summarize/route.ts) and
  [card sorting](src/app/api/categorize/route.ts) call OpenRouter using server-side credentials.

### Self-hosting

Follow the [Supabase Docker guide](https://supabase.com/docs/guides/self-hosting/docker) to run your
own Supabase instance. Apply SnapRetro's migrations from the repository root.

```bash
pnpm exec supabase db push --db-url "<postgres-connection-string>"
```

Set the instance's API URL and public client key in the `VITE_SUPABASE_*` variables before building.
Serve `dist/` with an `index.html` fallback so shared links under `/retro/:id` work. To offer AI
summaries and card sorting, also serve the Next.js API and route `/api/summarize` and
`/api/categorize` to it.

## Contributing

See the [contribution guide](CONTRIBUTING.md) to open a pull request, or
[open an issue](https://github.com/jorgepedraza88/snapretro/issues) to report a bug or suggest a feature.

## License

SnapRetro is open source under the [MIT License](LICENSE).
