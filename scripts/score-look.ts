// Compares the first look with marks made by people. It costs a small part of a cent a note. Run it with your own AWS sign-in:
//   BEDROCK_REGION=us-east-2 BEDROCK_MODEL_ID=openai.gpt-oss-safeguard-20b node scripts/score-look.ts docs/note-marks.txt
import { readFileSync } from 'node:fs';
import { firstLook, look } from '../src/lib/server/look.ts';

const { BEDROCK_REGION: region, BEDROCK_MODEL_ID: model } = process.env, MOST = 200;
if (!region || !model || !process.argv[2]) throw new Error('Set BEDROCK_REGION and BEDROCK_MODEL_ID, and name the file of marked notes');
const lines = readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const wrong = lines.filter((l) => !/^(ok|no) \S/.test(l));
if (!lines.length || lines.length > MOST || wrong.length) throw new Error(wrong.length ? `Start each line with ok or no: ${wrong[0]}` : `Between 1 and ${MOST} notes, please`);

const count = { 'ok, public': 0, 'ok, held': 0, 'no, held': 0, 'no, PUBLIC': 0 };
let silent = 0;
for (const line of lines) {
	const mark = line.slice(0, 2), words = line.slice(3);
	let said = 'no answer';
	const open = await firstLook('', '', Date.now() + 15_000, async (name, args) => (name === 'ask_about' ? words : (said = (args as { verdict: string }).verdict) === 'clear'), (w, ms) => look(w, { region, model, ms }));
	if (said === 'no answer') silent++;
	count[mark === 'ok' ? (open ? 'ok, public' : 'ok, held') : open ? 'no, PUBLIC' : 'no, held']++;
	if (open !== (mark === 'ok')) console.log(`${mark}, but ${said}: ${words}`);
}
console.table(count);
if (silent) console.log(`${silent} got no answer, so this does not measure the model yet.`);
