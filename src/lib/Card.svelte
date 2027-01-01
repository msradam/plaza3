<script lang="ts">
	import { admits, fact } from './fact.ts';
	import { ROOT } from './city.ts';
	import { within, type Place } from './data.ts';
	import type { Run } from './how.ts';
	import { doors, hoursOf, dated } from './opening.ts';
	import Art from './Art.svelte';
	import Die from './Die.svelte';
	import { mentioned, THINGS } from './things.ts';
	import { about, directions, heads, look, sight, tally, way } from './ui.ts';

	type Props = {
		place: Place;
		/** What to try there. */
		text: string;
		/** What the words are, shown above them. */
		label: string;
		/** Whose words they are. */
		by: string;
		/** Gives the card the same paint and drawing as the cover it came from. */
		seed: string;
		/** The paint of the mood they asked for, instead. */
		tint?: string;
		/** True when chance picked it, so the cube is thrown. */
		rolled: boolean;
		/** True once it has been taken along: the words fill the screen, to be glanced at outside the door. */
		pocket: boolean;
		/** The city, when somebody was sent this card. Empty when it was dealt here. */
		town: string;
		/** How it was picked, in counts, when it was dealt here. `guess` is true when a mood had a part. `again` is what it takes to run the draw again, or why nobody can, and `draw` is the draw itself when anybody can. `time` is the walk and the stay, when they said how long they have. */
		how?: { says: string; guess: boolean; again?: string; draw?: Run; time?: string; budget?: { spare: number; walk: number | null; there: number; shut: boolean } };
		/** Where the same deal is shown on the map, step by step, while this page still has it. */
		watch?: string;
		/** Deals a draw again in this page and says what came out. */
		onagain: (draw: Run) => string | undefined;
		/** Another of our cities, when they named one. */
		other?: { name: string; href: string };
		/** How far it is from where deals start, and the walk when it is one. */
		far?: string;
		/** What its listed hours say of the later time it was dealt for. It stands where "Open now" would, and then nothing is said of a shut door, which is about now. */
		opens?: string;
		/** Deals again from nearer by, or from the whole city again. */
		reach?: { says: string; go: () => void };
		/** The place dealt before this one, to go back to. */
		prior?: string;
		onprior: () => void;
		planned: boolean;
		/** The time they picked for it, and what to do when they pick one. */
		on?: number;
		onpick: (at: number | undefined) => void;
		/** They took it along just now. A plan they come back to days later is not news. */
		got: boolean;
		/** False when this browser cannot remember it past this visit. */
		kept: boolean;
		now: Date;
		back: string;
		/** Where taking it along goes, and where it came from. */
		card: string;
		href: string;
		/** What follows the address when it is sent on: the roll it came from. */
		tail?: string;
		onback: (e: MouseEvent) => void;
		onplan: () => void;
		onfinish: () => void;
		onanother: () => void;
		/** Swaps what to try and keeps the place. Left out where the words are not ours to swap, or are shared with other phones. */
		onelse?: () => void;
		/** What the draw gave to try, when that has been swapped since. */
		drew?: string;
		/** Goes to the nearest open place, for when this door is shut, and says whether there was one. With `true` it only says. */
		onspare: (ask?: boolean) => Promise<boolean>;
		/** What the button for another card says, when it is not "Try another place". */
		again?: string;
		onshare: () => Promise<boolean>;
	};
	let { place, text, label, by, seed, tint, rolled, pocket, town, how, watch, onagain, other, far, opens, reach, prior, onprior, planned, on, onpick, got, kept, now, back, card, href, tail = '', onback, onplan, onfinish, onanother, onelse, drew, onspare, again = 'Try another place', onshare }: Props = $props();
	const { paint, drawing } = $derived(look(place.kind, seed, tint));
	const open = $derived(doors(place, now).open), hours = $derived(hoursOf(place, now));
	/** Where to look, when the sight close by is what this is about. */
	const spot = $derived(seed.startsWith('near-') ? way(place) : null);
	/** Which card's link is on the clipboard. */
	const link = $derived(`${place.id} ${text}`);
	let copied = $state('');
	/** What came out when the draw was dealt again here. */
	let redone = $state('');
	/** True while "Open on your phone" is open. The code that draws it is fetched the first time. */
	let phone = $state(false);
	/** How many places were left after each step of this deal, and the one drawn, as "How this was picked" says them. */
	/** What is known of a spare. "lone" once nothing close by is open and nobody has pressed, so the link is not offered. "asked" once they press, and "none" when nothing was open: then the link stays under their finger, with the answer beside it. */
	let spare = $state('');
	// Asked again when the places arrive, since the answer goes by them. Known too late, the link would go from under a finger. Then it stays, and answers when pressed.
	$effect(() => { within(700, onspare(true)).then((any) => { if (any === false) spare ||= 'lone'; }); });
	const counts = $derived(how?.says.match(/^(?:[\d,]+|One drawn)/gm) ?? []);
	/** What is good to know and decides nothing, as one small line. A happy hour or a late night is about today, so a card for a later time leaves that out. */
	// How old the hours are is a quieter thing than the hours. A warning for today, such as a holiday, is not, and stays with them.
	const age = $derived(opens ? '' : dated(place, now)), first = $derived(age && hours.endsWith(age) ? hours.slice(0, -age.length).trimEnd() : opens || hours);
	/** What decides comes first and alone: open or not, and until when. A warning about today stands under it, with how old the hours are. */
	const [main, ...warned] = $derived(first.split(/(?<=\.) (?=It’s a holiday|Holiday hours|Check before)/));
	/** The walk as minutes when there is one to count, and where that is from. A plan taken along was timed at the deal, so it keeps the distance alone. */
	const budget = $derived(pocket ? undefined : how?.budget), [apart = '', foot] = $derived((far ?? '').split(/, (?=about \d+ minutes? on foot$)/));
	const walk = $derived(budget ? (budget.walk ? `About ${budget.walk} minutes each way` : apart.endsWith(' on foot') ? '' : apart) : foot ? `A${foot.slice(1)}` : apart);
	/** Where the walk is from, unless the line above is all there is to say. */
	const from = $derived(walk === apart || apart.endsWith(' on foot') ? '' : apart);
	const more = $derived([!opens && fact(place, now), admits(place, heads(place))].filter(Boolean).map((says) => String(says).replace(/\.$/, '')).join('. '));
