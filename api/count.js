import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const candidates = new Set(JSON.parse(readFileSync(new URL('../candidate-ids.json',import.meta.url),'utf8')));
const pool = process.env.DATABASE_URL && new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  connectionTimeoutMillis: 5000,
  statement_timeout: 5000
});
const publishAt = Date.parse('2026-11-28T17:00:00+06:00');

function isOperator(req) {
  if (!process.env.OPERATOR_KEY) return false;
  const expected = Buffer.from('Bearer '+process.env.OPERATOR_KEY);
  const supplied = Buffer.from(req.headers.authorization || '');
  return supplied.length === expected.length && timingSafeEqual(supplied,expected);
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  const operator = isOperator(req);
  const published = Date.now() >= publishAt;
  if ((req.method === 'POST' || req.query?.operator === '1') && !operator) {
    return res.status(401).json({error:'অ্যাক্সেস কী সঠিক নয়।'});
  }
  try {
    if (req.method === 'GET') {
      if (!operator && !published) return res.json({published});
      const {rows} = await pool.query('select id, votes from paper_candidate_totals');
      const tally = Object.fromEntries(rows.filter(row => candidates.has(row.id)).map(row => [row.id,row.votes]));
      return res.json({published,operator,tally});
    }
    if (req.method !== 'POST') return res.status(405).end();
    const {id,votes} = req.body ?? {};
    if (!candidates.has(id) || !Number.isInteger(votes) || votes < 0 || votes > 575) {
      return res.status(400).json({error:'প্রার্থী ও ভোটসংখ্যা যাচাই করুন।'});
    }
    await pool.query(
      'insert into paper_candidate_totals (id,votes) values ($1,$2) on conflict (id) do update set votes=excluded.votes',
      [id,votes]
    );
    return res.json({saved:true});
  } catch {
    return res.status(503).json({error:'সার্ভারে সংযোগ পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।'});
  }
}
