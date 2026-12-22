# Weeklog

Weeklog watches Google Tasks and keeps a weekly record of what you finished and what you missed.

Google Tasks is a poor archive. Completed items can be cleared, deleted tasks disappear from the apps, and there is no week view of unfinished work. Weeklog syncs every list, including completed, hidden, and recently deleted tasks, and stores that copy. After Google no longer has a task, the miss stays on this week's record and in the statistics.

## What it tracks

- Tasks completed today
- Tasks that are still unfinished
- Tasks missed during the current week, Monday through Sunday
- On-time rate, misses by list, and the last four weeks

A dated task counts as missed if it is still unfinished after its due day. Finishing it later is recorded as late, and the original day stays missed. An undated task counts as missed if it is still unfinished two days after Weeklog first saw it. If Google deletes or clears an unfinished task sooner, Weeklog records the miss immediately.

Days use the `America/Edmonton` time zone unless you change it in the app.

## Run locally

```bash
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43187](http://127.0.0.1:43187).

Until Google is connected, Weeklog loads a sample week so the dashboard, missed-task list, and statistics can be used immediately. Local history is stored in `.pglite/`. Set `PGLITE_DIR` to keep that folder somewhere else.

To serve a built copy:

```bash
npm run build
npx next start -H 0.0.0.0 -p 43187
```

`next start` uses the same `.pglite/` folder, so a restart keeps the week.

```bash
npm test
npm run lint
```

## Connect Google Tasks

1. In Google Cloud, create a project and enable the Google Tasks API.
2. Create an OAuth client of type Web application.
3. Add this authorized redirect URI:

   `http://127.0.0.1:43187/api/google/callback`

   If the app is hosted elsewhere, use that host instead, for example `http://100.71.165.69:43187/api/google/callback`.

4. Set these environment variables before starting the app:

   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI` if the app is not served from `http://127.0.0.1:43187`

Weeklog requests read-only Tasks access. The refresh token is stored in the app database and is never sent to the browser.

While the app is running, it syncs on startup, when the dashboard is opened after 15 minutes, when you press **Sync now**, and every 15 minutes in the background. `POST /api/sync` can also be called from a local scheduler.

## Publish

The app declares a Postgres database in `cursor-app.json`. On a published host, `DATABASE_URL` is provided by the platform. Locally, leave `DATABASE_URL` unset so the app uses PGlite.
