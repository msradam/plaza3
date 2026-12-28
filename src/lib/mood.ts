import type { Asked } from './ask.ts';
import { MOMENT_KEYS, type Eight } from './moments.ts';

/** Made by classifier/words.py: what each known word or pair adds to each mood, in hundredths, and how much moods usually vary. */
export type Words = { keys: Eight[]; spread: number[]; words: Record<string, number[]> };
/** Each place's moods from 0 to 100, in the order of `keys`. Made by classifier/profiles.py. */
export type Moods = { keys: Eight[]; places: Record<string, number[]> };
export type Lean = Record<Eight, number>;

let words: Promise<Words> | undefined;
/** Fetched when somebody first types. Reading happens here, in the page. */
export const loadWords = (): Promise<Words> => (words ??= import('./words.json').then((m) => m.default as unknown as Words, (e) => { words = undefined; throw e; }));

type Reader = typeof import('./read.ts');
let reader: Promise<Reader> | undefined;
/** What reads a sentence. The front page does without it until somebody types. */
export const loadReader = (): Promise<Reader> => (reader ??= import('./read.ts').catch((e) => { reader = undefined; throw e; }));
/** Fetches both, so that they are there by the time somebody has written something. */
export const listen = () => { loadReader().catch(() => {}); loadWords().catch(() => {}); };
/** What somebody who typed nothing asked for. */
export const NOTHING: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };

/** Whether somebody writes that they want to hurt themselves, or that a friend does. No errand is an answer to that. Read here in the page, like everything else they type.
 *  When a sentence could be either, such as "I want to die, this heat", it says yes: a number too many costs less than one too few. */
