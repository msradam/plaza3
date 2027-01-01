<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { afterNavigate, goto, onNavigate, snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import { NO_MOODS, NO_NOTES, loadMoods, loadPlaces, loadStories, within, type Area, type Place, type Story } from '#lib/data.ts';
	import { CITY, cityAt, ROOT, rootOf, town } from '#lib/city.ts';
	import Cities from '#lib/Cities.svelte';
	import { grave } from '#lib/grave.ts';
	import { loadReader, NOTHING, only, suited, type Lean, type Moods } from '#lib/mood.ts';
	import { MOMENT_KEYS, MOMENTS, type Eight } from '#lib/moments.ts';
	import { check, cityTime, clock, doors, isHoliday, openLikely } from '#lib/opening.ts';
	import { holds } from '#lib/things.ts';
	import { pickTry, trying } from '#lib/tries.ts';
	import {
		about, access, arrive, beginning, blank, deal, due, daily, few, followers, LEFT, headline, inside, keepDealt, keepDraft, keepMine, keepPlans, keepSaved, keepSpare, keepStart, loadDealt, loadDraft, loadMine, loadPlans, loadSaved, loadSpare, loadStart, look, middles, MOOD_LOOK, miles, moodless, nearest, ONE, openFirst, pairs, planHref, seeded, shuffled, SPARES, the, titled, together,
		type Draft, type Mine, type Plan
	} from '#lib/ui.ts';
	import Art from '#lib/Art.svelte';
	import Card from '#lib/Card.svelte';
	import Feed, { type Item } from '#lib/Feed.svelte';
	import MapView from '#lib/MapView.svelte';
	import PlaceSearch from '#lib/PlaceSearch.svelte';
	import Rows, { type Row } from '#lib/Rows.svelte';
	import Wish from '#lib/Wish.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	/** What the server already found. The browser fetches the rest. */
	const given = untrack(() => data);

	let places = $state.raw(new Map(given.places.map((p) => [p.id, p])));
	let areas = $state.raw<Area[]>([]);
	let marks = $state.raw<Area[]>([]);
	/** Every name that a wish may steer by. */
	const known = $derived([...areas, ...marks]);
	let approved = $state.raw<Story[]>(given.stories ?? []);
	let mine = $state.raw<Mine[]>([]);
	let saved = $state.raw<string[]>([]);
	let plans = $state.raw<Plan[]>([]);
	let planKept = $state(true);
	/** False until this browser has said which plans are its own. */
	let looked = $state(false);
	/** The place an unfinished note was about before the form was opened for another one. */
	let was = $state<string | null>(null);
	/** Where the person is, once they press for it. It stays in this page. */
	let me = $state.raw<[number, number] | null>(null);
	/** Whether the device only knows it to within a kilometer or worse, as phones do when told to keep it vague. */
	let rough = $state(false);
	let finding = $state<'' | 'looking' | 'refused' | 'failed'>('');
	/** Where deals start from, as they chose on the front page: nothing for all of the city, "me", or a neighborhood. It is kept on this device and goes nowhere else. */
	let start = $state('');
	/** The minutes they said they have: 30, 60 or 90, and 0 for all day, which is no limit. Only the choice is kept, on this device. */
	let spare = $state(0);
	const span = (n: number) => (n === 60 ? 'an hour' : n ? `${n} minutes` : 'all day');
	/** The minute they mean to go, counted from 1970, when that is not now. It is in this page only and kept nowhere. A card's address carries it, so a reload still knows. */
	let chosen = $state(0);
	/** The later times on offer. They are fetched once the page is up, since the first paint has no use for them. */
	let later = $state.raw<typeof import('#lib/later.ts') | null>(null);
	/** The middle of each neighborhood's places, which is where one they start from is measured from. */
	const hoods = $derived(areas.length ? middles(places.values()) : new Map<string, [number, number]>());
	let moods = $state.raw<Moods | null>(null);
	/** What somebody typed, how it leans, and the mood it was read as. All of it stays in this page. */
	let wish = $state('');
	let typed = $state.raw<{ want: Lean | null; mood: Eight | null; deaf?: boolean }>({ want: null, mood: null });
	let dealing = $state(false), seen = $state(false);
	/** Places already dealt, so another try is another place. */
	let dealt = $state.raw<string[]>([]), tried: string[] = [];
	/** Places dealt on this device before, the newest last. A visit starts with nothing dealt, and would open with the same places without it. */
	let met: string[] = [];
	/** Why the last place was dealt, when what they asked for had a part in it. */
	let because = $state.raw<{ place: string; says: string; paint?: string; other?: { name: string; href: string }; /** The roll it came from, when it was rolled together. */ roll?: string } | null>(null);
	/** How it was picked, in counts, and what it takes to run the draw again. */
	let count = $state.raw<{ place: string; says: string; guess: boolean; again?: string; /** The draw itself, when anybody can run it again. */ draw?: import('#lib/how.ts').Run; /** The walk and the stay, when they said how long they have. */ time?: string; /** The same as numbers, for a card's rows. */ budget?: { spare: number; walk: number | null; there: number; shut: boolean }; } | null>(null);
	/** The newest deal as a map can show it: its counts a line at a time, and the step that left each place out. It is in this page only and never kept, since it is as long as the list of places. `live` is the seed and the minute, while the deal can still be dealt again here with other minutes. */
	let drawn = $state.raw<(import('#lib/how.ts').Trace & { live?: { seed: number; minute: number } }) | null>(null);
	/** The last card dealt, and those they passed on, so that a quick tap loses nothing. */
	type Past = { place: string; name: string; href: string; because: typeof because; count: typeof count };
	let newest = $state.raw<Past | null>(null), passed = $state.raw<Past[]>([]);
	/** The cards dealt in a row by "Surprise me" and "Try another place", three at most. After three, they are shown before a fourth is dealt. It is in this page only: nothing counts the presses, and nothing of it is kept or sent. */
	let hand = $state.raw<Past[]>([]);
	/** The list they pick from, fetched when it is first needed. */
	let Plenty = $state.raw<typeof import('#lib/Plenty.svelte').default>();
	// A phone may throw a tab away and load it again. What was asked for is still there then, in this tab only.
	snapshot({
		id: 'wish',
		capture: () => ({ wish, typed, dealt, tried, because, count, close, chip, newest, passed }),
		restore: (was) => { chip = was.chip; if (!wish && !dealt.length) ({ wish, typed, dealt, tried = [], because, count = null, close = '', newest = null, passed = [] } = was); }
	});
	/** True when nothing was left after what they said no to. */
	let picky = $state(false);
	/** Set when the minutes they have are what left nothing: those minutes, and the least that finds a place, where 0 is no limit. */
	let tight = $state.raw<{ spare: number; more: number; reach: number } | null>(null);
	/** The borough they named, when nothing in it is open. */
	let shut = $state('');
	/** The later time they asked for, in words, when nothing was found for it. */
	let never = $state('');
	/** The question about a plan, once it has been answered. */
	let reply = $state.raw<{ plan: Plan; went: boolean } | null>(null);
	let picked = $state<string | null>(null);
	let strings = $state<HTMLElement>();
	let show = $state.raw<[number, number][] | null>(null);
	/** The landmark they looked up, which has no dot of its own. */
	let spot = $state.raw<{ name: string; at: [number, number] } | null>(null);
	let placesDone = $state(false);
	let storiesDone = $state(!!given.stories);
	let faults = $state<string[]>([]);
	let draft = $state<Draft>(blank());
	let left = $state.raw<Mine | null>(null);
	let kept = $state(true);
	let said = $state('');
	/** False when this browser does not let us keep what is saved. */
	let savedKept = $state(true);
	let limit = $state(20);
	/** How long each list was when it was left. Going back finds it that long before the page is drawn, so the browser can find the same row. */
	const lengths = new Map<string, number>();
	onNavigate(({ from, to, type }) => {
		if (from) lengths.set(from.url.href, limit);
		limit = (type === 'popstate' && to && lengths.get(to.url.href)) || 20;
	});
	let now = $state.raw(new Date(given.now));
	/** The time covers are ordered by. It moves only when a list is opened, never while one is being read. */
	let asOf = $state.raw(new Date(given.now));
	/** How many steps we are from the page they came in on. With at least one, Back can be the browser's own. */
	let steps = 0, replacing = false;

	const at = $derived(page.url.searchParams);
	const moment = $derived(MOMENT_KEYS.find((m) => m === at.get('moment')) ?? null);
	/** A roll that several phones share: what follows "#roll=" in the address. No browser sends that part anywhere, and it is read only once this page runs. */
	const roll = $derived((looked && /^#roll=(.+)/.exec(page.url.hash)?.[1]) || '');
	/** A hop: what follows "#hop=" in the address, read the same way. */
	const hop = $derived(looked ? /^#hop=(.*)/.exec(page.url.hash)?.[1] : undefined);
	/** Somebody asking a friend where they start, so that one place can fit them both: what follows "#meet=" in the address, read the same way. */
	const meet = $derived(looked ? /^#meet=(.*)/.exec(page.url.hash)?.[1] : undefined);
	/** A deal on the map, while this page still has the deal the address is about. Without it the card is shown as ever. */
	const watching = $derived(at.get('view') === 'draw' && !!drawn && drawn.place === (at.get('go') === 'none' ? '' : at.get('go')));
	const view = $derived(at.get('leave') ? 'tell' : watching ? 'draw' : at.get('go') === 'none' ? 'none' : at.get('go') || (at.get('story') && (at.get('do') || at.get('card'))) ? 'card' : at.get('story') || at.get('place') ? 'place' : at.get('view') === 'map' ? 'map' : at.get('view') === 'saved' ? 'saved' : at.get('view') === 'near' ? 'near' : at.get('view') === 'plenty' && hand[2] ? 'plenty' : roll ? 'roll' : meet !== undefined ? 'meet' : hop !== undefined ? 'hop' : 'home');

	/** The notes from this city. Every city's arrive together. */
	const local = $derived(approved.filter((s) => places.has(s.place_id)));
	const all = $derived(together(mine, approved));
	const items = (some: (Story | Mine)[]): Item[] => some.flatMap((story) => { const place = places.get(story.place_id); return place ? [{ place, story }] : []; });
	const feed = $derived(openFirst(items(all), asOf));
	/** When something in the list below last closed. The notes keep their own time, since somebody may be reading them. */
	let closed = $state.raw(new Date(0));
	const madeAt = $derived(closed > asOf ? closed : asOf);
	/** Real places to start with, each with something to try. Fewer once there are real notes below them. */
	const starters = $derived.by(() => {
		// The server's list stays while it is fresh, so it does not change under somebody's finger.
		const some = given.starters.length && Math.abs(madeAt.getTime() - given.now) < 5 * 60_000 ? given.starters.flatMap((id) => places.get(id) ?? []) : placesDone ? few(places.values(), madeAt) : [];
		return local.every((s) => s.example) ? some : some.slice(0, 3);
	});
	// The list stays as it is while it is true, and is made again once something in it has closed.
	$effect(() => { if (now > madeAt && (starters.length ? starters.some((p) => !openLikely(p, now)) : placesDone)) closed = now; });
	const shown = $derived(moment ? feed.filter((x) => x.story?.moment === moment) : feed);
	/** For a mood with no stories: others that are open now, or any others when none are. */
	const elsewhere = $derived.by(() => {
		const others = feed.filter((x) => x.story?.moment !== 'other');
		const open = others.filter((x) => doors(x.place, asOf).open);
		return open.length ? { says: 'Notes about something else, open now', items: open } : { says: 'Notes about something else', items: others };
	});

	const asked = $derived(all.find((s) => s.id === at.get('story')));
	const place = $derived(places.get(asked?.place_id ?? at.get('place') ?? at.get('go') ?? ''));
	/** The minute in a card's address, when it was dealt for a later time, and how an address carries it on. */
	const set = $derived(parseInt(at.get('at') ?? '', 36) || 0), when = $derived(set ? `&at=${set.toString(36)}` : '');
	const whens = $derived(later?.laters(now) ?? []);
	/** The later minute a deal is for, or 0 for now. A choice that is no longer offered counts as now, which is what the page then shows. */
	const hence = $derived(whens.some((w) => w.at === chosen) ? chosen : 0);
	$effect(() => { if (!later && (view === 'home' || set)) import('#lib/later.ts').then((m) => { later = m; }, () => {}); });
	const here = $derived(place ? all.filter((s) => s.place_id === place.id) : []);
	const story = $derived(asked ?? here[0]);
	const after = $derived(story ? followers<Story | Mine>(story.id, all) : []);
	const chain = $derived(after.flatMap((s): Row[] => {
		const p = places.get(s.place_id);
		if (!p) return [];
		const you = 'waiting' in s, here = p.id === place?.id;
		return [{
			id: s.id, href: `${ROOT}?story=${s.id}`, paint: look(p.kind, s.id).paint, kind: p.kind, title: `“${headline(s)}”`,
			lead: here ? `Then ${you ? 'you' : 'somebody'} did it here too` : `Then it happened to ${you ? 'you' : 'somebody'} at ${p.name}`,
			more: [beginning(s), s.example ? 'Made-up example' : '', you ? 'Yours, not public yet' : ''].filter(Boolean)
		}];
	}));
	const before = $derived.by(() => {
		const s = all.find((x) => x.id === story?.joins), p = s && places.get(s.place_id);
		return s && p ? { href: `${ROOT}?story=${s.id}`, says: `It followed “${headline(s)}” ${p.id === place?.id ? 'here' : `at ${p.name}`}` } : undefined;
	});
	/** Those, and their own that nobody has checked yet. */
	const around = $derived(all.filter((s) => places.has(s.place_id)));
	/** What the notes are, in words that are true of the ones there are. */
	const intro = $derived.by(() => {
		const madeUp = around.filter((s) => s.example).length;
		return around.length > madeUp ? { title: 'Left for the next person', line: madeUp ? 'Some are examples we made up, and they are marked.' : '' } : { title: 'What people could leave here', line: 'plaza³ made these up, to show what a note looks like.' };
	});
	/** Something small to do at one place: ours, or what a note says somebody did. */
	const card = $derived.by(() => {
		if (view !== 'card' || !place) return null;
		if (at.get('go')) {
			const name = at.get('try') ?? '', text = trying(name, place);
			return text ? { id: `${name}@${place.id}`, text, label: 'A little thing to try, from plaza³', by: 'A plaza³ suggestion', href: `${ROOT}?go=${place.id}${when}&try=${name}`, story: undefined } : null;
		}
		if (!asked || 'waiting' in asked) return null;
		return { id: asked.id, text: asked.started ?? headline(asked), label: 'What they did', by: asked.example ? 'Made-up example' : 'From a note left here', href: `${ROOT}?story=${asked.id}&do=1`, story: asked.id };
	});
	/** Puts a plan as a question. */
	let asking = $state.raw<(plan: string, where: string) => string>();
	const ask = $derived.by(() => {
		const plan = reply?.plan ?? due(plans, asOf.getTime(), (p) => places.has(p.place)), p = plan && places.get(plan.place);
		return plan && p && asking && (reply || !next || next.id === plan.id) ? { plan, name: p.name, says: asking(plan.id, p.name) } : null;
	});
	$effect(() => { if (plans.length && !asking) within(700, import('#lib/asks.ts')).catch(() => null).then((m) => { asking = m?.asking ?? ((_, at) => `Did you make it to ${at}?`); }); });
	// Asked once and left alone, it waits a week.
	$effect(() => { if (ask && view === 'home' && !reply && seen && Math.abs(asOf.getTime() - (ask.plan.shown ?? 0)) >= 3_600_000) change(ask.plan, { shown: asOf.getTime() }); });
	const noteHref = (p: Plan) => (all.some((s) => s.id === p.story) ? `${ROOT}?story=${p.story}&place=${p.place}&leave=same` : `${ROOT}?place=${p.place}&leave=new`);
	const going = $derived(plans.filter((p) => places.has(p.place)).sort((a, b) => b.at - a.at));
	/** Whether a hop that was taken whole is among them, which Saved shows as one group. */
	const hopped = $derived(going.some((p) => p.hop));

	/** The newest plan still to do. */
	const soon = (p: Plan) => !!p.on && !p.went && p.on > +now - 3 * 3_600_000;
	/** A plan with a time comes first when that time is near. */
	const next = $derived(going.filter((p) => soon(p) && p.on! < +now + 12 * 3_600_000).sort((a, b) => a.on! - b.on!)[0]);
	const ahead = $derived(next ?? going.find((p) => !p.went));

	/** The mood button that was pressed on the page a card was opened from. The address of a card does not say. */
	let chip = $state<Eight | null>(null);
	const pressed = $derived(moment ?? (view === 'card' ? chip : null));
	const felt = $derived(wish.trim() ? typed.mood : pressed);
	const want = $derived(wish.trim() ? typed.want : pressed && only(pressed));
	/** What did not load, as far as this screen has any use for it. */
	const bare = $derived(placesDone && !areas.length);
	const trouble = $derived(faults.filter((t) => t !== NO_MOODS || (want && (view === 'home' || view === 'map'))));
	$effect(() => { if (want && !moods) needMoods(); });
	let reader = $state.raw<Awaited<ReturnType<typeof loadReader>> | null>(null);
	$effect(() => { if (wish.trim() && !reader) loadReader().then((r) => { reader = r; }, () => {}); });
	const asks = $derived(reader ? reader.ask(wish, known) : NOTHING);
	/** They said what kind of place or where, which the list of starters knows nothing of. */
	const steered = $derived(!!reader?.heard(asks));
	/** The mood the page goes by. The kinds that came later have none, so it claims none for them. It still has a part in what there is to try. */
	const mood = $derived(asks.kinds.length && asks.kinds.every(moodless) ? null : felt);
	const called = $derived(wish.trim() ? titled(places.values(), wish) : undefined);
	/** Places by how well they suit the mood. */
	const order = $derived(want && moods ? suited([...places.keys()], want, moods) : undefined);
	/** Open ones for the list and the map: the kinds they named first, and nothing they said no to. */
	const fits = $derived.by(() => {
		const { kinds, refused, areas: near, avoid, borough, things, without } = asks;
		// Without a mood it is what they asked for, in another order each day.
		const ids = mood ? (order ?? []) : steered && !asks.near ? shuffled([...places.values()], now).map((p) => p.id) : [];
		const some = ids.flatMap((id) => {
			const p = places.get(id);
			return p && (!kinds.length || kinds.includes(p.kind)) && !refused.includes(p.kind) && things.every((k) => holds(p, k)) && !without.some((k) => holds(p, k)) && !(avoid.length && (!p.area || avoid.includes(p.area))) && (!borough || borough.areas.includes(p.area ?? '')) && (!near.length || near.some(([, lng, lat]) => miles([lng, lat], p.at) <= 1)) && (openLikely(p, now) ?? 0) >= LEFT ? [p] : [];
		});
		// One branch of each chain, or three of the four rows can be the same cafe.
		const names = new Set<string>(), once = (p: Place) => !names.has(p.name) && !!names.add(p.name);
		// In the neighborhood they named before next to it.
		const inside = (list: Place[]) => (near.length ? [...list.filter((p) => near.some((a) => a[0] === p.area)), ...list.filter((p) => !near.some((a) => a[0] === p.area))] : list);
		return inside(some).filter(once).slice(0, 24);
	});

	/** Where the map stands for a mood. The minute hand changes what is open, and must not move the map somebody has dragged. */
	const lighted = $derived(mood && order ? untrack(() => fits.map((p) => p.at)) : null);

	const threads = $derived(pairs(local));
	const pair = $derived(threads.find((t) => t.id === picked));
	/** Whether something is open after all, on a page that said nothing was and was left standing. */
	const awake = $derived(view === 'none' && !!deal(places.values(), now, asks));
	const PALE = $derived(isHoliday(now) ? 'Usually closed at this hour, or for the holiday' : 'Closed now');
	const near = $derived(me ? nearest(places.values(), me, now) : null);
	/** What to call a list of open places. It is about the hours in it and not the date, since last night's run past midnight. */
	const listed = (list: Place[], at: Date) => { const guesses = list.filter((p) => doors(p, at).guess).length; return { open: guesses * 2 > list.length ? 'Usually open now' : 'Open now', check: guesses ? check(at) : '' }; };
	/** What a list says about a place under its name. */
	const row = (p: Place, at: Date) => [about(p), [doors(p, at).says, access(p)].filter(Boolean).join('. ')].filter(Boolean);
	/** Places with something small to do at each, which open as cards. No two in a list are the same. */
	const errands = (list: Place[], at: Date, mood: Eight | null = null): Row[] => { const told: string[] = []; return list.map((p) => { const name = daily(p, at, mood, told); told.push(name); return { id: p.id, href: `${ROOT}?go=${p.id}&try=${name}`, paint: mood ? MOOD_LOOK[mood].paint : look(p.kind, p.id).paint, kind: p.kind, title: p.name, tries: trying(name, p)!, more: row(p, at) }; }); };
	const nearby = $derived(listed((near?.found ?? []).slice(0, limit).map((x) => x.place), now)), started = $derived(listed(starters, madeAt));
	const nearRows = $derived((near?.found ?? []).slice(0, limit).map(({ place: p, far }): Row => {
		const s = all.find((x) => x.place_id === p.id);
		return {
			id: p.id, href: s ? `${ROOT}?story=${s.id}` : `${ROOT}?place=${p.id}`, paint: look(p.kind, s?.id ?? p.id).paint, kind: p.kind, title: p.name,
			more: [about(p), [far < 0.1 ? 'Under 0.1 miles' : `${far.toFixed(1)} miles`, doors(p, now).says, access(p)].filter(Boolean).join('. '), s ? `“${headline(s)}”${s.example ? ' Made-up example' : ''}` : ''].filter(Boolean)
		};
	}));
	const first = $derived((at.get('leave') === 'joined' || at.get('leave') === 'same') && asked && !('waiting' in asked) ? asked : null);
	const lost = $derived((at.get('leave') === 'joined' || at.get('leave') === 'same') && !first);
	/** What a card says of the way there, from where deals start: the neighborhood they chose, or where they are while the device's answer is fresh. A phone that keeps its place vague gets a round number. What the card's first line said already is not said twice. */
	const howFar = (p: Place) => {
		const hood = close === 'me' ? undefined : hoods.get(start);
		if (!words) return;
		if (hood) return words.farFrom(miles(hood, p.at), `the middle of ${the(start)}`);
		if (!me || away || +now - since >= 5 * 60_000) return;
		const far = miles(me, p.at), told = because?.place === p.id && /(?:by|from|near) you\b/.test(because.says);
		return rough ? (told ? undefined : far < 2 ? 'Near you' : `About ${Math.round(far)} miles from you`) : told ? words.onFoot(far).replace(/^a/, 'A') : words.farFrom(far);
	};
	/** The words for a card's distance and for how it was picked. They come with the first card, since the first page has no use for them. */
	// A place's own page is not on the first page. Past it, the page is fetched quietly, so a card's link still opens if the connection goes.
	$effect(() => { if (view !== 'home') import('#lib/PlacePage.svelte').catch(() => {}); });
	let words = $state.raw<typeof import('#lib/how.ts') | null>(null);
	$effect(() => { if (view === 'card' && !words) import('#lib/how.ts').then((m) => { words = m; }, () => {}); });
	/** What a card dealt for a later time says of its hours, in the place of "Open now". Empty once the minute has come, or when the listed hours do not bear it out. */
	const opens = $derived(place && set ? words?.opens(place, set, now) : '');
	const AWAY = 25;
	const away = $derived(!!near?.found.length && near.found[0].far > AWAY);
	const closer = $derived(away && me ? cityAt(me) : undefined);
	/** True only while something this view cannot do without is on its way. */
	const loading = $derived.by(() => {
		if (view === 'none') return false;
		if (view === 'home') return !storiesDone || (!placesDone && all.length > 0 && !feed.length);
		if (at.has('story') && !asked && !storiesDone) return true;
		return (view === 'place' || view === 'card') && place ? false : !placesDone;
	});
	const keeping = $derived(saved.flatMap((id): Item[] => { const p = places.get(id); return p ? [{ place: p, story: all.find((s) => s.place_id === id) }] : []; }));

	const hrefOf = ({ place, story }: Item) => (story ? `${ROOT}?story=${story.id}` : `${ROOT}?place=${place.id}`);

	function back(e?: Event) {
		if (steps > 0) {
			e?.preventDefault();
			history.back();
		} else if (!e) goto(ROOT);
	}

	afterNavigate(async (went) => {
		const { from, to: target, type } = went;
		if (!target) return;
		const q = target.url.searchParams;
		// Opening the page counts as following a link, unless the browser is bringing back a page we had.
		const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
		const followed = type === 'enter' ? entry?.type === 'navigate' : type !== 'popstate';
		if (q.get('leave')) {
			const before = draft.body.trim() ? draft.placeId : null;
			draft = arrive($state.snapshot(draft), q.get('story'), q.get('place'), followed);
			was = before !== draft.placeId ? before : null;
		}
		turned = performance.now();
		if (type === 'enter' || !from) return;
		if (type !== 'popstate' && q.has('go') && !from.url.searchParams.has('go')) chip = MOMENT_KEYS.find((m) => m === from.url.searchParams.get('moment')) ?? null;
		steps += went.type === 'popstate' ? went.delta : replacing ? 0 : 1;
		replacing = false;
		left = null;
		said = '';
		if (view !== 'map') picked = null;
		// A place opened from the map leads back to the same part of town.
		// The front page is where the words, the mood, the start and the time limit are changed, so three in a row start again from there.
		if (view === 'home') { show = spot = null; hand = []; }
		now = new Date();
		if (type !== 'popstate') asOf = now;
		await tick();
		if (type === 'link' && view === 'home' && from.url.pathname === ROOT && !['leave', 'story', 'place', 'view', 'go'].some((k) => from.url.searchParams.has(k))) {
			await loadMoods().catch(() => {});
			await tick();
			if (location.href !== target.url.href) return;
			said = [mood && fits.length && 'Open places that may suit this', shown.length && `${shown.length} ${shown.length === 1 ? 'note' : 'notes'}`].filter(Boolean).join(', ') || 'No notes like this yet';
			return;
		}
		// Going back returns to the link that was followed. Going on starts at the new heading.
		const gone = from.url.pathname + from.url.search;
		const link = type === 'popstate' ? [...document.links].find((a) => a.getAttribute('href') === gone) : null;
		to(link ?? document.querySelector<HTMLElement>('main [data-focus]'));
	});

	/** A note that was not put up. The form says so itself, unless they have left it or are writing another one, and then it is said here. */
	function onheld(body: string, why: string) { if (view !== 'tell' || draft.body.trim() !== body) said = why; }
	async function onleft(s: Mine, open: boolean) {
		if (open) { const { waiting: _, ...note } = s; approved = [note, ...approved]; }
		mine = [s, ...mine.filter((m) => m.id !== s.id)];
		kept = keepMine(mine);
		plans = plans.map((p) => (p.place === s.place_id ? { ...p, went: true, told: true } : p));
		keepPlans(plans);
		// A slow answer can find them on another page, or writing the next one.
		const same = draft.body.trim() === s.body;
		if (same) draft = { ...blank(), sent: { id: crypto.randomUUID(), of: null } };
		if (view !== 'tell' || !same) { said = open ? 'Your note is public now.' : 'Your note was sent. It appears after a quick check.'; return; }
		left = s;
		await tick();
		scrollTo(0, 0);
		document.getElementById('tell-title')?.focus({ preventScroll: true });
	}
	function toggle(id: string) {
		const had = saved.includes(id);
		saved = had ? saved.filter((x) => x !== id) : [id, ...saved];
		savedKept = keepSaved(saved);
		said = savedKept ? (had ? 'Removed from saved' : 'Saved') : 'This browser will forget it when you leave.';
	}
	function take() {
		if (!card || !place) return;
		const { name, street, area, hours, at } = place;
		// Taken again, it is a new plan for today, or for the later time the card was dealt for.
		plans = [...plans.filter((p) => p.id !== card.id), { where: { name, street, area, hours, at }, id: card.id, place: place.id, text: card.text, story: card.story, at: Date.now(), ...(opens && { on: set * 60_000 }) }];
		planKept = keepPlans(plans);
		// One was picked, so three in a row start again.
		hand = [];
	}
	function change(plan: Pick<Plan, 'id'>, to: Partial<Plan>) {
		plans = plans.map((p) => (p.id === plan.id ? { ...p, ...to } : p));
		keepPlans(plans);
	}
	// A plan that came over from a wider screen by its QR code. Only its time is in the address, after the #, which is never sent. The words are this card's own.
	$effect(() => {
		const on = /^#plan=(\w*)/.exec(page.url.hash)?.[1];
		if (!looked || on === undefined || !card || !place) return;
		untrack(() => { take(); change(card, { on: parseInt(on, 36) * 60_000 || undefined }); });
		replacing = true;
		goto(`${card.href}&card=1`, { replaceState: true });
	});
	/** Another tab, or another city before Back, may have changed what is kept. */
	const recall = () => { plans = loadPlans(); saved = loadSaved(); mine = loadMine(); met = loadDealt(); };
	const GONE = 'That plan is gone';
	/** The only thing that takes a plan away. */
	async function finish(id: string) {
		plans = plans.filter((p) => p.id !== id);
		keepPlans(plans);
		if (view === 'card') await goto(ROOT);
		else await refocus('main [data-focus]');
		said = GONE;
		setTimeout(() => { if (said === GONE) said = ''; }, 5000);
	}
	/** Opens a string, and brings both its ends clear of the panel. */
	async function follow(id: string) {
		picked = id;
		await refocus('#pair');
		const t = threads.find((x) => x.id === id);
		show = t ? [t.from, t.to].map((s) => places.get(s.place_id)!.at) : null;
	}
	/** Whether they are getting around with keys. Firefox forgets that when we move focus, and then shows no ring. */
	let keys = false;
	const to = (el: HTMLElement | null) => el?.focus({ preventScroll: true, ...(keys && { focusVisible: true }) });
	const refocus = async (where: string) => { await tick(); to(document.querySelector<HTMLElement>(where)); };
	const unpick = () => { picked = null; refocus('.strings button'); };
	function answer(plan: Plan, went: boolean) {
		change(plan, { asked: Date.now(), ...(went && { went: true as const }) });
		reply = { plan, went };
		refocus('#ask');
	}
	function enough() {
		reply = null;
		asOf = new Date();
		said = 'Your plan is under Saved';
		refocus('main [data-focus]');
	}
	/** The button goes away while it tries, so whoever pressed it is put back on it, or on what came. */
	async function again() {
		await load();
		await tick();
		if (document.activeElement === document.body) refocus(trouble.length ? '.trouble button' : 'main [data-focus]');
	}
	async function needMoods() {
		const coming = loadMoods(), use = (m: Moods | null) => { if (m) { moods = m; faults = faults.filter((t) => t !== NO_MOODS); } };
		use(await within(8000, coming));
		if (moods) return;
		if (!faults.includes(NO_MOODS)) faults.push(NO_MOODS);
		// They may still come, only late.
		coming.then(use);
	}
	/** A second tap right where the last one was belongs to that one, even when the page has changed and put another button there. The next "Try another place" is the same button to them. */
	let turned = -Infinity;
	let last: { t: number; x: number; y: number; on: Element | null } = { t: -Infinity, x: 0, y: 0, on: null };
	function twice(e: MouseEvent) {
		const on = (e.target as Element).closest('a, button, summary');
		const first = e.detail && e.timeStamp - Math.max(last.t, turned) < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24 ? last.on : null;
		if (first && on && on !== first && on.textContent !== first.textContent) { e.preventDefault(); e.stopPropagation(); }
		last = { t: e.timeStamp, x: e.clientX, y: e.clientY, on: first ?? on };
	}
	/** What the last deal started from, so "Try another place" starts there too: "me" after "Nearby", a neighborhood they chose, or nothing for the whole city. */
	let close = $state('');
	/** Sets where deals start. This is the one time the device is asked without a press on a button that deals. */
	function begin(to: string) {
		start = close = to;
		keepStart(to);
		if (to === 'me') locate();
	}
	/** When the device last said where they are. A distance from where they were a while ago would not be true. */
	let since = $state(0);
	let turn = 0, pending = '';
	/** Deals a place that is surely open, and something small to try there. Nothing about it is sent anywhere. `choice` is where to start from, and `soft` says it is only the start they keep, which gives way to a place they typed. */
	async function surprise(choice?: string, soft = false, same = false) {
		// A mood chosen while they wait changes the address, and they are still on the same page.
		const where = () => { const u = new URL(page.url.href); u.searchParams.delete('moment'); return u.href; };
		const here = where();
		if (dealing && pending === here) return;
		// Only "Try another place" asks from a card without naming a start. After three in a row it gets the three to pick from, in the place of the card as another card would be. With no connection to fetch the list, the fourth is dealt as ever: this is a nudge, and never a wall.
		const another = !same && choice === undefined && view === 'card';
		/** The draw on the map, dealt again with other minutes: the same seed and the same minute. */
		const redo = same ? (drawn?.live ?? null) : null;
		if (another && hand[2] && (Plenty ??= (await import('#lib/Plenty.svelte').catch(() => null))?.default)) { replacing = true; return goto(`${ROOT}?view=plenty`, { replaceState: true }); }
		const mine = ++turn;
		pending = here;
		// Those words are not a wish, so whoever asks for a place somewhere else on the site gets any.
		if (view !== 'home' && grave(wish)) wish = '';
		dealing = true;
		// What to look for on the way, fetched now so that it is there when the card is.
		import('#lib/Nearby.svelte').then((m) => m.warm(), () => {});
		const telling = import('#lib/how.ts').catch(() => null);
		try {
			if (!areas.length) await load();
			// The box has waited for it already when it says that it could not read.
			if (wish.trim() && !reader && !typed.deaf) reader = await within(8000, loadReader().catch(() => null));
			if (!areas.length) {
				await tick();
				document.querySelector('.trouble')?.scrollIntoView({ block: 'center' });
				return;
			}
			// A neighborhood kept from another city is no start here.
			const named = asks.areas.length > 0 || !!asks.borough, pick = choice ?? close, nearby = (soft && (named || asks.near)) || (pick !== 'me' && !hoods.has(pick)) ? '' : pick, hood = hoods.get(nearby);
			// The device is asked where it is only when they pressed Nearby, chose to start from where they are, or wrote that they want somewhere near.
			const near = !!nearby || (asks.near && !named);
			// They may have walked on since. "Try another place" does not ask again after no answer, which would hold it up each time.
			if (near && !hood && (choice !== undefined || (!finding && (!me || Date.now() - since > 5 * 60_000)))) await locate();
			// They may have chosen a mood while the device was looking.
			if (want && !moods) await needMoods();
			// Whoever has gone to another page meanwhile is left there.
			if (mine !== turn || where() !== here || (view === 'home' && grave(wish))) return;
			close = nearby;
			// A neighborhood they start from is dealt like one they typed: inside it first, then next to it.
			const from = !near ? null : hood ?? (away ? null : me), wants = { ...asks, mood: felt, order, from, spare: spare || undefined, ahead: !!hence, rough, ...(close && from && { areas: hood ? [[close, ...hood] as Area] : [], borough: undefined }) };
			// The seed is made afresh for each deal and the clock is read to the minute, so that the same seed, minute and start give the same card anywhere. A later time is a minute like any other.
			const seed = redo?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0], minute = redo?.minute ?? (hence || Math.floor(Date.now() / 60_000));
			// Dealt again with other minutes, it is the same draw, so what it gave the first time is not held against it.
			const given = redo ? { ...wants, not: dealt.slice(0, -1), seen: met.filter((id) => id !== dealt.at(-1)), tried: tried.slice(0, -1) } : { ...wants, not: dealt, seen: met, tried };
			let miss: Pick<import('#lib/ui.ts').Dealt, 'steps' | 'out'> | undefined;
			const found = deal(places.values(), new Date(minute * 60_000), { ...given, random: seeded(seed), missed: (m) => (miss = m) });
			const lack = reader?.lacks(asks), odd = reader?.sorry(wish, asks, wants.ahead);
			const strange = reader?.astray(wish, asks, CITY.name), other = reader?.elsewhere(wish, asks, CITY.slug), plain = !!reader?.plainly(asks);
			const scope = named ? 'goes by the place you typed' : `is from ${!me ? `all of ${CITY.name}` : closer ? `anywhere in ${CITY.name}` : 'anywhere there'}`;
			const lost = near && !from ? (me ? `You ${closer ? `look closer to ${closer.name}` : `are not in ${CITY.name}`}, so this ${scope}.` : `We do not know where you are, so this ${scope}.${named ? '' : ' You can name a neighborhood instead.'}`) : other ? `This page is for ${CITY.name}.` : strange && !(close && from) ? strange : (want && !moods) || (wish.trim() && typed.deaf && !plain) ? 'The moods did not load, so this is a guess in the dark.' : wish.trim() && !felt && !plain && !odd ? 'We could not tell which mood that is, so here is somewhere open.' : from && !hood && rough ? ROUGH : '';
			const told = await within(3000, telling);
			words = told || words;
			// What a map can show of this deal, or of where the places went when it found none.
			const went = found ?? miss;
			drawn = told && went ? { ...told.trace(went, CITY.name, wants), live: { seed, minute } } : null;
			/** The later time in words, as "tomorrow at 10:30 am". */
			const slot = wants.ahead && told ? told.on(minute, new Date()) : '';
			if (mine !== turn || where() !== here) return;
			const why = found && told?.reason(found, { ...wants, city: CITY.name, rough, slot, has: new Set([...places.values()].map((p) => p.kind)) });
			const says = found ? [lost, odd, order?.length && !found.mood && !plain && !asks.refused.length && `Nothing new that we would guess for that mood is open long enough ${hood ? `near ${the(close)}` : from ? 'near you' : slot || 'right now'}.`, found.missing.length && !wants.ahead && isHoliday(new Date()) && 'It’s a holiday.', why || (lack && `Here is ${ONE[found.place.kind]}.`)].filter(Boolean).join(' ') : '';
			because = says ? { place: found!.place.id, says, paint: found!.mood && mood ? MOOD_LOOK[mood].paint : undefined, other: other && { name: other.name, href: rootOf(other) } } : null;
			count = found && told && { place: found.place.id, says: told.how(found, CITY.name, wants), guess: found.mood, ...told.picked(places.values(), found, { seed, minute, start: hood ? close : '', spare: wants.spare, ahead: wants.ahead }, given, !!wish.trim()), time: found.time && told.timed(found.time), budget: found.time ?? undefined };
			// The word list may have come since, so only the first card says it did not.
			if (typed.deaf) typed = { ...typed, deaf: false };
			// Only when something they said no to is what is open.
			picky = !found && asks.refused.length > 0 && !!deal(places.values(), new Date(minute * 60_000), { ...wants, refused: [], kinds: asks.refused });
			shut = found ? '' : (asks.borough ? inside(asks.borough.name) : '');
			never = found ? '' : slot;
			// More time is the nearest thing that helps. When no amount of it does, the minutes were not what left nothing.
			const more = found || !wants.spare ? undefined : told?.roomy(places.values(), new Date(minute * 60_000), given);
			tight = more === undefined ? null : { spare: wants.spare!, ...more };
			reply = null;
			// A card they were sent stays one step back. One they were dealt here does not.
			replacing = same || view === 'plenty' || (view === 'card' && dealt.includes(at.get('go') ?? ''));
			if (found) {
				if (newest && !redo) passed = [...passed, newest].filter((p) => p.place !== found.place.id).slice(-40);
				newest = { place: found.place.id, name: found.place.name, href: `${ROOT}?go=${found.place.id}${wants.ahead ? `&at=${minute.toString(36)}` : ''}&try=${found.name}`, because, count };
				dealt = [...(redo ? dealt.slice(0, -1) : dealt), found.place.id].slice(-40); tried = [...(redo ? tried.slice(0, -1) : tried), found.name].slice(-40);
				// More than anybody is dealt in a season, and small enough to keep.
				keepDealt(met = [...met.filter((id) => id !== found.place.id), found.place.id].slice(-3000));
			}
			await goto(`${found ? newest!.href : `${ROOT}?go=none`}${same && drawn ? '&view=draw' : ''}`, { replaceState: replacing });
			// Once the card is up, so that the three stay on the screen until the fourth is. The same draw with other minutes takes the place of the card it was.
			if (found) hand = redo && hand.length ? [...hand.slice(0, -1), newest!] : another ? [...hand, newest!].slice(-3) : [newest!];
		} finally {
			if (mine === turn) dealing = false;
		}
	}
	/** Deals the draw on the map again with other minutes, and stays on the map. The choice is kept as it is on the front page. */
	const redraw = (minutes: number) => { keepSpare((spare = minutes)); surprise(undefined, false, true); };
	/** Goes to the card of the roll in the address, or with `more` to the one after it. Each phone works it out alone from the link, and all get the same. A roll that is over says so on its own page. */
	async function rollOn(more = 0) {
		if (!areas.length) await load();
		const to = (await import('#lib/how.ts')).rolled(places.values(), roll, more);
		replacing = view === 'card';
		await goto(to?.href ?? `${ROOT}#roll=${roll}`, { replaceState: replacing });
	}
	/** True on a card this phone has worked out from the roll in its address. */
	const shared = $derived(!!roll && because?.roll === roll);
	// A card says that it was rolled together only once this phone has dealt the same one from the link.
	$effect(() => { if (roll && view === 'card' && areas.length && !shared) import('#lib/how.ts').then((m) => { const got = m.rolled(places.values(), roll); if (got && got.because.place === place?.id) { ({ because, count } = got); drawn = got.trace; } }, () => {}); });
	/** What each place has been given to try on this visit, the one on the screen last, so that something else is new until all that fits has had its turn. It is in this page only. */
	const offered = new Map<string, string[]>();
	/** Swaps what to try on this card and keeps the place. */
	async function swap() {
		const here = place, was = at.get('try') ?? '';
		if (!here) return;
		const id = here.id, to = (await import('#lib/door.ts')).another(here, opens ? new Date(set * 60_000) : now, felt, offered.get(id) ?? [was]);
		// A card they were sent stays one step back, as it does when they ask for another place.
		replacing = dealt.includes(id) || offered.has(id);
		offered.set(id, to.shown);
		await goto(`${ROOT}?go=${id}${when}&try=${to.name}`, { replaceState: replacing });
	}
	/** Doors they found shut on this visit, which are never a spare, and what the card of each spare says of itself, by its place. Both are in this page only. */
	const shutDoors: string[] = [], spares = new Map<string, NonNullable<ReturnType<typeof import('#lib/door.ts').spare>>>();
	// What somebody did there, or the reason of a later deal, is said in place of it.
	const spared = $derived(place && !at.has('story') && because?.place !== place.id ? spares.get(place.id) : undefined);
	/** Goes to the nearest place a deal could send them to now, for when the door of this one is shut. With `ask` it only says whether there is one, and yes while the places are not here yet. It is worked out in this page, so nothing is sent. */
	async function nextDoor(ask = false): Promise<boolean> {
		// They may have left the card by the time the answer is here, so the place is held on to.
		const first = place, name = at.get('try') ?? '';
		if (!first || (ask && !areas.length)) return true;
		if (!areas.length) await load();
		const found = (await import('#lib/door.ts')).spare(places.values(), first, new Date(), { ...asks, mood: felt, tried: [...tried, name] }, shutDoors);
		if (ask || !found) return !!found;
		shutDoors.push(first.id);
		spares.set(found.place, found);
		await goto(found.href);
		return true;
	}
	/** Goes back to the card before this one, or to one of the three they pick from. This one waits at the far end, so pressing on goes round them all. */
	async function revisit(to = passed.at(-1)!) {
		if (to !== newest) passed = [newest!, ...passed.filter((p) => p !== to)];
		newest = to;
		({ because, count } = to);
		replacing = true;
		await goto(to.href, { replaceState: true });
	}
	/** Moves the map to a neighborhood, by its places when it has any. */
	async function area([name, lng, lat]: Area) {
		const there = [...places.values()].filter((p) => p.area === name).map((p) => p.at);
		if (view !== 'map') await goto(`${ROOT}?view=map`);
		show = there.length ? there : [[lng, lat]];
		spot = there.length ? null : { name, at: [lng, lat] };
		picked = null;
		said = there.length ? `${name}, ${there.length} ${there.length === 1 ? 'place' : 'places'}` : `${name} is on the map`;
	}
	/** Done once the device has said where it is, or that it will not. */
	function locate(): Promise<void> {
		if (!navigator.geolocation) { finding = 'failed'; return Promise.resolve(); }
		finding = 'looking';
		const found = new Promise<true>((done) => navigator.geolocation.getCurrentPosition(
			({ coords }) => { me = [coords.longitude, coords.latitude]; rough = coords.accuracy > 1000; since = Date.now(); finding = ''; asOf = new Date(); done(true); },
			(e) => { me = null; finding = e.code === e.PERMISSION_DENIED ? 'refused' : 'failed'; done(true); },
			{ timeout: 10_000, maximumAge: 60_000 }
		));
		// That limit does not count while the browser's own question is open, and nobody has to answer it.
		return within(20_000, found).then((ok) => { if (!ok) { me = null; finding = 'failed'; } });
	}
	async function share(path: string, text: string, title: string): Promise<boolean> {
		const url = location.origin + path;
		said = '';
		if (navigator.share) {
			try {
				await navigator.share({ title, text, url });
				said = 'Shared';
				return false;
			} catch (e) {
				if (e instanceof Error && e.name === 'AbortError') return false;
			}
		}
		try {
			await navigator.clipboard.writeText(url);
			said = 'Link copied';
			return true;
		} catch {
			prompt('Copy this link', url);
			return false;
		}
	}

	async function load() {
		faults = [];
		const note = (e: unknown) => { const says = e instanceof Error ? e.message : 'Something did not load.'; if (!faults.includes(says)) faults.push(says); };
		await Promise.all([
			areas.length || loadPlaces().then((c) => { areas = c.areas; marks = c.marks; places = c.places; }).catch(note).finally(() => (placesDone = true)),
			want && !moods ? needMoods() : null,
			storiesDone && approved.length ? null : loadStories().then((s) => (approved = s)).catch(note).finally(() => (storiesDone = true))
		]);
		// Once a note has been read and published, the public copy takes over from the one kept here.
		const rest = mine.filter((m) => !approved.some((x) => x.id === m.id));
		if (rest.length < mine.length) { mine = rest; keepMine(mine); }
	}
	onMount(() => {
		now = asOf = new Date();
		seen = !document.hidden;
		saved = loadSaved();
		mine = loadMine();
		plans = loadPlans();
		start = close = loadStart();
		spare = loadSpare();
		chosen = set;
		met = loadDealt();
		looked = true;
		draft = loadDraft();
		load();
		const clock = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(clock);
	});

	$effect(() => keepDraft($state.snapshot(draft)));
	$effect(() => { if (placesDone) delete document.documentElement.dataset.plan; });

	const ROUGH = 'We only know roughly where you are.';
	/** Only New York has enough game cafes on the map to promise one. */
	const KINDS = 'Cafes, bookshops, bars, museums and record shops';
	const TAGLINE = 'A little thing to try, somewhere you can walk in.';
	/** The picture of a shared card or place. */
	const pictured = $derived(!place || !['card', 'place'].includes(view) ? null : card && !card.story ? `/card.png?go=${place.id}&try=${at.get('try')}` : `/card.png?place=${place.id}`);
	/** What a link to this page says about itself. Only what is public is ever in it. */
	const head = $derived.by(() => {
		const root = { title: ROOT === '/' ? 'plaza³' : CITY.name, says: `${TAGLINE} ${KINDS} around ${CITY.name}.`, path: ROOT, hide: false };
		const note = asked && !('waiting' in asked) ? asked : null;
		if (view === 'card' && !(place && !card)) return card && place ? { title: `${card.text} ${place.name}`, says: `${card.by}. ${about(place)}, ${town()}. ${TAGLINE}`, path: card.href, hide: false } : { ...root, hide: true };
		if (view === 'place' || view === 'card') {
			if (note && place) return { title: `“${headline(note)}” ${place.name}, ${CITY.name}`, says: `${note.example ? 'Made-up example. ' : ''}${note.body}`, path: `${ROOT}?story=${note.id}`, hide: note.example };
			return place && !asked ? { title: place.name, says: `${[about(place), place.street, town()].filter(Boolean).join(', ')}. ${TAGLINE}`, path: `${ROOT}?place=${place.id}`, hide: false } : { ...root, title: place?.name ?? root.title, hide: true };
		}
		if (view === 'map') return { ...root, title: moment ? `Places ${MOMENTS[moment].good} in ${CITY.name}` : `Map of ${CITY.name}`, path: `${ROOT}?view=map${moment ? `&moment=${moment}` : ''}` };
		const name = { tell: left ? 'Thank you' : 'Leave a note for the next person', saved: 'Saved', near: 'Places near me', none: never ? 'Nothing open then' : awake ? 'Open again' : 'Nothing open right now', roll: 'Roll together', hop: 'Roll a hop', meet: 'A place for two', draw: drawn?.place ? 'How this was picked' : 'Where the places went', plenty: 'Three is plenty', home: '' }[view];
		return { ...root, title: name || root.title, hide: view !== 'home' };
	});
</script>

<svelte:head>
	<title>{head.title === 'plaza³' ? 'plaza³' : `${head.title}, plaza³`}</title>
	<meta name="description" content={head.says} />
	<link rel="canonical" href={page.url.origin + head.path} />
	{#if head.hide}<meta name="robots" content="noindex" />{/if}
	<meta property="og:site_name" content="plaza³" />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={head.title} />
	<meta property="og:description" content={head.says} />
	<meta property="og:url" content={page.url.origin + head.path} />
	<meta property="og:image" content="{page.url.origin}{pictured ?? '/og.png'}" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={pictured && place ? `${card && !card.story ? `${card.text} ` : ''}${place.name}, ${about(place)}, ${town()}` : 'plaza³. A little thing to try. A real place to try it.'} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<!-- Another tab may take or finish a plan, so this one keeps up instead of writing over it. -->
<svelte:window onkeydowncapture={() => (keys = true)} onpointerdowncapture={() => (keys = false)} onclickcapture={twice} onstorage={recall} onpageshow={(e) => { if (e.persisted) recall(); }} onkeydown={(e) => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (view === 'map' && picked) unpick(); else if (!(view === 'place' && (e.target as Element).closest('form')) && (view === 'place' || view === 'tell' || view === 'card' || view === 'draw')) back(); }} />

{#snippet time(p: Plan)}{#await import('#lib/when.ts') then { named }}{named(p.on!, now)}{/await}{/snippet}
<svelte:document onvisibilitychange={() => { seen = !document.hidden; if (!seen) return; now = new Date(); if (now.getTime() - asOf.getTime() > 30 * 60_000) asOf = now; }} />

<main class={view}>
	<p class={said === GONE ? 'gone' : 'sr'} role="status">{loading ? 'Loading' : said}</p>
	{#if view === 'home'}
		{#if ask}
			<section class="ask" aria-labelledby="ask">
				{#if !reply}
					<h2 id="ask" tabindex="-1">{ask.says}</h2>
					<div>
						<button class="pill" onclick={() => answer(ask.plan, true)}>{ask.plan.story ? 'Yes, I went' : 'I did'}</button>
						{#if !ask.plan.story}<button class="pill white" onclick={() => answer(ask.plan, true)}>I just looked around</button>{/if}
						<button class="pill white" onclick={() => answer(ask.plan, false)}>Not this time</button>
					</div>
				{:else if reply.went}
					<h2 id="ask" tabindex="-1">Nice. That was the whole plan.</h2>
					<div>
						<button class="pill" onclick={enough}>Good</button>
						<a class="pill white" href={noteHref(ask.plan)} onclick={() => (reply = null)}>Leave a note about {ask.name}</a>
					</div>
				{:else}
					<h2 id="ask" tabindex="-1">No problem. Keep this plan or find another?</h2>
					<div>
						<button class="pill" onclick={enough}>Keep this plan</button>
						<button class="pill white" onclick={() => surprise()}>Try another place</button>
					</div>
				{/if}
			</section>
		{:else if ahead && asking}
			<p class="going"><a href={planHref(ahead)}><b>Your little plan</b> {ahead.text} <span>{places.get(ahead.place)?.name}{#if soon(ahead)}, {@render time(ahead)}{/if}</span></a></p>
		{/if}
		<div class="hero">
			<div class="hello">
				<h1 tabindex="-1" data-focus><span>A little thing</span> <span>to try.</span> <span>A real place</span> <span>to try it.</span></h1>
				<div class="line"><span>{KINDS} around{' '}</span><Cities inline /></div>
			</div>
			<Wish bind:text={wish} areas={known} {mood} {called} busy={dealing} onread={(want, mood, deaf) => (typed = { want, mood, deaf })} onsurprise={(near) => (near ? surprise('me') : surprise(start, true))} />
			<div class="also">
				<!-- Three choices, drawn as fields, and under them three ways to go elsewhere, drawn as links. -->
				<div class="picks js">
				<!-- It has no name and is in no form, so the choice is never sent. The device is asked only when they choose "Where I am". -->
				<label class="from">Start from
					<select value={start === 'me' || hoods.has(start) ? start : ''} onchange={(e) => begin(e.currentTarget.value)}>
						<option value="">All of {CITY.name}</option>
						<option value="me">Where I am</option>
						<optgroup label="A neighborhood">{#each hoods.keys() as name (name)}<option>{name}</option>{/each}</optgroup>
					</select>
				</label>
				<!-- Like the start: no name, no form, and only the choice is kept on this device. -->
				<label class="from">I have
					<select value={spare} onchange={(e) => keepSpare((spare = +e.currentTarget.value))}>
						{#each [0, ...SPARES] as n (n)}<option value={n}>{span(n)}</option>{/each}
					</select>
				</label>
				<!-- Like the two before it: no name and no form. This one is not kept either, so it is in this page alone and starts at "Now" on the next visit. -->
				<label class="from">Going
					<select value={hence} onchange={(e) => (chosen = +e.currentTarget.value)}>
						<option value={0}>Now</option>
						{#each whens as w (w.at)}<option value={w.at}>{w.says}</option>{/each}
					</select>
				</label>
				</div>
				<!-- "Where I am" asks the device, and this is where it was asked, so the answer is said here. -->
				<div role="status">{#if start === 'me' && (finding === 'refused' || finding === 'failed')}<p class="quiet">{finding === 'refused' ? 'That is fine, you do not have to share it.' : 'We could not find where you are.'}</p>{/if}</div>
				<div class="ways">
				<!-- The link carries the start and nothing else: a neighborhood or the whole city, never where they are and never what they typed. -->
				<span class="js"><button class="link" onclick={async () => { location.hash = `roll=${(await import('#lib/how.ts')).freshRoll(hoods.has(start) ? start : '')}`; }}>Roll together</button><span class="quiet"><span class="sr">,</span>{' '}the same card for friends</span></span>
				<!-- The link it makes carries a neighborhood and a number of minutes, and never where the device is. -->
				<span class="js"><a class="link" href="#meet=">A place for two</a><span class="quiet"><span class="sr">,</span>{' '}one you can both reach</span></span>
				<!-- The same start rides along, or only the word "me". Where they are is asked for by this press, and stays in the page. -->
				<span class="js"><a class="link" href="#hop={encodeURIComponent(start)}" onclick={() => { if (start === 'me') locate(); }}>Roll a hop</a><span class="quiet"><span class="sr">,</span>{' '}three places in a row</span></span>
				<!-- Last, since it is the one that needs no script and says itself. -->
				<span><a class="link" href="{ROOT}?view=near" data-sveltekit-reset onclick={locate}>List places near me</a></span>
				<!-- A later time is for one card. Said here, so that nobody rolls for Saturday and is dealt tonight. -->
				{#if hence}<span class="quiet js">These two go by what is open now.</span>{/if}
				</div>
			</div>
		</div>
		<!-- Beside the button that needs them. -->
		{#if bare}{@render failure()}{/if}
		<nav aria-label="Moods" data-sveltekit-reset="false" {@attach (row) => { row.scrollLeft = (row.querySelector<HTMLElement>('[aria-current]')?.offsetLeft ?? 0) - 99; }}>
			<a href={ROOT} aria-current={mood ? undefined : 'true'} onclick={() => (wish = '')}>Anything</a>
			{#each MOMENT_KEYS as m (m)}<a href="{ROOT}?moment={m}" aria-current={mood === m ? 'true' : undefined} onclick={() => (wish = '')}>{MOMENTS[m].wants}</a>{/each}
		</nav>
		{#if fits.length}
			<section class="fits" aria-labelledby="fits">
				{#key mood}<h2 id="fits">{listed(fits, now).open}{mood ? `, ${MOMENTS[mood].good}` : ''}</h2>{/key}
				<p class="quiet">{listed(fits.slice(0, 4), now).check}{#if mood} Our best guess. <a href="/about#guess">How we guess</a>{/if}</p>
				<Rows rows={errands(fits.slice(0, 4), now, mood)} />
				{#if mood}<a class="pill soft" href="{ROOT}?view=map{moment ? `&moment=${moment}` : ''}">See them on the map</a>{/if}
			</section>
		{/if}
		{#if mood && order && !fits.length}<p class="quiet nothing">Nothing we would guess for that is open now.{starters.length ? ' The button above looks further.' : ''}</p>{/if}
		{#if !(mood && order) && !steered && starters.length}
			<section class="fits" aria-labelledby="starters">
				<h2 id="starters">{started.open} around {CITY.name}</h2>
				<p class="quiet">{started.check}</p>
				<Rows rows={errands(starters, madeAt)} />
			</section>
		{/if}
		{#if !mood && placesDone && areas.length && !starters.length}<p class="quiet nothing">It’s {clock(cityTime(now).minute)} in {CITY.name}, and we know of little that stays open for long. Another city may be awake.</p>{/if}
		{#if around.length}
			<h2 class="intro">{intro.title}</h2>
			{#if intro.line}<p class="quiet">{intro.line}</p>{/if}
		{/if}
	{:else if view === 'saved'}
		<h1 tabindex="-1" data-focus>Saved</h1>
	{:else if view === 'none'}
		<div class="empty lost" role="alert">
			<h1 tabindex="-1" data-focus>{tight ? `Nothing open ${never && `${never} `}fits in your ${tight.spare} minutes, with the walk there and back.` : never ? `We know of nothing with listed hours that is open long enough ${never}.` : awake ? `Nothing fit when you asked. Some places are ${isHoliday(now) ? 'usually ' : ''}open now.` : picky ? 'Nothing else is open right now, apart from what you said no to.' : shut && !isHoliday(now) ? `We know of nothing ${shut} that stays open long enough right now.` : isHoliday(now) ? 'It’s a holiday, so we can’t be sure what is open.' : 'We know of nothing that stays open long enough right now.'}</h1>
			<p>It’s {clock(cityTime(now).minute)} in {CITY.name}.{#if tight?.reach} {tight.more ? `With ${span(tight.more)}` : 'With no limit on time'}, {tight.reach === 1 ? 'one place fits' : `${tight.reach.toLocaleString('en-US')} places fit`}.{/if}</p>
			<div class="row">{#if tight}<button class="pill" onclick={() => { keepSpare((spare = tight!.more)); surprise(); }}>I have {span(tight.more)}</button>{#if close}<button class="pill white" onclick={() => surprise('')}>Anywhere in {CITY.name}</button>{/if}{:else if awake}<a class="pill" href={ROOT}>Start again</a>{/if}<a class={['pill', { white: awake || tight }]} href="{ROOT}?view=map">Browse places anyway</a>{#if shut}<a class="pill white" href="{ROOT}?view=near">Try another area</a>{:else}<Cities />{/if}</div>
			<!-- The same counts a card has, for a deal that gave none. -->
			{#if drawn && !drawn.place}<a class="link" href="{ROOT}?go=none&view=draw">See where the places went</a>{/if}
		</div>
	{:else if view === 'map'}
		<h1 class="sr" tabindex="-1" data-focus>Map</h1>
	{:else if view === 'near'}
		<h1 tabindex="-1" data-focus>Places near me</h1>
	{/if}

	<!-- Where the blanks were, so nothing above it moves. -->
	{#if !(view === 'home' && bare) && !((view === 'roll' || view === 'hop' || view === 'meet' || view === 'draw') && areas.length)}{@render failure()}{/if}
	{#if loading}
		<noscript><p class="bare">This part needs JavaScript. <a href={ROOT}>Surprise me</a> works without it.</p></noscript>
		<div class="blanks" aria-hidden="true"><div></div><div></div><div></div></div>
	{:else if view === 'home'}
		{#if shown.length}
			<Feed items={shown.slice(0, limit)} {now} href={hrefOf} />
			{#if shown.length > limit}<button class="pill soft" onclick={() => (limit += 20)}>Show more</button>{/if}
		{:else if !trouble.length}
			<!-- A city with no notes at all says nothing of them here. "Leave a note" is at the top of every page. -->
			{#if feed.length}<div class="empty"><p>No note like this yet.</p><div class="art"><Art drawing="cup and notebook" /></div><a class="pill" href="{ROOT}?leave=new">Leave the first one</a></div>{/if}
			{#if elsewhere.items.length}
				<h2>{elsewhere.says}</h2>
				<Feed items={elsewhere.items.slice(0, limit)} {now} href={hrefOf} />
			{/if}
		{:else if areas.length}
			<a class="pill" href="{ROOT}?view=map">See places on the map</a>
		{/if}
	{:else if view === 'saved'}
		{#if going.length}
			<h2 class="first">Your little plans</h2>
			<ul class="plans">
				{#snippet row(p: Plan)}
					{const at = $derived(places.get(p.place))}
					<!-- Drawn as every list of places is: the picture, what to try, then where. What can be done with it is small, under it. -->
					<li>
						<a href={planHref(p)}>
							<Art disc={look(at?.kind ?? 'cafe', p.id).paint} kind={at?.kind} />
							<span><b dir="auto">{p.text}</b> <span class="where">{at?.name}</span>{#if soon(p)} <span class="quiet">{@render time(p)}</span>{/if}</span>
						</a>
						<span class="acts">
							{#if p.told}You left a note{:else}{#if p.went}You went. {/if}<a class="link" href={noteHref(p)}>Leave a note</a>{/if}
							<button class="link" onclick={() => finish(p.id)}>Remove<span class="sr"> the plan “{p.text}”</span></button>
						</span>
					</li>
				{/snippet}
				<!-- What draws a hop as one group comes only when there is one. Without it each stop is a plan like any other. -->
				{#await hopped && import('#lib/Kept.svelte').catch(() => null) then m}{#if m}<m.default plans={going} {row} {now} />{:else}{#each going as p (p.id)}{@render row(p)}{/each}{/if}{/await}
			</ul>
		{/if}
		{#if keeping.length}
			{#if going.length}<h2 class="first">Places</h2>{/if}
			<Feed items={keeping} {now} href={hrefOf} ways />
		{:else if going.length}
			<p class="quiet">Places you save are kept on this device.</p>
		{:else}
			<div class="empty"><p>Places you save are kept on this device.</p><div class="art"><Art drawing="two seats" /></div><a class="pill" href="{ROOT}?go=surprise" onclick={(e) => { e.preventDefault(); surprise(); }}>Surprise me</a></div>
		{/if}
		{#if places.size > 200 && [...saved, ...plans.map((p) => p.place)].some((id) => !places.has(id))}
			<div class="also other"><p>Missing something? It may be in another city, or gone from our map.</p><Cities view="saved" /></div>
		{/if}
	{:else if view === 'near'}
		<div class="near">
			<div role="status">
				{#if finding === 'looking'}<p>Looking for you.</p>
				{:else if finding === 'refused'}<p>That is fine, you do not have to share it. Search for a neighborhood instead.</p>
				{:else if finding === 'failed'}<p>We could not find where you are. Search for a neighborhood instead.</p>
				{:else if away}<p>{closer ? `You look closer to ${closer.name}.` : `plaza³ is not where you are yet. You can still explore ${CITY.name} from here.`}</p>
				{:else if near && !near.sure}<p>{isHoliday(now) ? 'It’s a holiday, so we can’t be sure what is open near here.' : 'Nothing near here is open right now, as far as we know.'}</p>
				{:else if near}<p>{nearby.open}, nearest first. {nearby.check}{#if rough} {ROUGH}{/if}</p>{/if}
			</div>
			{#if away}
				{#if closer}<a class="pill" data-sveltekit-reload href={rootOf(closer)}>Go to {closer.name}</a>{/if}
				<a class={['pill', { soft: closer }]} href="{ROOT}?view=map">Explore {CITY.name}</a>
			{:else}
				{#if nearRows.length && near!.sure}
					<button class="pill" aria-disabled={dealing} onclick={() => surprise('me')}>Surprise me nearby</button>
					<Rows rows={nearRows} />
					{#if near!.found.length > limit}<button class="pill soft" onclick={() => (limit += 20)}>Show more</button>{/if}
				{:else}
					{#if near}<a class="pill" href="{ROOT}?view=map">Browse places anyway</a>{/if}
					<PlaceSearch {places} {areas} {marks} label={near ? 'Try another area' : 'Find a place or neighborhood'} onpick={(id) => id && goto(`${ROOT}?place=${id}`)} onarea={area} />
					{#if !near && finding !== 'looking'}<button class="pill soft" onclick={() => { locate(); refocus('main [data-focus]'); }}>{finding ? 'Try again' : 'Use my location'}</button>{/if}
				{/if}
				<p class="quiet">Your location stays on this device, and is forgotten when you leave.</p>
			{/if}
		</div>
	{:else if view === 'map'}
		<div class="find">
			<PlaceSearch {places} {areas} {marks} label="Find a place or neighborhood" onpick={(id) => id && goto(`${ROOT}?place=${id}`)} onarea={area} />
			{#if !mood || !fits.length}<Cities view="map" />{/if}
			{#if mood && fits.length}<p class="lit"><i style:background={MOOD_LOOK[mood].paint}></i>{listed(fits, now).open}, {MOMENTS[mood].good} <a href="{ROOT}?view=map" aria-label="Clear the mood" onclick={() => (wish = '')}>Clear</a></p>{/if}
		</div>
		<MapView
			{places} {areas} stories={all} {now} pairs={threads} {picked} lit={mood ? fits.map((p) => p.id) : []} glow={mood ? MOOD_LOOK[mood].paint : undefined}
			{spot} show={show ?? lighted} aim={show ? String(show) : `${moment} ${wish}`} onpick={(id) => goto(`${ROOT}?place=${id}`)} panel={strings} onpair={follow}
		/>
		{#if !trouble.length}<section class="strings" aria-label={threads.length ? 'Strings' : 'Map key'} bind:this={strings}>
			{#if pair}
				<h2 id="pair" tabindex="-1">Two places. One kind of moment.</h2>
				<Rows rows={[pair.from, pair.to].map((s) => ({ id: s.id, href: `${ROOT}?story=${s.id}`, paint: look(places.get(s.place_id)?.kind ?? 'cafe', s.id).paint, kind: places.get(s.place_id)?.kind, title: `“${headline(s)}”`, more: [places.get(s.place_id)?.name ?? '', 'A note from a visitor'] }))} />
				<button class="link" onclick={unpick}>Close</button>
			{:else if threads.length}
				{@render key()}
				{#each threads.slice(0, 3) as t (t.id)}<button class="link" onclick={() => follow(t.id)}>{places.get(t.from.place_id)?.name} to {places.get(t.to.place_id)?.name}</button>{/each}
			{:else}
				{@render key()}
			{/if}
		</section>{/if}
	{:else if view === 'roll' && areas.length}
		{#await import('#lib/Roll.svelte') then { default: Roll }}<Roll code={roll} {places} {now} onroll={() => rollOn()} onshare={() => share(`${ROOT}#roll=${roll}`, roll.includes('~') ? 'Here is the place that fits us both.' : 'Roll with me. We get the same place.', 'plaza³')} />{/await}
	{:else if view === 'meet' && meet !== undefined && areas.length}
		{#await import('#lib/Meet.svelte') then { default: Meet }}<Meet code={meet} {places} {hoods} {now} {me} {locate} start={hoods.has(start) ? start : ''} {spare} {share} />{/await}
	{:else if view === 'draw' && drawn}
		{#await import('#lib/Draw.svelte') then { default: Draw }}<Draw trace={drawn} {places} {areas} {now} spot={hoods.has(close) ? { name: close, at: hoods.get(close)! } : null} {spare} onspare={drawn.live ? redraw : undefined} busy={dealing} back={drawn.place ? `${ROOT}?go=${drawn.place}${when}&try=${at.get('try')}${shared ? `#roll=${roll}` : ''}` : ROOT} onpick={(id) => goto(`${ROOT}?place=${id}`)} />{/await}
	{:else if view === 'hop' && hop !== undefined && areas.length}
		{#await import('#lib/Hop.svelte') then { default: Hop }}<Hop code={hop} {places} {now} {me} {finding} {locate} mood={wish.trim() ? null : moment} order={order ?? (faults.includes(NO_MOODS) ? [] : undefined)} {share} onkept={recall} />{/await}
	{:else if view === 'tell' && (left || !lost)}
		{#key `${first?.id} ${at.get('leave')}`}
			<!-- The form came with the page's data. A change of address that loaded nothing fetches it here. -->
			{#await data.Tell ?? import('#lib/Tell.svelte').then((m) => m.default) then Tell}<Tell {first} {areas} {places} was={was ? places.get(was)?.name : undefined} bind:draft none={storiesDone && !faults.includes(NO_NOTES) && around.every((s) => s.example)} {left} {kept} {now} storyHref={hrefOf} onback={back} {onleft} {onheld} out={approved.some((s) => s.id === left?.id)} />{:catch}<div class="empty lost"><div><h1 tabindex="-1" data-focus>There is no connection right now.</h1><p>This part of plaza³ loads when it is first opened.</p></div><a class="pill" href={ROOT}>Back to plaza³</a></div>{/await}
		{/key}
	{:else if view === 'plenty' && Plenty}
		<Plenty {Rows} cards={hand} {places} more={(p) => (hence ? [about(p)] : row(p, now))} onpick={revisit} onroll={() => surprise()} />
	{:else if view === 'card' && place && card}
		<!-- A translator puts its own words in place of ours, and those stay until the whole card is drawn again. -->
		{#key `${card.href} ${at.has('card')}`}
			<Card
				{place} text={card.text} label={spared?.says ?? (!card.story && because?.place === place.id ? because.says : card.label)} by={card.by} seed={card.story ?? card.id}
				how={spared?.count ?? (!card.story && count?.place === place.id ? count : undefined)} watch={!spared && !card.story && count?.place === place.id && drawn?.place === place.id ? `${card.href}&view=draw${shared ? `#roll=${roll}` : ''}` : undefined} onagain={(draw) => words?.afresh(places.values(), draw)}
				tint={!card.story && because?.place === place.id ? because.paint : undefined} rolled={!card.story && !spared} pocket={at.has('card') && (!looked || plans.some((p) => p.id === card.id))} {now} kept={planKept}
				other={!card.story && because?.place === place.id ? because.other : undefined}
				far={spared?.far ?? howFar(place)} {opens} onspare={nextDoor}
				reach={card.story || at.has('card') || shared ? undefined : close && (hoods.has(close) || (me && !away)) ? { says: `Anywhere in ${CITY.name}`, go: () => surprise('') } : hoods.has(start) ? { says: `Somewhere near ${the(start)}`, go: () => surprise(start) } : { says: 'Somewhere closer to me', go: () => surprise('me') }}
				prior={newest?.place === place.id ? passed.at(-1)?.name : undefined} onprior={() => revisit()}
				planned={plans.some((p) => p.id === card.id)} on={plans.find((p) => p.id === card.id)?.on} onpick={(on) => { const plan = plans.find((p) => p.id === card.id); if (plan) change(plan, { on }); }} got={plans.some((p) => p.id === card.id && +now - p.at < 5 * 60_000)} town={dealt.includes(place.id) ? '' : town()} back={card.story ? `${ROOT}?story=${card.story}` : ROOT} card={`${card.href}&card=1`} href={card.href} tail={shared ? `#roll=${roll}` : ''}
				onback={back} onplan={take} onfinish={() => finish(card.id)} again={shared ? 'Roll again' : undefined} onelse={card.story || shared ? undefined : swap} drew={newest?.place === place.id && !newest.href.endsWith(`=${at.get('try')}`) ? (trying(newest.href.split('try=')[1], place) ?? undefined) : undefined} onanother={() => (shared ? rollOn(1) : surprise())} onshare={() => share(card.href + (shared ? `#roll=${roll}` : ''), `${card.text} ${place.name}`, place.name)}
			/>
		{/key}
	{:else if place && !lost}
		{#key place.id}
			<!-- A place's page came with the data when the address asked for one. A change of address that loaded nothing fetches it here. -->
			{#await data.PlacePage ?? import('#lib/PlacePage.svelte').then((m) => m.default) then PlacePage}
			<PlacePage
				{place} {story} {chain} {before} {now}
				others={items(here.filter((s) => s.id !== story?.id && !after.includes(s)))}
				saved={saved.includes(place.id)} kept={savedKept}
				storyHref={hrefOf}
				onsave={() => toggle(place.id)}
				onshare={() => (story && place ? share(`${ROOT}?story=${story.id}`, `“${headline(story)}” ${place.name}`, place.name) : Promise.resolve(false))}
				ontry={() => goto(`${ROOT}?go=${place.id}&try=${pickTry(place, Math.random())}`)}
				onback={back}
			/>
			{:catch}<div class="empty lost"><div><h1 tabindex="-1" data-focus>There is no connection right now.</h1><p>This part of plaza³ loads when it is first opened.</p></div><a class="pill" href={ROOT}>Back to plaza³</a></div>
			{/await}
		{/key}
	{:else if view !== 'none' && !trouble.length}
		<div class="empty lost"><div><h1 tabindex="-1" data-focus>{at.get('story') || lost ? 'That note is not here.' : 'That place is not here.'}</h1>{#if at.get('story')}<p>It may have been taken down.</p>{/if}</div><div class="art"><Art drawing="globe" /></div><a class="pill" href={ROOT}>Back to plaza³</a></div>
	{/if}
</main>
{#if view === 'home' || view === 'saved' || view === 'near' || view === 'roll' || view === 'meet' || view === 'hop'}<footer><a class="link" href="/about">About</a><p>Places and hours from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p></footer>{/if}

{#snippet key()}
	<ul class="key">
		<li><i style:background="#6a5b8f"></i>Open, or hours not listed</li>
		<li><i style:background="#c3bad6"></i>{PALE}</li>
		{#if around.length}<li><i class="note"></i>{around.every((s) => s.example) ? 'Notes, all made-up examples' : around.some((s) => s.example) ? 'Notes, some made-up examples' : 'Notes'}</li>{/if}
		{#if threads.length}<li><i class="thread"></i>Joins two real notes</li>{/if}
	</ul>
{/snippet}

{#snippet failure()}
	{#if trouble.length}
		<div class="trouble" role="alert">
			{#each trouble as t (t)}<p>{t === NO_NOTES && view === 'map' && areas.length ? `Places are available. ${t}` : t}</p>{/each}
			<button class={['pill', { soft: areas.length }]} onclick={again}>Try again</button>
		</div>
	{/if}
{/snippet}

<style>
	.home, .saved, .near:is(main) { padding: 18px var(--edge) 40px; }
	.hero { display: grid; grid-template: 1fr auto / 1.15fr 1fr; gap: 22px 40px; }
	.hero > :global(.wish) { grid-area: 1 / 2 / 3; }
	.hero > .also { align-self: start; }
	.hello { display: grid; align-content: end; justify-items: start; gap: 22px; }
	/* Each sentence breaks at the same place, so the second reads as an answer to the first. */
	.hello h1 { font-size: clamp(52px, 6.4vw, 104px); line-height: 0.98; letter-spacing: -0.04em; }
	.hello h1 span { display: block; }
	.saved > h1, .near > h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.04em; margin-bottom: 30px; }
	.line, .quiet { text-wrap: pretty; }
	/* On a phone the list of cities opens under the whole sentence, from its left edge, and not from the middle of a line. */
	.line { position: relative; max-width: 25em; font-size: 21px; line-height: 1.3; }
	.also { display: grid; gap: 6px; }
	/* It stays in the page while it is empty, so that a screen reader hears it fill, and takes no room. */
	.also [role='status']:empty { margin-top: -6px; }
	.picks { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	/* Each way in is a name to press with a few quiet words under it, two to a row, so four of them read as a set and not as four sentences. */
	.ways { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; }
	.ways > span { display: grid; justify-items: start; align-content: start; }
	.ways .quiet { position: relative; margin-top: -9px; font-size: 15px; }
	.ways > .quiet { grid-column: 1 / -1; margin-top: 0; }
	/* A choice is a field: a fill of its own, with the question small above the answer. Nothing else on the page is drawn so, and a link is never mistaken for one. */
	.from { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; padding: 7px 34px 7px 12px; border-radius: var(--inner); background: var(--soft); color: var(--quiet); font-size: 15px; font-weight: 600; line-height: 19px; }
	.from:hover { background: var(--soft-hover); }
	/* The menu is as large as its field, so a press anywhere on the field opens it, and the ring goes round the whole of it. A menu cuts its words off at its padding, and a capital A leans past it, so the words start two pixels in. */
	.from select { appearance: none; field-sizing: content; justify-self: stretch; min-width: 0; max-width: calc(14em + 46px); margin: -26px -34px -7px -12px; padding: 26px 34px 7px 10px; text-indent: 2px; border: 0; border-radius: inherit; background: none; color: var(--ink); font-size: 17px; font-weight: 600; line-height: 22px; text-overflow: ellipsis; cursor: pointer; }
	/* The same mark as beside the city's name, smaller. */
	.from::after { content: ''; position: absolute; right: 14px; top: 50%; width: 7px; height: 7px; margin-top: -6px; border: solid var(--quiet); border-width: 0 2px 2px 0; rotate: 45deg; pointer-events: none; }
	/* Under Saved: a line and the list of cities beside it. */
	.other { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin-top: 28px; }
	.quiet { color: var(--quiet); }
	.quiet a { display: inline-block; padding: 10px 0; margin: -10px 0; }
	.intro + .quiet { margin-bottom: 18px; }
	.fits, .nothing { margin-bottom: 44px; }
	.fits > .quiet { margin: 8px 0 6px; }
	/* Four are two and two, so none sits in a row of its own. */
	.fits :global(ol) { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); column-gap: 32px; margin-bottom: 10px; }
	@media (min-width: 900px) { .fits :global(ol:has(> li:nth-child(3))) { grid-template-columns: repeat(3, 1fr); } .fits :global(ol:has(> li:nth-child(4):last-child)) { grid-template-columns: 1fr 1fr; } }
	@media (max-width: 899px) { .fits :global(ol:has(> li:nth-child(odd):last-child)) { grid-template-columns: 1fr; } }
	.going { margin-bottom: 20px; }
	:global([data-plan]) .home:not(:has(> .going, > .ask))::before { content: ''; display: block; height: 76px; margin-bottom: 20px; }
	.going a { display: block; padding: 14px 22px; border-radius: var(--box); background: var(--soft); text-decoration: none; overflow-wrap: anywhere; }
	.going b { margin-right: 10px; }
	.going span { color: var(--quiet); }
	.first { margin-bottom: 14px; }
	.gone { position: fixed; bottom: 20px; left: 50%; z-index: 5; translate: -50%; padding: 12px 22px; border-radius: 99px; background: var(--ink); color: #fff; font-weight: 700; white-space: nowrap; pointer-events: none; }
	.plans { margin-bottom: 40px; max-width: 620px; }
	.plans li { padding: 6px 0; }
	.plans li > a { display: grid; grid-template-columns: 50px 1fr; gap: 14px; align-items: start; padding: 6px 0; border-radius: 16px; text-decoration: none; overflow-wrap: anywhere; }
	.plans li > a :global(svg) { width: 50px; height: 50px; }
	.plans li > a span span { display: block; }
	.plans b { display: block; font-size: 21px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; text-wrap: balance; }
	.plans .where { margin-top: 4px; font-weight: 600; }
	.plans li > a:hover b { text-decoration: underline; text-underline-offset: 3px; }
	.plans .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 0 22px; margin: -6px 0 0 64px; color: var(--quiet); font-size: 15px; }
	.plans .link { color: var(--ink); }
	.row { display: flex; flex-wrap: wrap; gap: 10px; }
	.empty .row .pill { min-height: 48px; }
	.lit { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-weight: 600; }
	.lit a { padding: 11px 0; margin: -11px 0; }
	.lit i { flex: none; forced-color-adjust: none; width: 16px; height: 16px; border: 2.5px solid var(--ink); border-radius: 50%; }
	.key { display: grid; gap: 7px; font-size: 15px; font-weight: 550; line-height: 1.25; }
	.key li { display: grid; grid-template-columns: 22px 1fr; align-items: center; gap: 10px; }
	.key i { justify-self: center; width: 10px; height: 10px; border-radius: 50%; forced-color-adjust: none; }
	.key .note { width: 20px; height: 20px; background: linear-gradient(90deg, #ff6a45 50%, var(--pink) 50%); }
	.key .thread { width: 22px; height: 4px; border-radius: 9px; background: var(--ink); }
	.key + .link { margin-top: 6px; }
	/* The map stays light under a dark contrast theme, so its marks stay on white here too. */
	@media (forced-colors: active) { .key i { outline: 3px solid #fff; background-clip: padding-box; } }
	.strings { position: absolute; z-index: 2; left: 16px; bottom: 40px; width: min(320px, calc(100% - 32px)); max-height: calc(100% - 232px); overflow: auto; padding: 16px; border-radius: var(--inner); background: #fff; }
	.strings h2 { font-size: 24px; }
	.strings .link { display: flex; text-align: left; }
	.ask { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; margin-bottom: 28px; padding: 22px 26px; border-radius: var(--box); background: var(--pink); }
	.ask div { display: flex; flex-wrap: wrap; gap: 10px; }
	.ask .pill { min-height: 48px; }
	div.near { display: grid; gap: 16px; max-width: 620px; justify-items: start; }
	div.near > :global(*) { width: 100%; }
	div.near > .pill { width: fit-content; }
	/* All nine fit in one row on a wide screen. Narrower, they are five and four, so none is left alone. */
	nav { display: flex; flex-wrap: wrap; gap: 8px 6px; margin: 26px 0 36px; }
	@media (min-width: 900px) and (max-width: 1249px) { nav { max-width: 640px; } }
	nav a { display: inline-flex; align-items: center; min-height: 48px; padding: 12px 13px; border-radius: 99px; background: var(--soft); font-weight: 700; line-height: 1.2; text-decoration: none; white-space: nowrap; }
	nav a:is(:hover, :active) { background: var(--soft-hover); }
	/* The mood that is chosen has the ring every chosen thing has. Ink is for "Surprise me". */
	nav a[aria-current] { background: var(--soft-hover); box-shadow: inset 0 0 0 2.5px var(--ink); }
	.bare { padding: 18px var(--edge); font-weight: 600; }
	.bare a { display: inline-block; padding: 10px 0; }
	.blanks { display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 22px; }
	.blanks div { height: 440px; border-radius: var(--box); background: var(--soft); }
	.place .blanks, .tell .blanks, .map .blanks { padding: 18px var(--edge); }
	.home > .pill { display: flex; width: fit-content; margin: 12px auto 0; }
	.empty { display: grid; justify-items: start; align-content: space-between; gap: 24px; min-height: 260px; padding: 26px; border-radius: var(--box); background: var(--pink); }
	.empty:has(.art) { grid-template: 1fr auto / 1fr minmax(0, 400px); gap: 0 24px; }
	.empty .art { grid-area: 1 / 2 / 3; align-self: end; height: 220px; margin: -6px 0 -14px; }
	.empty p { max-width: 16em; text-wrap: balance; font-size: 30px; font-weight: 750; line-height: 1.06; letter-spacing: -0.025em; }
	.lost { margin: 18px var(--edge); }
	.lost h1 { max-width: 9em; font-size: 36px; }
	.lost h1 + p { margin-top: 12px; }
	.lost p { font-size: 21px; font-weight: 600; letter-spacing: 0; }
	.lost :global(.cities summary) { background: #fff; }
	.lost :global(.cities summary:hover) { background: var(--soft); }
	.home > h2 { margin: 36px 0 8px; }
	.home > h2 + :global(ul), .home > .empty { margin-top: 18px; }
	.trouble { display: grid; justify-items: start; gap: 12px; margin: 0 0 24px; font-weight: 600; }
	.place > .trouble, .tell > .trouble, .card:is(main) > .trouble { margin: 18px var(--edge); }
	.map > .trouble { position: absolute; z-index: 3; left: 16px; bottom: 40px; width: min(320px, calc(100% - 32px)); margin: 0; padding: 14px 16px; border-radius: var(--inner); background: #fff; }
	.map { position: relative; height: calc(100svh - 84px); min-height: 380px; }
	.find { position: absolute; z-index: 3; top: 16px; left: 16px; width: min(320px, calc(100% - 32px)); padding: 14px 16px 16px; border-radius: var(--inner); background: #fff; }
	/* The map moves both ends of an open string clear of the panel, and on a short screen there is no room for the search box as well. Map.svelte knows these numbers. */
	@media (max-width: 699px) and (max-height: 799px) { .map:has(.strings h2) .find { display: none; } }
	/* A phone held sideways has room for all of the key when it stands closer together. */
	@media (max-height: 479px) { .strings:not(:has(h2)) { bottom: 30px; max-height: calc(100% - 222px); padding: 10px 16px 4px; } .strings:not(:has(h2)) .key { gap: 3px; } .strings:not(:has(h2)) .key + .link { margin-top: 0; } }
	footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 24px; padding: 0 var(--edge) 28px; color: var(--quiet); }
	footer .link { color: var(--ink); }
	/* Tall enough for a finger, without moving the line. */
	footer p a { display: inline-block; padding: 11px 0; margin: -11px 0; }
	@media (max-width: 899px) { .hero { grid-template: none / minmax(0, 1fr); gap: 24px; } .hero > :global(.wish) { grid-area: auto; } .hero > .also { min-height: 0; } }
	/* Too narrow for the words, the button and the drawing side by side. */
	@media (max-width: 799px) {
		.empty:has(.art) { grid-template: none / minmax(0, 1fr); gap: 14px; }
		.empty .art { grid-area: auto; justify-self: stretch; height: 170px; margin: 0; }
	}
	@media (max-width: 1099px) { .blanks { grid-template-columns: 1fr 1fr; } .blanks div:first-child { grid-column: 1 / -1; } }
	@media (max-width: 599px) {
		.home { padding-top: 8px; }
		.find, .strings { width: calc(100% - 32px); }
		.hello { display: contents; }
		.hello h1 { font-size: clamp(36px, 11.4vw, 52px); }
		/* The choices fill the row between them, so it has no ragged end. A little less room in each keeps the three on one row. */
		.picks { gap: 6px; }
		.from { flex: 1 1 auto; padding: 7px 28px 7px 10px; }
		.from select { margin: -26px -28px -7px -10px; padding: 26px 28px 7px 8px; }
		.from::after { right: 11px; }
		.line { font-size: 17px; }
		.hero { gap: 14px; }
		.strings:not(:has(h2)) .link { font-size: 15px; }
		.ask { padding: 20px; }
		.ask h2 { font-size: 24px; }
		/* Somebody who has been here before knows what this is, and the main button matters more. The city can still be changed. */
		.home:has(> .ask) .line > span { display: none; }
		nav { flex-wrap: nowrap; margin: 14px calc(var(--edge) * -1); padding: 6px 36px 6px var(--edge); overflow-x: auto; scrollbar-width: none; mask: linear-gradient(90deg, #000 calc(100% - 36px), #0000); }
		/* Wide enough that one is cut off at the edge, which says that there are more. */
		nav a { flex: none; padding-inline: min(5.2vw, 22px); }
		.blanks { grid-template-columns: 1fr; }
		.blanks div { height: 350px; }
		.map { height: calc(100svh - 68px); }
	}
</style>
