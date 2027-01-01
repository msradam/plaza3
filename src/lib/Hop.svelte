<script lang="ts" module>
	import type { Eight } from './moments.ts';
	/** A hop that went by more than its code, by that code: where somebody was and what this device had been dealt by then, and the mood they chose with the places in the order they suit it. All of it stays in this page and is in no link, so such a hop lasts as long as the page does. */
	let stood: { code: string; from?: [number, number]; seen?: string[]; mood: Eight | null; order?: string[] } | undefined;
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { CITY, cityAt, ROOT } from './city.ts';
	import type { Place } from './data.ts';
	import { again, also, BETWEEN, fresh, hop, route, STAY } from './hop.ts';
	import { FRESH, hood, onFoot, over, readRoll } from './how.ts';
	import { check, cityTime, clock, doors } from './opening.ts';
	import { trying } from './tries.ts';
	import { about, feet, keepDealt, keepPlans, loadDealt, loadPlans, look, tally, the, type Pair } from './ui.ts';
	import Art from './Art.svelte';
	import Die from './Die.svelte';

	type Props = {
		/** What follows "#hop=" in the address, which no browser sends anywhere: a whole code deals its hop, and a start alone asks for a fresh one from there. */
		code: string;
		places: Map<string, Place>;
		now: Date;
		/** Where the visitor is, when the page knows, and how asking the device went. */
		me: [number, number] | null;
		finding: string;
		locate: () => unknown;
		/** The mood chosen on the page, if one is, and the places in the order they suit it, once that is known. Every stop is dealt by them. */
		mood: Eight | null;
		order?: string[];
		/** True when the link went on the clipboard. */
		share: (path: string, text: string, title: string) => Promise<boolean>;
		/** Plans and dealt places were written on this device, so the page reads them again. */
		onkept: () => void;
	};
	let { code, places, now, me, finding, locate, mood, order, share, onkept }: Props = $props();
	const list = $derived([...places.values()]);
	const draw = $derived(readRoll(code));
	/** The start alone, when that is all the address has. */
	const bare = $derived.by(() => { try { return draw ? null : decodeURIComponent(code); } catch { return null; } });
	const known = (start: string) => !start || hood(list, start).length > 0;
	/** What this page knows of the hop beyond its code. With a mood chosen, only a hop this page dealt by that mood is shown. */
	const more = $derived(stood?.code === code && stood.mood === mood ? stood : undefined);
	const own = $derived(draw?.start === 'me' ? more : undefined);
	/** Null when the code deals nothing here. It does not go by the clock, so the hop stays as it is while somebody reads it. */
	const stops = $derived(draw && (more || (!mood && draw.start !== 'me' && known(draw.start))) ? hop(list, { ...draw, start: own ? '' : draw.start }, more) : null);
	/** What had a part in the hop that is in no code. With any of it nobody else can deal the hop, so there is no link to send. */
	const by = $derived(stops?.length ? also(list, stops, { ...draw!, start: own ? '' : draw!.start }, more) : []);
	/** Where a hop from "where I am" would start, or null when the device has not said or it is in another city. */
	const here = $derived(me && cityAt(me) === CITY ? me : null);
	const stage = $derived(stops ? (over(draw!, +now) ? 'over' : stops.length ? 'ready' : 'shut') : draw ? (draw.start === 'me' || mood ? 'wait' : 'broken') : bare === 'me' ? (here ? 'wait' : finding === 'looking' ? 'looking' : me ? 'away' : 'where') : bare !== null && known(bare) ? 'wait' : 'broken');
	const at = (minute: number) => clock(cityTime(new Date(minute * 60_000)).minute);
	const walk = (far: number) => { const says = onFoot(far) || feet(far); return says[0].toUpperCase() + says.slice(1); };
	const spots = $derived((stops ?? []).map((s) => s.found.place));
	/** The map lays a string between the two places of a pair of notes, and reads only where those are. A leg is given to it as such a pair. No note is made up or shown. */
	const legs = $derived(spots.slice(1).map((p, i) => ({ id: p.id, from: { place_id: spots[i].id }, to: { place_id: p.id } }) as Pair));
	let copied = $state(''), took = $state.raw<{ code: string; kept: boolean } | null>(null);

	/** Deals a fresh hop and puts its code in the address, in the place of what was there. What it deals counts as dealt on this device, so the next one goes elsewhere. */
	function roll(start: string, from?: [number, number]) {
		const seen = loadDealt(), got = fresh(list, start, { from, seen, mood, order }), ids = got.stops.map((s) => s.found.place.id);
		if (from || mood) stood = { code: got.code, mood, order, ...(from && { from, seen }) };
		keepDealt([...seen.filter((id) => !ids.includes(id)), ...ids].slice(-3000));
		onkept();
		location.replace(`#hop=${got.code}`);
	}
	// A start alone is rolled from as soon as it can be. A hop from where somebody was, opened on a page that never knew where, starts over from where this one is. So does any hop opened with a mood chosen that this page did not deal by it.
	$effect(() => {
		// A hop by a mood waits for the places in the order they suit it.
		if (stage !== 'wait' || (mood && !order)) return;
		if (draw) return void location.replace(`#hop=${encodeURIComponent(draw.start)}`);
		const go = () => untrack(() => roll(bare!, bare === 'me' ? here! : undefined));
		// The page hears of a pressed link before the browser has followed it, and an address set in between would be lost under the link's own. So the roll waits for the browser.
		if (location.hash === `#hop=${code}`) return go();
		addEventListener('hashchange', go, { once: true });
		return () => removeEventListener('hashchange', go);
	});
	/** Each stop becomes a plan, where the plans of single cards are kept. Each has the code of the hop and the minute of its stop, so that Saved shows them as one hop, in its order. */
	function take() {
		const at = Date.now(), mine = stops!.map(({ found: { place, name }, minute }) => ({ id: `${name}@${place.id}`, place: place.id, text: trying(name, place)!, at, hop: code, minute, where: { name: place.name, street: place.street, area: place.area, hours: place.hours, at: place.at } }));
		took = { code, kept: keepPlans([...loadPlans().filter((p) => !mine.some((m) => m.id === p.id)), ...mine]) };
		onkept();
	}
	const focus = (h: HTMLElement) => { if (document.activeElement === document.body) h.focus(); };
	/** What a page with no hop on it says: a heading, and a line under it. */
	const said = $derived(({
		looking: ['Looking for you.', ''],
		where: ['Where from?', 'A hop from where you are needs your location. It stays on this device and is in no link.'],
		away: [`You are not in ${CITY.name}.`, 'A hop from where you are would not be a short walk. It can start from the whole city.'],
		broken: ['This hop link is not whole.', 'A part of it went missing on the way.'],
		over: ['This hop is over.', `It was rolled at ${draw ? at(draw.minute) : ''}, and a hop is good for ${FRESH} minutes, since places close. Plans you took from it are still under Saved.`],
		shut: ['Nothing is open long enough for a hop right now.', `It’s ${clock(cityTime(now).minute)} in ${CITY.name}.`]
	} as Record<string, string[]>)[stage] ?? []);
