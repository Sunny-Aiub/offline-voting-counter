# MZS paper ballot counter

The operator enters each contested candidate's cumulative paper ballot tally. The public display refreshes every three seconds and releases the tally at 17:00 Asia/Dhaka on 28 November 2026. The sample preview uses temporary browser state.

- `/` — public paper ballot results
- `/operator` — authenticated counter
- `/preview.html` — interactive sample

Configure the dedicated PostgreSQL connection as `DATABASE_URL` and the production operator credential as `OPERATOR_KEY`. The build command `node migrate.mjs` initializes the schema and generates the `public` directory. On first migration, existing paper counts are copied to the new table.
