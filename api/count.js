import { timingSafeEqual } from 'node:crypto';
import pg from 'pg';

const pool = process.env.DATABASE_URL && new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
const queries = {
  count_snapshot: 'select count_snapshot() as result',
  count_load: 'select count_load($1::jsonb) as result',
  count_record: 'select count_record($1::integer, $2::text[]) as result'
};

const publicationTime = Date.parse('2026-11-28T17:00:00+06:00');

function isOperator(req) {
  const key = process.env.OPERATOR_KEY;
  if (!key) return false;
  const expected = Buffer.from('Bearer ' + key);
  const supplied = Buffer.from(req.headers.authorization || '');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function rpc(name, args = {}) {
  if (!pool) throw new Error('Database is not configured');
  const params = { count_snapshot: [], count_load: [JSON.stringify(args.rows)],
    count_record: [args.ballot_serial, args.ballot_choices] };
  try {
    const { rows } = await pool.query(queries[name], params[name]);
    return rows[0].result;
  } catch (error) {
    throw Object.assign(new Error('Database request failed'), { conflict: error.code === 'P0001' });
  }
}

function validBaseline(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.length <= 250 &&
    rows.every(row => row && ['id', 'office', 'name'].every(field =>
      typeof row[field] === 'string' && row[field].trim() === row[field] &&
      row[field].length > 0 && row[field].length <= 160) &&
      Number.isInteger(row.seats) && row.seats > 0 && row.seats <= 50 &&
      Number.isInteger(row.onlineVotes) && row.onlineVotes >= 0 && row.onlineVotes <= 100000) &&
    new Set(rows.map(row => row.id)).size === rows.length;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const operator = isOperator(req);
  const published = Date.now() >= publicationTime;
  try {
    if (req.method === 'GET') {
      if (req.query?.operator === '1' && !operator) return res.status(401).json({ error: 'অ্যাক্সেস কী সঠিক নয়।' });
      if (!operator && !published) return res.json({ published });
      const snapshot = await rpc('count_snapshot');
      const { rows } = await pool.query('select id, votes from count_candidate_tally');
      const votes = new Map(rows.map(row => [row.id, row.votes]));
      for (const candidate of snapshot.candidates) {
        candidate.paperVotes = votes.get(candidate.id) ?? candidate.paperVotes;
      }
      return res.json({ published, operator, ...snapshot });
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!operator) return res.status(401).json({ error: 'অ্যাক্সেস কী সঠিক নয়।' });
    const { action, rows, serial, choices } = req.body || {};
    if (action === 'load' && validBaseline(rows)) {
      await rpc('count_load', { rows });
    } else if (action === 'tally' && typeof req.body.id === 'string' &&
        Number.isInteger(req.body.votes) && req.body.votes >= 0 && req.body.votes <= 575) {
      const result = await pool.query(`
        insert into count_candidate_tally (id, votes)
        select c.id, $2::integer from count_candidate c where c.id = $1
        and (select count(*) from count_candidate other where other.office = c.office) > c.seats
        on conflict (id) do update set votes = excluded.votes
      `, [req.body.id, req.body.votes]);
      if (!result.rowCount) return res.status(409).json({error:'এন্ট্রি গ্রহণ করা হয়নি।'});
    } else if (action === 'record' && Number.isInteger(serial) && serial > 0 && serial <= 100000 &&
      Array.isArray(choices) && choices.length <= 250 &&
      choices.every(choice => typeof choice === 'string' && choice.length <= 160)) {
      await rpc('count_record', { ballot_serial: serial, ballot_choices: [...choices].sort() });
    } else {
      return res.status(400).json({ error: 'ইনপুট যাচাই করুন।' });
    }
    return res.json({ saved: true });
  } catch (error) {
    if (error.conflict) return res.status(409).json({ error: 'এন্ট্রি গ্রহণ করা হয়নি। ব্যালট নম্বর, আসনসীমা ও আগের এন্ট্রি যাচাই করুন।' });
    return res.status(503).json({ error: 'সার্ভারে সংযোগ পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।' });
  }
}