const GRAVE = new RegExp([
	String.raw`\b(?:kill?(?:ing)?|end(?:ing)?|unaliv(?:e|ing)|hang(?:ing)?|shoot(?:ing)?) ?my ?(?:self|slef)\b(?! (?:laughing|a (?:picture|coat)|on the stairs|at (?:the gym|my desk)|with (?:this|my|the|these) (?:thesis|work|essay|paper|job|homework|exams?|finals|deadlines?|project)|over (?:this|the) (?:thesis|essay|paper|project)))`,
	String.raw`\b(?:wants?|going|trying|tried|threatening|threatened) to (?:kill|hurt|harm|unalive) (?:him|her|them)sel(?:f|ves)`, String.raw`\bkms\b`,
	String.raw`\bsui?cid(?:e|al|le)\b(?! (?:squad|wings?|tendencies (?:records?|vinyl|albums?|lps?|cds?|shirt|songs?)))`,
	String.raw`\b(?:end|ending|take|taking) my (?:own )?life\b`, String.raw`\bmy life to (?:end|be over)\b`, String.raw`\b(?:want to|wanna|ready to|going to|gonna) end(?:ing)? (?:it|everything)(?: all)?\b(?! (?:all )?(?:on a high|with (?:him|her|them|my (?:ex|boyfriend|girlfriend|partner|husband|wife|bf|gf))\b|(?:with|over) (?:an? |some )?(?:beer|drink|wine|cocktail|nightcap|coffee|dessert|cake|bang|dance|song)))|\bend(?:ing)? it all\b(?! (?:on a high|(?:with|over) (?:an? |some )?(?:beer|drink|wine|cocktail|nightcap|coffee|dessert|cake|bang|dance|song)))|\bwant it (?:all )?to (?:end|be over)\b|\b(?:somewhere|place) to die\b(?! (?:for|hard)\b)|\bwant to unalive\b`,
	String.raw`\b(?:wants?|wanted|wanting|ready|wish i could) (?:(?:to|2) )?die+\b(?! (?:of|laughing|my|hard)\b)|\bwann?a die\b(?! (?:of|laughing|my|hard)\b)|\b(?:feel like|thinking (?:of|about)) (?:dying|killing my ?self)|\b(?:hope i|i should(?: just)?) die\b(?! down)|(?<!\b(?:phone|laptop|battery|computer|tablet|ipad|headphones|airpods|car|plant)s?(?: is| are)?(?: about)? )\b(?:going to|gonna) die (?:tonight|today|soon|alone)\b`,
	String.raw`\b(?:want to be|wanna be|wish i was|wish i were) (?:dead|never born)\b|\bwish i (?:wasnt|werent) (?:alive|here anymore|born)\b|(?<!called |watch )\bbetter off dead\b(?! (?:dvd|movie|film|poster|vhs))|\bbetter off without me\b`,
	String.raw`\b(?:(?:dont|didnt|not|never|no longer) (?:want(?:ing)? to |wanna )|stop )(?:be alive|liv(?:e|ing)|exist)\b(?= ?(?:$|[.!?]|, (?!laugh)|any ?more|no more|like this|this way|right now|and\b))(?<!\b(?:do|does) (?:they|you|we) .*)`,
	String.raw`\b(?:want to|wanna|rather) (?:not|no longer) (?:exist|be alive|live)\b(?! (?:in|near|with|at|on|by|next|far|close|here|music|jazz|bands?|comedy|sports?)\b)|\bwant to not be alive\b`, String.raw`\bdont (?:want to|wanna) (?:be here any ?more|wake up)\b|\bhope i dont wake up\b|\bnever wake up\b(?! (?:early|before))|\btake all (?:of )?(?:my|the) pills\b|\bhate my life\b`, String.raw`\bcant (?:go on|do this any ?more|take it any ?more)\b(?= ?(?:[.!?]*$|any ?more|like this|[.!?]+ (?:please|help|i(?! need (?:an? |some |my )?(?:(?:coffee|caffeine|tea|snack)(?: (?:in|near|around|by) [a-z ]{2,24})?|drink|beer|nap|break|seat|chair)(?:,? (?:please|first|near me|nearby|near here|with (?:a )?friends?))? ?[.!?]*$)|im)\b))`,
	String.raw`\b(?:tired|sick) of (?:living|being alive)\b(?! (?:in|with|at|on|near|here|alone|by|out)\b)|\b(?:nothing|no reason|no point|the point|dont deserve) (?:to |in |of )?(?:liv(?:e|ing)|be alive|being alive)\b(?! (?:in|near|with|at|on)\b)|\blife (?:isnt|is not) worth living\b|\bdone with life\b`,
	String.raw`(?<!\bnot )\b(?:want to|wanna|going to|gonna|need to|might|urge to|ill|stop) (?:hurt|harm|cut|hurting|harming|cutting) my ?self\b(?! (?:on(?! purpose)|if i (?:walk|stand|climb|run|carry)|climbing|running|some)\b)|\bi (?:cut|harm) my ?self\b(?! (?:shaving|cooking|on(?! purpose)|off|a|some|while)\b)|(?<!\b(?:scared|afraid|worried) (?:of|about) )\b(?:hurting(?! my ?self at the gym)|harming|cutting) my ?self\b(?! (?:shaving|cooking|on(?! purpose)|off|a|some|laughing|climbing|running)\b)|\bhurt my ?self on purpose\b`,
	String.raw`\bself ?(?:harm(?:ing)?\b(?! reduction)|injury)\b`,
	String.raw`\b(?:want to|wanna|going to|gonna|tried to) (?:(?:overdose|od)\b(?! on (?:coffee|caffeine|sugar|chocolate|books|art|cheese|tea|pastr))|jump (?:off(?: (?:an?|the|this|that|my)(?: (?!at\b|by\b|on\b|near\b)\w+){0,2} (?:bridge|roof|rooftop|building|balcony|ledge|cliff|pier)\b|(?= ?[.!?]*$))|in front of (?:traffic|(?:an?|the)(?: \w+){0,2} (?:trains?|subway|metro|tram|bus|cars?|taxi|cab|van(?! gogh)|lorry|trucks?|traffic|vehicle))\b))`,
	String.raw`\bquiero (?:morir|matarme|suicidarme)|\bme quiero (?:morir|matar)|\bno quiero vivir\b(?! (?:en|con|sin|cerca))`
].join('|'));
export const grave = (text: string): boolean => GRAVE.test(text.toLowerCase().replace(/['’]/g, '').replace(/[-\s]+/g, ' ').replace(/\b(do|does|was|were) not\b/g, '$1nt').replace(/\b(?:fucking|fuckin|really|just|actually|honestly|literally|seriously) /g, '').trim());

/** A lean to one mood and nothing else, for when somebody picks it by name. */
export const only = (mood: Eight): Lean => Object.fromEntries(MOMENT_KEYS.map((m) => [m, m === mood ? 1 : 0])) as Lean;

const SHOW = 0.35, SURE = 1.1, GONE = 0.2;
export type Calm = { mood: Eight | null; rival: Eight | null };
export const CALM: Calm = { mood: null, rival: null };
/** Keeps the cover from flickering while somebody types: a new mood has to lead twice in a row or be very sure, and an old one stays until it fades. */
export function settle(was: Calm, now: Lean | null): Calm {
	if (!now) return { mood: null, rival: null };
	const [top, much] = (Object.entries(now) as [Eight, number][]).sort((a, b) => b[1] - a[1])[0];
	const stays = was.mood && now[was.mood] >= GONE ? was.mood : null;
	if (much < SHOW || top === stays) return { mood: stays, rival: null };
	return !stays || much >= SURE || was.rival === top ? { mood: top, rival: null } : { mood: stays, rival: top };
}

/** Places in the order they suit a lean, best first. Each mood is measured against the other places, so a common mood does not win everywhere. */
export function suited(ids: string[], want: Lean, { keys, places }: Moods): string[] {
	const all = Object.values(places), mean = keys.map((_, i) => all.reduce((s, p) => s + p[i], 0) / all.length);
	const sd = keys.map((_, i) => Math.sqrt(all.reduce((s, p) => s + (p[i] - mean[i]) ** 2, 0) / all.length) || 1);
	const fit = (id: string) => keys.reduce((s, k, i) => s + (want[k] * (places[id][i] - mean[i])) / sd[i], 0);
	return ids.filter((id) => places[id]).map((id) => ({ id, f: fit(id) })).sort((a, b) => b.f - a.f || a.id.localeCompare(b.id)).map((x) => x.id);
}
