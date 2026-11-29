# Reading Room

A personal reading companion. It is built to make picking up the next book easy, not to measure how much you got out of the last one.

- **Two slots**: a main book and a side book, each with its own queue of candidates.
- **Resume cards** on the home screen: progress, position, your last one-line recap and when you last read.
- **Log a session in under 30 seconds**: new position plus three optional prompts (recap, what stayed with you, curious questions).
- **Shelf** with Reading, Up next, Finished, Paused and Dropped.
- **Book page** with a timeline of recaps and notes, session history and open questions.
- **Finish flow** that offers the next candidate for the free slot.
- **Export** to JSON (full backup, re-importable) or CSV.

Nothing is mandatory and there are no streaks, scores or flashcards.

## Running locally

```sh
npm install
npm run dev
```

Without Supabase settings the app stores everything in the browser (localStorage). That is fine for trying it out; use Supabase to sync between phone and desktop.

## Connecting Supabase (sync + private login)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the project's **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). It creates the `books`, `sessions` and `questions` tables with row-level security, so each account can only read its own rows.
3. In **Authentication > URL Configuration**, set **Site URL** to where the app is hosted (for GitHub Pages: `https://abhishekangira.github.io/reading-system/`) and add `http://localhost:5173` to the redirect URLs for local use.
4. In **Project Settings > API**, copy the project URL and the `anon` public key.
   - Locally: copy `.env.example` to `.env.local` and fill them in.
   - For GitHub Pages: add them as repository **variables** (Settings > Secrets and variables > Actions > Variables) named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Open the app, sign in with the emailed link, then in **Authentication > Sign In / Providers** turn off **Allow new users to sign up** so nobody else can create an account.

The anon key is designed to be public; row-level security is what keeps the data private.

## Hosting on GitHub Pages

In the repository's **Settings > Pages**, set **Source** to **GitHub Actions**. Every push to `main` then builds and deploys via `.github/workflows/deploy.yml`.

## How the code is organised

```
src/
  lib/types.ts          data model (Book, Session, Question)
  lib/store.tsx         all state changes (slots, queues, sessions, finish, drop…)
  lib/storage/          swappable backends: local.ts (browser) and supabase.ts
  lib/bookSearch.ts     Open Library lookup, Google Books fallback
  lib/exporter.ts       JSON/CSV export and JSON import
  components/flows.tsx  log session, finish → next book, start-in-slot sheets
  pages/                Home, Shelf, BookPage, AddBook, Settings, Login
supabase/schema.sql     database tables and row-level security
```

Every record is stored as JSON (`data jsonb` in Supabase), so later phases can add fields such as ratings, tags, reflections or passages without a database migration. Sessions keep `progressBefore` and `progress`, which is enough for a later heatmap or weekly target, and questions keep the position they were asked at, so a later spoiler-safe companion knows how far the reader had got.
