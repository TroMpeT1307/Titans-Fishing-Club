# Angling Club – MVP

An Angular 19 web app for a SAFBAF‑affiliated bank angling club. It works on phones (bottom tab bar, big touch targets) and on PCs.

**What it does**
- **Members**: add, edit and deactivate members, with membership no., category (Senior/Lady/Junior/Veteran/Master) and contact details.
- **Competitions**: create a comp per date and venue, grouped by season.
- **Competition day** (built for a phone at the waterside):
  - **Attendance**: tap members to mark them present, add guests by name and set peg numbers if you want.
  - **Weigh‑in**: pick the angler and species, then enter the number of fish and total weight (kg or grams) and whether they were released.
  - **Results**: the ranking for the day. Guests are shown and marked as guests.
- **Season log**: a public leaderboard of members for the year, which you can filter by category. Guests don't count towards it.
- **Species & scoring**: set the points for each species.

## 1. Create the database (Supabase, free tier)
1. Sign up at https://supabase.com and create a project.
2. Go to **SQL Editor → New query**, paste in `supabase/schema.sql` and click **Run**.
3. Go to **Authentication → Users → Add user** and create a login for each committee member or weigh master.
   (Turn off public sign‑ups under Authentication → Sign In / Providers, so only people you add can log in.)
4. Go to **Project Settings → API**, copy the **Project URL** and the **anon public key**, and paste them into
   `src/environments/environment.ts`. Set your club name there too.

## 2. Run it
```bash
npm install
npm start          # http://localhost:4200 (also reachable from your phone on the same Wi-Fi)
```

## 3. Deploy to GitHub Pages (free)
1. Create a repo on GitHub and push this project, including `package-lock.json`.
   `.gitignore` keeps `node_modules` and `dist` out.
2. In the repo, go to **Settings → Pages → Source** and choose **GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` builds the site and publishes it to
   `https://<your-user>.github.io/<repo-name>/` (follow progress in the **Actions** tab).

Notes:
- The Supabase **publishable** key in `environment.ts` is safe in a public repo because Row Level Security protects the data.
  **Never** commit the secret (`sb_secret_…` / service_role) key.
- Free GitHub accounts can only publish Pages from **public** repos.
- If you use a custom domain, change `--base-href` in the workflow to `/`.

## Scoring – set it to your rules
Points for each catch line = `fish × points_per_fish + kg × points_per_kg`. Club default: **10 per fish + 10 per kg**
(an 800 g fish = 10 + 8 = 18 points). Each species can also have a **limit per angler per competition**
(Smallmouth Yellowfish: max 10).

You can change all of these on the **Species & scoring** page. The database enforces them too, not just the screen.
If your DB was set up with the first version of `schema.sql`, run `supabase/migration-002-scoring-rules.sql` once.

If your club scores the season by **placing points** (e.g. 1st on the day = 20 pts, 2nd = 19, …) rather than total weight,
that's the next thing to add. It's a change to the `season_leaderboard` view in `schema.sql`.

## Security
- Anyone can view the season log and the list of competitions.
- Members' details, attendance and weigh‑ins can only be seen or changed after logging in (enforced by Row Level Security in the DB).

## Project layout
```
supabase/schema.sql                 tables, scoring views, security
src/app/core/                       Supabase client, data access, models, login guard
src/app/pages/leaderboard           public season log
src/app/pages/competitions          list + create
src/app/pages/competition-day       attendance / weigh-in / results tabs
src/app/pages/members               member admin
src/app/pages/species               species & points
```
