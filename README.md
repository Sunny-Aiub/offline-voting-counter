# MZS paper count

Standalone 28 November 2026 counting app. Use a new PostgreSQL database and run schema.sql as the dedicated project database owner. Set DATABASE_URL to its pooled TLS connection string and set OPERATOR_KEY to a randomly generated secret of at least 32 bytes in the standalone Vercel project's production environment. Keep both values server-side.

At /operator, upload the commission's verified final online totals as a JSON array. Include every official candidate in ballot order. Field shape: {"id":"official-candidate-id","office":"official office name","name":"official candidate name","seats":1,"onlineVotes":0}. Use distinct IDs, and use the same seat limit for each candidate in an office. Confirm the official paper ballot selection rules before opening counting. The baseline is a one-time import. The app has no connection to the online election system.

Assign a separate sequential counting number to each anonymous paper ballot. Never enter voter identifiers. Save the selections once per ballot. If a save times out, retry the same number with the same selections. A different selection set with an already saved number is rejected. Empty selections record a counted ballot with no candidate votes.

The root page polls every 2.5 seconds and releases combined counts from 17:00 Asia/Dhaka on election day.

## Manual counting preview

Open `preview.html` in a browser. This standalone preview includes the official candidate photos, online totals imported from a CSV with `ballot_no,online_votes`, and manual cumulative paper vote entry. The viewer sorts each contested office by combined votes. Candidates elected unopposed, including the four vice-presidents, show their elected status.

The preview uses temporary browser state. The deployed app at `/` and `/operator` uses the PostgreSQL ballot-entry workflow described above.
