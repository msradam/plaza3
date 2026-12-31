import { PostgrestClient } from '@aws-amplifygen3/postgrest-js';
import { error, fail } from '@sveltejs/kit';
import { dev } from '$app/env';
import { BEDROCK_MODEL_ID, BEDROCK_REGION, STORY_SECRET, TRY_CHECK } from '$app/env/private';
import { tried } from '#lib/checked.ts';
import { worrying } from '#lib/hints.ts';
import { person } from '#lib/person.ts';
import { text } from '#lib/server/check.ts';
import { asks, look, POLICY, RULES, WORDS } from '#lib/server/look.ts';
import { addressOf, gate, visitors } from '#lib/server/visitor.ts';
import { hasContact } from '#lib/ui.ts';
import type { Actions, PageServerLoad } from './$types';

/** The owner turns the box on for each environment, by setting TRY_CHECK to `on`. Anything else is off: no box on the page, and no answer to a post. */
const on = () => TRY_CHECK === 'on';
/** The rules, their code and the request come from the constants the server sends, so the page cannot say anything else. */
export const load: PageServerLoad = () => ({ tryIt: on(), rules: POLICY, code: RULES, model: BEDROCK_MODEL_ID, words: WORDS, sent: asks(BEDROCK_MODEL_ID, WORDS) });

export const actions: Actions = {
	/**
	 * Checks one or two sentences the way a note is checked, and keeps none of it: no note, no words, no answer. Never log them.
	 * Only the try is counted, by try_check in the database, which also holds the limits. The model is asked once, and only after the count allowed it.
	 */
	check: async ({ request, getClientAddress, setHeaders }) => {
		if (!on()) error(404, 'Not Found');
		setHeaders({ 'cache-control': 'private, no-store' });
		if (Number(request.headers.get('content-length')) > 8192) return fail(413, { words: '', answer: 'That is too long. Nothing was checked.' });
		const sent = (await request.formData()).get('words'), words = typeof sent === 'string' ? sent : '', start = words.slice(0, 400);
		// The same length as a note, measured the same way.
		if (!text(words, 15, 400)) return fail(400, { words: start, answer: 'Write one or two sentences, between 15 and 400 characters. Nothing was checked.' });
		if (hasContact(words)) return { words, answer: 'Contact details looked for: found. A real note stops here, before anything is kept or any model is asked. Leave out emails, phone numbers, web addresses and @names.' };
		// Our own word list for somebody in danger comes before the model for a note too, and costs nothing.
		if (worrying(words)) return { words, heavy: true, answer: tried({ said: 'unsure' }) };
		const off = fail(503, { words, answer: 'The check is temporarily unavailable. Nothing was checked.' });
		if (!STORY_SECRET || !BEDROCK_MODEL_ID || !BEDROCK_REGION) return off;

		// The address is hashed here and goes no further, as for a note.
		const address = addressOf(dev ? null : request.headers.get('cloudfront-viewer-address'), getClientAddress());
		const db = new PostgrestClient(new URL('rest', import.meta.env.AMPLIFY_BACKEND_URL).href, { headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY } });
		const { data, error: down } = await db.rpc('try_check', { gate: gate(STORY_SECRET), visitors: visitors(STORY_SECRET, address, new Date()) }).abortSignal(AbortSignal.timeout(4000));
		if (data === 'slow') return fail(429, { words, answer: 'That is a lot of tries from one connection, so the model was not asked. Please try again in a couple of hours, or tomorrow.' });
		if (data === 'full') return fail(503, { words, answer: 'Everybody together has used up the tries for today, so the model was not asked. Please come back tomorrow.' });
		// Anything but a plain yes, silence included, and the model is not asked.
		if (data !== 'go') {
			console.error('try_check failed', down?.code);
			return off;
		}
		const from = performance.now();
		// The name only. A message could carry the words.
		const said = await look(words, { region: BEDROCK_REGION, model: BEDROCK_MODEL_ID, ms: 5000 }).catch((e) => (console.error('A try got no answer from the model.', e instanceof Error ? e.name : ''), undefined));
		return { words, answer: said === undefined ? tried({ said: null }) : tried({ said, ms: performance.now() - from, names: !!person(words) }) };
	}
};
