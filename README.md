# MZS paper ballot counter

The operator enters each contested candidate's cumulative paper ballot tally. The public display refreshes every three seconds and shows the current paper ballot tally immediately. The sample preview uses temporary browser state.

- `/results` — public paper ballot results (also available at `/`)
- `/operator` — authenticated counter
- `/preview.html` — interactive sample

Configure the dedicated PostgreSQL connection as `DATABASE_URL` and the production operator credential as `OPERATOR_KEY`. The build command `node migrate.mjs` initializes the schema and generates the `public` directory. On first migration, existing paper counts are copied to the new table.
