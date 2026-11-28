# MZS offline voting counter

Standalone counting app for 28 November 2026. The public results page is at `/`, the operator page is at `/operator`, and the interactive sample is at `/preview.html`.

Set `DATABASE_URL` to the dedicated PostgreSQL database connection and configure `OPERATOR_KEY` as a server-side production secret. On a new database, apply `schema.sql` first. The Vercel build command `node migrate.mjs` applies `tally.sql` and copies the static site to the `public` output directory.

In the operator screen, upload verified online totals using the `ballot_no,online_votes` CSV columns. Enter each contested candidate's cumulative paper vote total and save. The public page refreshes every three seconds and releases the combined results at 17:00 Asia/Dhaka. The preview runs on sample data and keeps edits in browser memory.
