// Takes one public note down, or lists the newest public notes. It signs in to the database with your own AWS sign-in,
// so it needs no reviewer account. Amplify's CLI runs the statement, which needs Docker running or a psql of your own.
//   node scripts/take-down.ts preview              the 20 newest public notes, with their ids
//   node scripts/take-down.ts preview <note id>    takes that note down
// A note's id is also in its address on the site, after story=.
import { execFileSync } from 'node:child_process';

const [env, id] = process.argv.slice(2);
if (env !== 'preview' && env !== 'production') throw new Error('Name the environment first: preview or production');
// The id goes into the statement as text, so it has to be an id and nothing else.
if (id !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error('That is not a note id');
const sql = id
	? `update public.stories set status = 'declined' where id = '${id}' and status = 'approved' returning id, quote`
	: "select id, created_at::date as sent, quote from public.stories where status = 'approved' order by created_at desc limit 20";
const out = execFileSync('aws', ['amplifygen3', 'db', 'query', sql, '--env', env], { encoding: 'utf8' }).trim();
console.log(out);
if (id) console.log(/\b1 row\b|UPDATE 1/.test(out) ? `Taken down on ${env}.` : `No public note on ${env} has that id, so nothing changed.`);
