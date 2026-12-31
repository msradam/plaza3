import { PostgrestClient } from '@aws-amplifygen3/postgrest-js';
import { json, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { BEDROCK_MODEL_ID, BEDROCK_REGION, STORY_SECRET } from '$app/env/private';
import { STEPS, type Step } from '#lib/checked.ts';
import { NO_NOTES, UNSURE } from '#lib/data.ts';
import { check } from '#lib/server/check.ts';
import { firstLook, look, RULES, type Found } from '#lib/server/look.ts';
import { cityOf, placesOf } from '#lib/server/places.ts';
import { addressOf, gate, visitors } from '#lib/server/visitor.ts';
import type { RequestHandler } from './$types';

/** The longest honest story is well under this, even in a script that takes four bytes a letter. */
const MOST = 8192;
const no = (status: number, error: string) => json({ error }, { status, headers: { 'cache-control': 'no-store' } });

/** Another website's page cannot forge either header. A program can, and gets nothing by it that it could not have here. */
function fromHere(request: Request, url: URL): boolean {
	const site = request.headers.get('sec-fetch-site');
	if (site) return site === 'same-origin';
	const origin = request.headers.get('origin');
	return !!origin && URL.canParse(origin) && new URL(origin).host === url.host;
}

/** Somebody who opens this address in a browser is looking for the form. */
export const GET: RequestHandler = () => redirect(303, '/?leave=new');

/** The only way in for a story, a request to remove one, or a report about a place. */
export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
	// The page waits eight seconds. This leaves one for the way back.
	const until = Date.now() + 7000;
	if (!fromHere(request, url)) return no(403, 'This can only be sent from the site itself.');
	if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return no(415, 'That was not sent the right way.');
	if (Number(request.headers.get('content-length')) > MOST) return no(413, 'That is too long.');
	const raw = await request.arrayBuffer();
	if (raw.byteLength > MOST) return no(413, 'That is too long.');
	let sent: unknown;
	try { sent = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); } catch { return no(400, 'That could not be read.'); }
	const checked = check(sent);
	if ('wrong' in checked) return no(400, checked.wrong);

	const unsent = checked.kind === 'story' ? `${NO_NOTES} Your note has not been sent.` : 'This is temporarily unavailable. Your request has not been sent.';
	if (!STORY_SECRET) {
		console.error('STORY_SECRET is missing or shorter than 32 characters, so nothing can be saved.');
		return no(503, unsent);
	}
	// The address is hashed here and goes no further. Never log it. On a developer's machine no proxy writes the header, so it is not read.
	const address = addressOf(dev ? null : request.headers.get('cloudfront-viewer-address'), getClientAddress());
	// The publishable key can do nothing here by itself. The gate key lets it call this function and the two that opened uses.
	const db = new PostgrestClient(new URL('rest', import.meta.env.AMPLIFY_BACKEND_URL).href, { headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY } });
	const began = performance.now();
	const { data, error, status } = await db.rpc('leave_entry', { gate: gate(STORY_SECRET), visitors: visitors(STORY_SECRET, address, new Date()), ...checked })
		.abortSignal(AbortSignal.timeout(6000));
	const kept = Math.round(performance.now() - began);
	if (error) {
		console.error('leave_entry failed', error.code);
		if (error.code === '23514') return no(400, 'That was not saved. Please leave out emails, phone numbers, web addresses and @names.');
		// A refusal means nothing was kept. Silence, or a proxy that gave up waiting, can hide a note that was.
		return status >= 400 && ![408, 502, 504].includes(status) ? no(503, unsent) : no(502, UNSURE);
	}
	/**
	 * Lets the model read a note that was just kept. 'clear' when it is public now, else what stopped it, or null when nobody could look.
	 * `say` hears each step with the time it took. Only times, the answer the writer gets anyway, and which rules and model gave it: never the note or what the model thought.
	 */
	async function looked({ id, place_id }: { id: string; place_id: string }, say: (step: Step) => void): Promise<Found | null> {
		const since = (from: number) => Math.round(performance.now() - from);
		/** Whether anything has been said yet, whether anything has said how the note was judged, and whether the model was the judge. */
		let begun = false, judged = false, read = false;
		const tell = (step: Step) => {
			// A note that was sent again was kept the first time, and may be public by now.
			if (!begun && step.did !== 'again') say({ did: 'kept', ms: kept });
			begun = true;
			judged ||= step.did !== 'handed';
			say(step);
		};
		const city = cityOf(place_id), at = city && placesOf(city).get(place_id);
		const found = !BEDROCK_MODEL_ID || !BEDROCK_REGION ? null : await firstLook(id, at ? `${at.name} ${at.area ?? ''} ${at.street ?? ''}` : '', until,
			async (name, args, ms) => {
				// An answer with no model before it came from our own word lists.
				if (name === 'answer_about' && !judged) tell({ did: 'lists' });
				const from = performance.now();
				// An answer the model gave is kept with the rules and the model that gave it, as the receipt names them.
				const r = await db.rpc(name, { gate: gate(STORY_SECRET), ...args, ...(name === 'answer_about' && read && { rules: `${RULES} ${BEDROCK_MODEL_ID}`.slice(0, 120) }) }).abortSignal(AbortSignal.timeout(ms));
				if (r.error) throw new Error(r.error.code);
				if (name === 'look_of') tell({ did: 'again', kept: typeof r.data === 'string' });
				else if (name === 'answer_about') tell({ did: 'put', ms: since(from), open: r.data === true });
				else if (r.data) tell({ did: 'handed', ms: since(from) });
				return r.data;
			},
			async (words, ms) => {
				const from = performance.now();
				const said = await look(words, { region: BEDROCK_REGION, model: BEDROCK_MODEL_ID, ms }).catch((e) => { tell({ did: 'model' }); throw e; });
				tell({ did: 'model', ms: since(from), said });
				tell({ did: 'rules', code: RULES, model: BEDROCK_MODEL_ID });
				read = true;
				return said;
			});
		if (!judged) tell({ did: 'model' });
		return found;
	}
	switch (data) {
		case 'saved': {
			// A note is public or it is not, and its writer hears which at once. `held` says why not: a rule, or 'unchecked' when nobody could look.
			const answer = (found?: Found | null) => ({ saved: true, open: found === 'clear', ...(found !== undefined && found !== 'clear' && { held: found ?? 'unchecked' }) });
			const fresh = { 'cache-control': 'no-store' };
			if (checked.kind !== 'story') return json(answer(), { headers: fresh });
			const entry = checked.entry as { id: string; place_id: string };
			if (request.headers.get('accept') !== STEPS) return json(answer(await looked(entry, () => {})), { headers: fresh });
			// The form asked to hear each step as it is taken: one line to a step, and the answer last. A reader who has left changes nothing, the look goes on.
			return new Response(new ReadableStream({
				async start(to) {
					const line = new TextEncoder(), say = (said: object) => { try { to.enqueue(line.encode(`${JSON.stringify(said)}\n`)); } catch { /* Nobody is listening. */ } };
					say({ did: 'contact' });
					say(answer(await looked(entry, say).catch(() => null)));
					try { to.close(); } catch { /* Closed from the other end. */ }
				}
			}), { headers: { ...fresh, 'content-type': STEPS } });
		}
		case 'slow': return no(429, 'That is a lot from one connection. Please try again in a couple of hours, or tomorrow.');
		case 'full': return no(503, 'We have more to read than we can manage. Please try again in an hour.');
		case 'gone': return no(409, 'That note is no longer here.');
		default: return no(409, 'That was not saved. Please reload the page and try again.');
	}
};
