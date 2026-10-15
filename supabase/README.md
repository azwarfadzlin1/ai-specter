# Shared scores setup

1. Create a project at https://supabase.com/dashboard (name: `fiuu-spectre`; region: Singapore if available). Keep its database password private.
2. In **SQL Editor**, create a query, paste all of `supabase/setup.sql`, and run it. It creates two tables and four server-only functions. Rerunning it preserves scores.
3. Get the **Project URL** from the project's **Connect** dialog. Under **Settings > API Keys**, obtain a **secret key** (`sb_secret_...`). A legacy service-role key also works. The publishable key alone cannot write scores with this setup.
4. Copy `.env.example` to `.env` in this game folder if `.env` does not already exist. Fill only these server-side values:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SECRET_KEY=YOUR_SECRET_KEY
   ```

   Never share the secret in chat, screenshots, frontend code or Git. `.env` is ignored by this project. No database password is needed in the app.
5. Restart `npm.cmd run dev` (stop the existing game server first). Its terminal should say **Shared leaderboard: Supabase**.
6. Play a run as `Azwar`. In another browser, enter ` azwar `: it should load the same personal best. Play as a different name to get a separate leaderboard entry. Check **Table Editor > fraud_runs** to see saved runs.

Names are normalized (case, whitespace, Unicode compatibility forms). The server calculates scores and saves each run once. Each name gets one leaderboard row containing its best run. Entering someone else's name shares their scores; there is intentionally no login or ownership check. Changing names selects a different score history, rather than renaming or deleting old scores. The browser remembers the last name used.

The browser calls our game server, which accesses Supabase with its server-only secret. Tables have RLS enabled and no public read/write policies. No Supabase Auth setup, Storage bucket or browser publishable key is needed. The existing leaderboard refreshes every five seconds; this does not use Supabase Realtime.

With no Supabase settings, local SQLite still works. Existing local runs are regrouped by normalized name without deleting history. Switching to Supabase starts with its own score history: local practice runs are not automatically uploaded. If Supabase is configured but unavailable, the app reports a save failure and allows retry instead of silently storing scores locally.

Supabase connection alone does not make localhost reachable over mobile data. For public hosting, import this repository into Vercel with preset Vite, root `./`, and the same two environment variables. `api/` supplies the server endpoints and `vercel.json` supplies the build settings. The QR automatically uses the Vercel/custom hostname; `PUBLIC_URL` is an optional override once the custom domain is attached. Uploading only `dist/` to static hosting will not provide score endpoints. Optional paid-avatar quota currently uses process memory in Supabase mode; persist that quota before enabling avatars across multiple server instances.
