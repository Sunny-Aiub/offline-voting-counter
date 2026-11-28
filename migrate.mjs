import pg from 'pg';
import {readFile, mkdir, copyFile} from 'node:fs/promises';
const db = new pg.Client({connectionString:process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL});
await db.connect();
try { await db.query(await readFile('tally.sql','utf8')); }
finally { await db.end(); }
await mkdir('public',{recursive:true});
for (const file of ['index.html','preview.html','style.css']) await copyFile(file,'public/'+file);