</script>

{#if stage === 'ready' && draw && stops}
	<div class="hop">
		<div>
			<div class="why">{#key code}<Die />{/key}<p class="plan">A hop from {own ? 'where you are' : draw.start ? the(draw.start) : `all of ${CITY.name}`}, rolled at {at(draw.minute)}</p></div>
			<h1 tabindex="-1" data-focus {@attach focus}>{['One place this time.', 'Two places in a row.', 'Three places in a row.'][stops.length - 1]}</h1>
			<p class="lead">{stops.length > 1 ? 'Each is a short walk from the last, with a little thing to try.' : 'No second stop fits right now, so this hop is one card.'}</p>
		</div>
		<ol aria-live="polite">
			{#each stops as { found: { place, name }, minute, far } (place.id)}
				<li>
					{#if far !== undefined}<p class="walk">{walk(far)}</p>{/if}
					<a href="{ROOT}?go={place.id}&try={name}">
						<Art disc={look(place.kind, place.id).paint} kind={place.kind} />
						<span>
							<!-- What there is to try comes first, as it does on the card. -->
							<b>{trying(name, place)}</b>
							<span class="where">{place.name}<span class="sr">.</span></span>
							<span class="quiet">{[about(place), place.street].filter(Boolean).join('. ')}</span>
							<span class="quiet">Around {at(minute)}. {doors(place, new Date(minute * 60_000)).says}</span>
						</span>
					</a>
				</li>
			{/each}
		</ol>
		<div class="row">
			{#if stops.length > 1}<button class="pill" onclick={take}>Take this hop with me</button><a class="pill soft" href={route(spots.map((p) => p.at))} target="_blank" rel="noopener">Walk it</a>{:else}<a class="pill" href="{ROOT}?go={spots[0].id}&try={stops[0].found.name}">Open this card</a>{/if}
			<button class="pill soft" onclick={() => roll(own ? 'me' : draw.start, own?.from)}>Roll again</button>
			{#if !by.length}<button class="pill soft" onclick={async () => { const it = code; copied = (await share(`${ROOT}#hop=${it}`, `A hop of ${stops.length === 1 ? 'one place' : `${stops.length} places`}. Open it and you get the same.`, 'plaza³')) ? it : ''; }}>{copied === code ? 'Link copied' : 'Share'}</button>{/if}
		</div>
		<div role="status">{#if took?.code === code}<p>{took.kept ? `Got it. Your hop of ${stops.length} is saved on this device.` : 'This browser cannot keep plans after you leave.'} <a href="{ROOT}?view=saved">See {took.kept ? 'it' : 'them'}</a></p>{/if}</div>
		<!-- Right under the buttons, where "Share" is or would be: how long the link holds, or why there is none. What to check before going is said here too, since it changes what somebody does. How the rest works is under "How this was picked". -->
		<p class="note">{by.includes('the mood you chose') ? `This hop went by ${own ? 'where you are and ' : ''}the mood you chose, so there is no link to send.` : own ? 'This hop went by where you are, which is in no link, so there is none to send.' : `The link is good until ${at(draw.minute + FRESH)}, and everybody who opens it gets the same hop.`}{stops.some((s) => doors(s.found.place, new Date(s.minute * 60_000)).guess) ? ` ${check(new Date(draw.minute * 60_000))}` : ''}</p>
		{#if stops.length > 1}
			<!-- The map is asked for by name, as the page's own map is, so the first page carries nothing more for it. -->
			<div class="map">{#await import('./Map.svelte') then { default: Small }}<Small places={new Map(spots.map((p) => [p.id, p]))} stories={[]} focus={spots} show={spots.map((p) => p.at)} pairs={legs} />{:catch}<!-- Every stop is in the list beside it. -->{/await}</div>
		{/if}
		<details class="how">
			<summary>How this was picked</summary>
			{#if stops.length > 1}<p>Times are a guess: {STAY} minutes at each stop and about {BETWEEN} to get to the next. Each walk is half a mile or less in a straight line, not a route.</p>{/if}
			<!-- The line breaks stay in the text, for whoever copies it. A grid does not draw them. -->
			{#each stops as s, i (s.found.place.id)}<p class="steps count"><b class="stop">Stop {i + 1}, {s.found.place.name}</b>{#each tally(s.says) as [n, rest], j (j)}{'\n'}<b>{n}</b><span>{rest}</span>{/each}</p>{/each}
			<p class="steps">{again(list, stops, { ...draw, start: own ? '' : draw.start }, more, by)}</p>
			{#if !by.includes('the mood you chose') && !own}<p>What follows the # stays in the browser, so plaza³ never sees it.</p>{/if}
		</details>
		<a class="link" href={ROOT}>Back to plaza³</a>
	</div>
{:else if stage !== 'wait'}
	<!-- The box an empty page has, since each of these is a question or a way out. -->
	<div class="hop ask">
		<div>
			<h1 tabindex="-1" data-focus {@attach focus}>{said[0]}</h1>
			<p class="lead">{said[1]}</p>
		</div>
		<div class="row">
			{#if stage === 'where'}<button class="pill" onclick={locate}>Use my location</button>{/if}
			{#if stage === 'over' && draw}<button class="pill" onclick={() => roll(own ? 'me' : draw.start, own?.from)}>Roll a fresh hop</button>
			{:else if stage !== 'looking' && stage !== 'shut'}<a class={['pill', { soft: stage === 'where' }]} href="#hop=">Start from all of {CITY.name}</a>{/if}
		</div>
		<a class="link" href={ROOT}>Back to plaza³</a>
	</div>
{/if}

<style>
	.hop { display: grid; grid-template-columns: 1.15fr 1fr; justify-items: start; align-items: start; gap: 18px 40px; margin: 18px var(--edge) 48px; }
	.hop > * { grid-column: 1; }
	/* Kept for what it may say, without a row of its own until then. */
	.hop > [role='status']:empty { margin-bottom: -18px; }
	.ask { grid-template-columns: 1fr; align-content: space-between; min-height: 320px; padding: 26px; border-radius: var(--box); background: var(--pink); }
	.why { display: flex; align-items: center; gap: 10px; }
	.plan { font-weight: 700; line-height: 1.25; }
	h1 { max-width: 11em; margin-top: 8px; font-size: clamp(36px, 4.4vw, 60px); }
	p { max-width: 34em; text-wrap: pretty; }
	.lead { margin-top: 14px; font-size: 21px; font-weight: 600; line-height: 1.3; }
	ol { display: grid; gap: 4px; width: 100%; max-width: 34em; margin: 0; padding: 0; list-style: none; }
	/* A stop is a row as every list has them, on a fill of its own so that three read as three. */
	li a { display: grid; grid-template-columns: 50px 1fr; gap: 14px; align-items: start; padding: 14px 16px; border-radius: var(--inner); background: var(--soft); text-decoration: none; overflow-wrap: anywhere; }
	li a:hover { background: var(--soft-hover); }
	li a :global(svg) { width: 50px; height: 50px; }
	span > span { display: block; }
	b { display: block; font-size: 21px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; text-wrap: balance; }
	.where { margin-top: 4px; font-weight: 600; }
	/* The walk stands between two stops, on the line that joins them. */
	.walk { margin: 0 0 4px 40px; padding: 6px 0 6px 18px; border-left: 2.5px solid var(--ink); font-size: 15px; font-weight: 600; }
	.quiet, .note { color: var(--quiet); }
	.note { margin-top: -8px; font-size: 15px; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
	[role='status'] p { font-weight: 600; }
	/* It stays in the page while it is empty, so that a screen reader hears it fill, and takes no room. */
	[role='status']:empty { margin-top: -18px; }
	.map { grid-area: 1 / 2 / span 7; justify-self: stretch; position: sticky; top: 18px; height: min(560px, calc(100svh - 150px)); border-radius: var(--box); overflow: hidden; }
	summary { display: flex; align-items: center; width: fit-content; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	/* Small print, as on a card: how it works is there for whoever asks. */
	.how { color: var(--quiet); }
	.how summary { color: var(--ink); }
	.how p { margin-top: 12px; font-size: 15px; }
	.steps { white-space: pre-line; }
	/* The name of a stop, then its counts in a column of their own, so they can be followed getting smaller. */
	.count { display: grid; grid-template-columns: max-content 1fr; gap: 2px 8px; white-space: normal; }
	.count span { display: inline; }
	.count b { display: block; color: var(--ink); font-size: 15px; font-weight: 600; letter-spacing: 0; line-height: inherit; text-align: end; text-wrap: wrap; font-variant-numeric: tabular-nums; }
	.count .stop { grid-column: 1 / -1; text-align: start; }
	@media (max-width: 899px) {
		.hop { grid-template-columns: minmax(0, 1fr); }
		.map { grid-area: auto; position: static; height: 260px; }
	}
	@media (max-width: 599px) { .hop { margin: 8px var(--edge) 32px; } .ask { padding: 20px; } .lead { font-size: 17px; }
		/* The main button has a row to itself, and the others share the next in equal parts. */
		.row { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); width: 100%; }
		.row .pill { padding-inline: 10px; }
		.row .pill:first-child { grid-column: 1 / -1; }
	}
</style>
