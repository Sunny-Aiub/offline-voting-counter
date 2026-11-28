import pg from 'pg';
import {readFile, mkdir, copyFile} from 'node:fs/promises';

const db = new pg.Client({connectionString:process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL});
const ids = JSON.parse(await readFile('candidate-ids.json','utf8'));
await db.connect();
try {
  await db.query('begin');
  await db.query('select pg_advisory_xact_lock(58028816)');
  const {rows:[state]} = await db.query(`
    select to_regclass('paper_candidate_totals') as current,
      to_regclass('count_candidate_tally') as cumulative,
      to_regclass('count_ballot') as ballots
  `);
  await db.query(await readFile('schema.sql','utf8'));
  if (!state.current && state.cumulative) {
    await db.query(`
      insert into paper_candidate_totals (id,votes)
      select id,votes from count_candidate_tally where id=any($1::text[])
      on conflict do nothing
    `,[ids]);
  }
  if (!state.current && state.ballots) {
    await db.query(`
      insert into paper_candidate_totals (id,votes)
      select choice,count(*)::integer from count_ballot cross join lateral unnest(choices) as choice
      where choice=any($1::text[]) group by choice
      on conflict do nothing
    `,[ids]);
  }
  await db.query('commit');
} catch (error) {
  await db.query('rollback');
  throw error;
} finally { await db.end(); }

await mkdir('public',{recursive:true});
for (const file of ['index.html','app.js']) await copyFile(file,'public/'+file);
await copyFile('index.html','public/preview.html');
