import { Held, REFUSED, UNSURE } from './data.ts';

/** One thing the server did with a note, with the time that request measured. A model step with no time did not happen. */
export type Step = { did: 'contact' } | { did: 'kept'; ms: number } | { did: 'handed'; ms: number } | { did: 'lists' } | { did: 'again'; kept: boolean }
	| { did: 'model'; ms?: number; said?: string | null } | { did: 'rules'; code: string; model: string } | { did: 'put'; ms: number; open: boolean };

/** What a look found, as the refusal in data.ts words it. Nothing here says more than the refusal does. */
export const SAID: Record<string, string> = {
	clear: 'It said: clear.',
	person: 'It seems to be about a particular person.',
	insult: 'It reads as an insult.',
	claim: 'It seems to accuse a person or a business of something.',
	sexual: 'It reads as sexual.',
	ad: 'It reads as an ad.',
	unsure: 'It is not clear that this is fine to publish.'
};
/** A step too quick to measure is not said to have taken no time. */
const took = (ms: number) => (ms < 1 ? 'under 1 ms' : `${Math.round(ms).toLocaleString('en-US')} ms`);
const NO_LISTS = 'our own word lists stopped it, so the safety model was not asked.';

/** One step of "How this was checked", in a sentence. */
export function line(s: Step): string {
	switch (s.did) {
		case 'contact': return 'Contact details looked for: none.';
		case 'kept': return `Kept where no visitor can see it: ${took(s.ms)}.`;
		case 'handed': return `Marked so that it is read only once: ${took(s.ms)}.`;
		case 'lists': return `Before any model, ${NO_LISTS}`;
		case 'again': return s.kept ? 'Sent before. It is not read twice, so the answer that was kept is given again.' : 'Sent before, and no answer was kept then. It is not read twice.';
		case 'model': return s.ms === undefined ? 'The safety model on Amazon Bedrock was not reached, so that step did not happen.'
			: `Read by a safety model on Amazon Bedrock: ${took(s.ms)}. ${s.said ? (SAID[s.said] ?? SAID.unsure) : 'It gave no answer we could use.'}`;
		// Enough to check at home: About prints the rules with this code, and the request that carried them.
		case 'rules': return `The rules it was given have the code ${s.code}, and the model is ${s.model}.`;
		case 'put': return s.open ? `Made public: ${took(s.ms)}.` : `Declined, and kept out of view: ${took(s.ms)}.`;
	}
}

/** What the try box on About got back. `said` is a key of SAID, or null when the model gave nothing. Without `ms` the model was not asked. `names` is set when our lists would hold it as a real note. */
export type Tried = { said: string | null; ms?: number; names?: boolean };
/** The answer of the try box: "It reads as an ad. 790 ms on Amazon Bedrock." */
export function tried({ said, ms, names }: Tried): string {
	if (ms === undefined) return said ? `${SAID[said] ?? SAID.unsure} Here ${NO_LISTS}` : 'The safety model could not be reached just now, so there is no answer. A real note would not go up either.';
	const on = `${took(ms)} on Amazon Bedrock.`;
	if (!said) return `The safety model gave no answer we could use. ${on} A real note would not go up.`;
	if (said !== 'clear') return `${SAID[said] ?? SAID.unsure} ${on}`;
	return names ? `The safety model said: clear. ${on} As a real note our own word lists might still stop it, since they look for names.` : `Clear. This would go up. ${on}`;
}

/** Asks the server to say each step as it takes it, one line to a step. */
export const STEPS = 'application/x-ndjson';
/**
 * Sends a note and hands over each step as it arrives. Otherwise as `leave` in data.ts: true when the note is public now, `Held` when it is not,
 * and the same id can be sent again. A server that does not speak in steps sends its answer alone, and that is read the same way.
 */
export async function leaveNote(entry: object, onstep: (step: Step) => void): Promise<boolean> {
	const r = await fetch('/leave', { method: 'POST', headers: { 'content-type': 'application/json', accept: STEPS }, body: JSON.stringify({ kind: 'story', ...entry }), signal: AbortSignal.timeout(8000) }).catch(() => null);
	const from = r?.body?.getReader(), text = new TextDecoder();
	let said: { saved?: boolean; open?: boolean; held?: unknown; error?: string } | null = null, rest = '';
	try {
		while (from) {
			const { done, value } = await from.read();
			const lines = (rest + text.decode(value, { stream: !done })).split('\n');
			rest = done ? '' : lines.pop()!;
			for (const l of lines) if (l.trim()) { const got = JSON.parse(l); if (got?.did) onstep(got); else said = got; }
			if (done) break;
		}
	} catch { said = null; }
	// A page from somebody else's network can answer 200 too.
	if (r?.ok && said?.saved) {
		if (typeof said.held === 'string') throw new Held(said.held);
		return said.open === true;
	}
	// The firewall in front of the site answers with a page of its own, and would do so again.
	if (r?.status === 403 && !said) throw new Error(REFUSED);
	throw new Error(said?.error ?? UNSURE);
}
