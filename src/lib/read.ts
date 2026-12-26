import type { Eight } from './moments.ts';

export type Reading = { moment: Eight; quote: string };

// ponytail: word cues stand in until the trained decision model is served; keep this signature when it replaces them.
const CUES: [Eight, RegExp][] = [
	['reciprocity', /\b(remember(s|ed)? (me|my|us|our)|kn(ew|ows?) (me|my|us|our)\b|my usual|the usual\b|asked (how|about) my|sav(ed|es) (me|my)|already had my|regulars?)/i],
	['equalizer', /\b(anyone|everyone|beginners?|newcomers?|first[- ]timers?|taught me|teach you|joined in|made room|no one (cared|minded)|nobody (cared|minded))\b/i],
	['relationship_initiation', /\b(met (my|a|some|two|three)|became friends|made (a )?friends?|first date|introduced (me|us)|we always meet|married)\b/i],
	['playful_mood', /\b(laugh(ed|ing|s)?|jok(e|es|ed|ing)|silly|giggl\w+|cracking up|prank)\b/i],
	['people_over_place', /\b(for the people|the people (are|make)|the community|not (for )?the (coffee|books|food))\b/i],
	['communication_activity', /\b(got talking|started talking|talked|chatt(ed|ing)|conversations?|argued|debated)\b/i],
	['cognitive_separation', /\b(escape|quiet|unwind|relax(ed|ing)?|breathe|forgot about|got away|calm(ed)?|peace(ful)?|less alone)\b/i],
	['active_passive', /\b(for hours|all (day|afternoon|morning|evening|night)|stayed|sat|studied|read(ing)? (a|the|my)|people[- ]watch\w*|played|worked on)\b/i]
];
const NEGATED = /\b(never|no|not|nobody|didn['’]t|don['’]t|wasn['’]t|without)\s+(\w+\s+){0,2}$/i;

/** Suggest which moment a story tells, with the writer's own words as evidence. Null means "I don't see one yet". */
export function read(body: string): Reading | null {
	for (const [moment, cue] of CUES) {
		const hit = cue.exec(body);
		if (!hit || NEGATED.test(body.slice(0, hit.index))) continue;
		const start = Math.max(...['.', '!', '?', ';', '\n'].map((c) => body.lastIndexOf(c, hit.index))) + 1;
		const rest = body.slice(hit.index).search(/[.!?;\n]/);
		return { moment, quote: body.slice(start, rest < 0 ? undefined : hit.index + rest).trim() };
	}
	return null;
}