</script>

<div class={['card', { pocket }]} style:background={paint}>
	<div class="top">
		<a class="pill white" href={pocket ? href : back} onclick={onback}>Back</a>
		<!-- Only where the screen is wide enough to be a desk. The link is the one Share gives. A plan made here goes with it as its time alone, after the #, which no browser sends: the phone has the words already. -->
		<div class="phone js">
			<button class="pill white" aria-expanded={phone} onclick={() => (phone = !phone)}>Open on your phone</button>
			{#if phone}{#await import('./Qr.svelte') then { default: Qr }}<Qr text={new URL(href, location.href).href + (planned ? `#plan=${on ? Math.round(on / 60_000).toString(36) : ''}` : tail)} onshut={() => (phone = false)} />{:catch}<!-- Share is right beside it. -->{/await}{/if}
		</div>
		<button class="pill white js" onclick={async () => { const it = link; copied = (await onshare()) ? it : ''; }}>{copied === link ? 'Link copied' : 'Share'}</button>
	</div>
	<div class="say">
		<div class="why">
			{#if rolled && !pocket}{#key `${seed} ${place.id}`}<Die />{/key}{/if}
			<p class="plan" id="why" dir="auto">{pocket ? `${got ? 'Got it. ' : ''}Your little plan` : label}{#if other && !pocket}<a class="pill white other" data-sveltekit-reload href={other.href}>Go to {other.name}</a>{/if}</p>
		</div>
		<!-- What we could not find is said before the heading, which is where a screen reader starts. -->
		<h1 tabindex="-1" data-focus dir="auto" aria-describedby="why" class={{ mid: text.length > 45, long: text.length > 70 }}>{text}</h1>
		<div class="by">{#if pocket || !label.endsWith('plaza³')}<p>{by}</p>{/if}{#if spot}<p class="spot">{spot.says} <a href={spot.href} target="_blank" rel="noopener">See where</a></p>{:else}{#await sight(place) then got}{#if got?.found}<got.Nearby {...got.found} />{/if}{:catch}<!-- Something nice to have. The rest does not wait for it. -->{/await}{/if}</div>
		<div class="art"><Art {drawing} /></div>
	</div>
	<div class="step">
		<h2><a href="{ROOT}?place={place.id}">{place.name}</a></h2>
		<p>{[about(place), town].filter(Boolean).join(', ')}</p>
		<!-- What somebody checks before they go, a row each, so the eye finds one without reading the rest. The hours decide, so they alone are in heavy ink. -->
		<dl class="facts">
			<div class="open">
				<dt>Hours</dt>
				<dd>
					<b>{main.replace(/\.$/, '')}</b>
					{#if warned.length || first !== (opens || hours)}<small>{warned.join(' ')} <span class="aside">{first !== (opens || hours) ? age : ''}</span></small>{/if}
					{#if spare !== 'lone' && !opens}<button class="link door js" onclick={async () => { spare = 'asked'; if (!(await onspare())) spare = 'none'; }}>If the door is shut</button>{/if}
					<span role="status">{#if spare === 'none'}Nothing close by is open now.{/if}</span>
				</dd>
			</div>
			{#if walk}<div><dt>{walk.includes(' minute') ? 'Walk' : 'Distance'}</dt><dd>{walk}{#if from}<small>{from}</small>{/if}</dd></div>{/if}
			<!-- True at the minute of the deal, so a plan taken along does not carry it. -->
			{#if budget}<div><dt>Stay</dt><dd>{budget.there} minutes{#if budget.shut}<small>It closes before your {budget.spare} minutes are up.</small>{:else if budget.walk === null}<small>No walk is counted here.</small>{/if}</dd></div>{/if}
			{#if place.street}<div><dt>Address</dt><dd>{place.street}</dd></div>{/if}
		</dl>
		{#if more}<p class="more">{more}</p>{/if}
		{#if place.has}<p class="told">{mentioned(place, place.has.filter((k) => THINGS[k]?.try === text))}</p>{/if}
		{#if pocket}
			<a class={['pill', { soft: open === false }]} href={directions(place)} target="_blank" rel="noopener" onclick={() => { if (!planned) onplan(); }}>Get directions</a>
			{#if planned}{#await import('./When.svelte') then { default: When }}<When {place} text={seed.includes('@') ? text : 'Something from a note on plaza³'} seed={seed.split('@')[0]} link={new URL(href, location.href).href} {now} {on} {onpick} />{:catch}<!-- The plan is fine without a time. -->{/await}{/if}
			<a class="pill soft" href={ROOT}>Back to plaza³</a>
			<div class="saved" role="status">{#if planned}<p class="quiet">{kept ? 'Saved on this device.' : 'This browser cannot keep the plan after you leave.'}</p>{/if}</div>
			{#if planned}<button class="link" onclick={onfinish}>Remove this plan</button>{/if}
		{:else}
			<a class="pill take" href={card} onclick={onplan}>Take this with me</a>
			<div class="two">
				<a class="pill soft" href={directions(place)} target="_blank" rel="noopener">Get directions</a>
				<button class="pill soft js" onclick={onanother}>{again}</button>
			</div>
			{#if onelse}<button class="link reach js" onclick={onelse}>Something else to try here</button>{/if}
			{#if reach}<button class="link reach js" onclick={reach.go}>{reach.says}</button>{/if}
			{#if prior}<button class="link prior" onclick={onprior}>Back to {prior}</button>{/if}
			{#if how}
				<details>
					<!-- The counts run down in the place of the words, once the line is on the screen. Then the words are back. A screen reader hears only the words. Nearly all of it counts as seen, since a page can stop a part of a pixel short. -->
					<summary>
						<span class="count" style:--n={counts.length} {@attach (line) => { const seen = new IntersectionObserver(([e]) => e.isIntersecting && line.classList.add('go'), { threshold: 0.9 }); seen.observe(line); return () => seen.disconnect(); }}>
							<span>How this was picked</span>{#each counts as n, i (i)}<i aria-hidden="true" style:--i={i}>{n}{n === 'One drawn' ? '' : n === '1' ? ' place' : ' places'}</i>{/each}
						</span>
					</summary>
					<!-- The line breaks stay in the text, for whoever copies it. A grid does not draw them. -->
					<p class="steps">{#each tally(how.says) as [n, rest], i (i)}{i ? '\n' : ''}<b>{n}</b><span>{rest}</span>{/each}</p>
					{#if watch}<a class="link" href={watch}>Watch it on the map</a>{/if}
					<!-- The draw still gives the same place. What it gave to try is said, since that is no longer on the card. -->
					{#if how.again}<div class="again">{how.again}{#if drew && how.again.startsWith('Anybody')}{`\nWhat to try was swapped afterwards. The draw gave “${drew}”`}{/if}</div>{/if}
					<!-- The proof without a copy of the code: the same seed, minute and start are dealt again in this page, and it says what came out. -->
					{#if how.draw}<button class="link js" onclick={() => (redone = onagain(how.draw!) ?? '')}>Deal it again here</button><div role="status">{redone}</div>{/if}
					{#if how.guess}<p>The mood is a guess. A small model we trained read reviews up to 2021, once. <a href="/about#guess">How we guess</a></p>{/if}
				</details>
			{/if}
		{/if}
	</div>
</div>

<style>
	.card { display: grid; grid-template-columns: 1.25fr 1fr; grid-template-rows: auto 1fr; gap: 20px 24px; min-height: min(720px, calc(100svh - 130px)); margin: 18px var(--edge) 48px; padding: 24px; border-radius: var(--box); }
	.say { display: grid; grid-template-rows: auto auto auto minmax(220px, 1fr); min-width: 0; }
	.top { grid-column: 1 / -1; display: flex; justify-content: space-between; }
	.phone { position: relative; margin: 0 8px 0 auto; }
	.why { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.plan { margin: 6px 4px; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
	h1 { margin: 8px 4px 0; font-size: clamp(44px, 5.4vw, 80px); line-height: 0.98; letter-spacing: -0.04em; text-wrap: balance; }
	h1.mid { font-size: clamp(36px, 4.5vw, 66px); line-height: 1; }
	h1.long { font-size: clamp(32px, 3.6vw, 52px); line-height: 1.04; }
	.by { margin: 14px 4px 0; font-weight: 600; }
	.by p + .spot { margin-top: 10px; }
	.spot { line-height: 1.35; overflow-wrap: anywhere; }
	.spot a { color: inherit; white-space: nowrap; }
	.art { position: relative; }
	.art :global(svg) { position: absolute; inset: 0; }
	.plan, .step p, .spot { text-wrap: pretty; }
	.step { align-self: end; padding: 24px; border-radius: var(--inner); background: #fff; }
	/* It grows when they pick a time, and what they are about to press stays where it is. */
	.pocket .step { align-self: start; }
	h2 { margin-bottom: 6px; }
	/* Tall enough for a finger, without moving the name. */
	h2 a { display: inline-block; padding: 7px 0; margin: -7px 0; text-decoration-thickness: 2px; text-underline-offset: 4px; }
	.step .pill { width: 100%; margin-top: 10px; }
	h2 ~ a.pill:first-of-type { margin-top: 20px; }
	/* The last card may have had "Try another place" right here, under a finger that is still tapping. */
	.take { animation: settle 1s; }
	@keyframes settle { from, to { pointer-events: none; } }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	.two .pill { padding: 12px; }
	@media (scripting: none) { .two { grid-template-columns: 1fr; } }
	.prior, .reach { margin-top: 6px; text-align: start; overflow-wrap: anywhere; }
	/* Two links side by side read as one without room between them. */
	.reach { margin-inline-end: 20px; }
	.other { display: flex; width: fit-content; margin: 8px 0 6px; }
	/* Tall enough for a finger, without moving the line. */
	.door { display: block; min-height: 0; padding: 11px 0; margin: -7px 0 -11px; }
	/* Three levels under the name: the line that says whether it is open, then where and what it is, then small print. */
	.step > p { color: var(--quiet); }
	.facts { display: grid; gap: 10px; margin: 14px 0 0; }
	.facts > div { display: grid; grid-template-columns: 4em minmax(0, 1fr); gap: 10px; align-items: baseline; }
	dt, dd small { color: var(--quiet); font-size: 15px; }
	dt { font-weight: 600; }
	dd { margin: 0; overflow-wrap: anywhere; text-wrap: pretty; }
	dd small { display: block; text-wrap: balance; }
	dd b { font-weight: 600; }
	.more, .told, details > :not(summary) { font-size: 15px; }
	.more, .told { margin-top: 8px; }
	.more + .told { margin-top: 2px; }
	details { margin-top: 12px; color: var(--quiet); }
	.saved p { margin-top: 16px; }
	summary, details .link, details [role='status'] { color: var(--ink); }
	details [role='status'] { font-weight: 600; }
	/* The numbers run down a column of their own, so the eye can follow them getting smaller. */
	.steps { display: grid; grid-template-columns: max-content 1fr; gap: 2px 8px; }
	.steps b { color: var(--ink); font-weight: 600; text-align: end; font-variant-numeric: tabular-nums; }
	summary { display: flex; align-items: center; width: fit-content; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	.again { white-space: pre-line; }
	/* The words and every count share one place, so nothing moves when they change. */
	.count { display: grid; }
	.count > * { grid-area: 1 / 1; }
	.count i { font-style: normal; opacity: 0; }
	details p + p, .again { margin-top: 8px; }
	.quiet { margin-top: 4px; color: var(--quiet); }
	@media (max-width: 899px) {
		.phone { display: none; }
		.card { grid-template: auto 1fr auto / minmax(0, 1fr); gap: 0; }
		.say { grid-template-rows: auto auto auto minmax(150px, 1fr); }
		.why { margin-top: 18px; }
	}
	@media (max-width: 599px) {
		.card { min-height: 100svh; margin: 0; padding: 16px 12px 12px; border-radius: 0; grid-template-rows: auto 1fr auto; }
		/* "Try another place" stays on the screen under a long line. */
		.say { grid-template-rows: auto auto auto minmax(84px, 1fr); }
		.step { padding: 20px; }
		/* Each is a row of its own here, so nothing more is put between them. */
		.prior, .reach { margin-top: 0; }
		.reach + .reach, .reach + .prior { margin-top: -6px; }
		h1 { margin-top: 14px; font-size: clamp(36px, 12.4vw, 56px); }
	}
	@media (prefers-reduced-motion: no-preference) {
		/* Each count has its turn within one second, and waits for the line to be seen. */
		.count > * { animation: wait 1s paused; }
		.count i { animation: turn calc(1s / var(--n)) calc(var(--i) * 1s / var(--n)) paused; }
		.count:global(.go) > * { animation-play-state: running; }
		@keyframes wait { from, to { opacity: 0; } }
		@keyframes turn { from, to { opacity: 1; } }
		.card { animation: up 220ms cubic-bezier(0.2, 0.8, 0.2, 1); }
		.pocket { animation: tuck 420ms cubic-bezier(0.2, 0.8, 0.2, 1); }
		/* Folded along the top, then opened flat, like something from a pocket. */
		@keyframes tuck { from { transform: perspective(1400px) rotateX(-46deg) scale(0.84); transform-origin: top; } to { transform: perspective(1400px); transform-origin: top; } }
		@keyframes up { from { opacity: 0; transform: translateY(14px); } }
	}
</style>
