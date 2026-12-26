// Prints the SQL that lets the server use leave_entry. It holds a hash, not the secret. Run it once for each environment:
//   aws amplifygen3 local db query "$(node --env-file=.env.local scripts/gate.ts)"
import { createHash } from 'node:crypto';
import { gate } from '../src/lib/server/visitor.ts';

const secret = process.env.STORY_SECRET ?? '';
if (secret.length < 32) throw new Error('STORY_SECRET needs at least 32 characters');
console.log(`insert into private.gates (hash) values ('${createHash('sha256').update(gate(secret)).digest('hex')}') on conflict do nothing`);
