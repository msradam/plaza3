<script lang="ts">
	// Fetched when somebody asks to see a deal on the map, since the first page has no use for it.
	import { tick } from 'svelte';
	import { CITY } from './city.ts';
	import type { Area, Place } from './data.ts';
	import type { Trace } from './how.ts';
	import MapView from './MapView.svelte';
	import { SPARES } from './ui.ts';

	type Props = {
		/** The deal's own record: its counts a line at a time, and the step that left each place out. Nothing here is worked out a second time. */
		trace: Trace;
		places: Map<string, Place>;
		areas: Area[];
		now: Date;
		/** Where the deal started from, when it started somewhere. */
		spot: { name: string; at: [number, number] } | null;
		/** The minutes they said they have, and 0 for all day. */
		spare: number;
		/** Deals the same draw again with other minutes. Left out when this draw cannot be dealt again in this page. */
		onspare?: (minutes: number) => void;
		busy?: boolean;
		/** The card this deal gave, or the front page when it gave none. */
		back: string;
		onpick?: (id: string) => void;
	};
	let { trace, places, areas, now, spot, spare, onspare, busy = false, back, onpick }: Props = $props();

	const place = $derived(places.get(trace.place));
	/** The last stop: the draw itself, or the step that left nothing when nothing was found. */
	const end = $derived(place ? trace.steps : trace.steps - 1);
	let at = $state(0), playing = $state(false), panel = $state<HTMLElement>();
	let timer: ReturnType<typeof setInterval> | undefined;
	const rest = () => { clearInterval(timer); playing = false; };
	function play() {
		rest();
		at = 0;
		playing = true;
		timer = setInterval(() => { if (at >= end) rest(); else at++; }, 1300);
	}
	// A new deal plays once from the start. Somebody who asked for less motion gets it finished, with every line there to step through.
	$effect(() => {
		void trace;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) at = end; else play();
		return rest;
	});
	const go = (to: number) => { rest(); at = Math.max(0, Math.min(end, to)); };

	const done = $derived(at >= end);
	/** Each line as its number and the rest. At the end the lines that are no step of their own come too. */
	const shown = $derived(trace.lines.slice(0, done ? undefined : at + 1).map((line) => /^([\d,]+|One)( .*)$/.exec(line)?.slice(1) ?? ['', line]));
	/** The places a step has not left out yet. */
	const left = $derived([...places.values()].filter((p) => !((trace.out.get(p.id) ?? Infinity) <= at)));
	// Once few enough are left to tell apart, the map goes to them. Before that it stays on the city.
	const show = $derived(done && place ? [place.at] : at > 0 && left.length > 0 && left.length <= 400 ? left.map((p) => p.at) : null);
	const span = (n: number) => (n === 60 ? 'an hour' : n ? `${n} minutes` : 'all day');
	// The newest line stays in sight when the list is longer than its box, and the box ends on a whole row: it is made just short enough that no row is cut in half at its top.
	function fit() {
		const list = panel?.querySelector('ol');
		if (!list) return;
		list.style.maxHeight = '';
		const over = list.scrollHeight - list.clientHeight, first = over > 0 && [...list.children].find((row) => (row as HTMLElement).offsetTop - list.offsetTop >= over);
		if (first) list.style.maxHeight = `${list.scrollHeight - ((first as HTMLElement).offsetTop - list.offsetTop)}px`;
		list.scrollTop = list.scrollHeight;
	}
	$effect(() => { void shown.length; tick().then(fit); });
</script>

<svelte:window onresize={fit} />

<div class="stage">
	<MapView {places} {areas} stories={[]} {now} out={trace.out} step={at} {show} aim="draw {trace.place} {at}" lit={done && place ? [place.id] : []} glow="#ff6a45" {spot} bare {panel} {onpick} />
	<section class="panel" aria-labelledby="draw" bind:this={panel}>
		<h1 id="draw" tabindex="-1" data-focus {@attach (h) => { if (document.activeElement === document.body) h.focus(); }}>{place ? 'How this was picked' : 'Where the places went'}</h1>
		<p class="quiet">Every dot is a place in {CITY.name}. Each line is one thing the deal looked at.</p>
		<ol>
			{#each shown as [n, words], i (i)}<li aria-current={i === shown.length - 1 ? 'step' : undefined}><b>{n}</b><span>{words}</span></li>{/each}
		</ol>
		<!-- Said once a step has settled, and not while the list is still growing by itself. -->
		<p class="sr" role="status">{playing ? '' : done && place ? `${trace.lines.at(-1)}: ${place.name}.` : `${trace.lines[Math.min(at, trace.lines.length - 1)]}.`}</p>
		{#if done && place}<p class="one"><a href={back}>{place.name}</a></p>{/if}
		<div class="row">
			<button class="pill soft" aria-disabled={at === 0} onclick={() => go(at - 1)}>Back a step</button>
			{#if done}<button class="pill soft" onclick={play}>Watch again</button>{:else}<button class="pill soft" onclick={() => go(at + 1)}>Next step</button>{/if}
		</div>
		<div class="row">
			{#if onspare}
				<!-- It has no name and is in no form, so the choice is never sent. -->
				<label class="choice">I have
					<select value={spare} disabled={busy} onchange={(e) => onspare(+e.currentTarget.value)}>
						{#each [0, ...SPARES] as n (n)}<option value={n}>{span(n)}</option>{/each}
					</select>
				</label>
			{/if}
			<a class="link" href={back}>{place ? 'Back to the card' : 'Back to plaza³'}</a>
		</div>
		{#if onspare}<p class="quiet more">Choose another time, and the same draw is dealt again with it.</p>{/if}
		<ul class="key">
			<li><i class="in"></i>Still in</li>
			<li><i class="out"></i>Left out by a step</li>
			{#if place}<li><i class="it"></i>The one that was drawn</li>{/if}
		</ul>
	</section>
</div>

<style>
	.stage { position: relative; height: calc(100svh - 84px); min-height: 380px; }
	/* The counts scroll when there is no room for all of them, and the buttons stay where they are. */
	.panel { position: absolute; z-index: 2; left: 16px; bottom: 40px; display: flex; flex-direction: column; gap: 10px; width: min(340px, calc(100% - 32px)); max-height: calc(100% - 72px); padding: 16px; border-radius: var(--inner); background: #fff; }
	.panel > * { flex: none; }
	.panel > ol { flex: 0 1 auto; min-height: 2.8em; overflow: auto; }
	h1 { font-size: 24px; }
	.quiet { color: var(--quiet); font-size: 15px; text-wrap: pretty; }
	ol { display: grid; align-content: start; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 15px; line-height: 1.3; color: var(--quiet); }
	/* The numbers stand in a column of their own, as they do on the card. */
	li { display: grid; grid-template-columns: 3.2em 1fr; gap: 8px; }
	li b { justify-self: end; font-variant-numeric: tabular-nums; }
	/* The step the map is showing is the one line in ink. */
	li[aria-current] { color: var(--ink); font-size: 17px; font-weight: 600; }
	.one { font-size: 24px; font-weight: 750; line-height: 1.1; letter-spacing: -0.02em; }
	.one a { display: inline-block; padding: 8px 0; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
	.row:first-of-type { gap: 8px; }
	.row .choice { flex: none; }
	.row .pill { min-height: 44px; padding: 10px 18px; }
	.row .pill[aria-disabled='true'] { cursor: default; }
	.key { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; list-style: none; font-size: 15px; font-weight: 550; }
	.key li { display: flex; align-items: center; gap: 7px; }
	.key i { width: 10px; height: 10px; border-radius: 50%; forced-color-adjust: none; }
	.in { background: var(--ink); }
	.out { background: #c3bad6; }
	.it { width: 14px; height: 14px; border: 2.5px solid var(--ink); background: #ff6a45; }
	@media (forced-colors: active) { .key i { outline: 3px solid #fff; background-clip: padding-box; } }
	/* On a short screen the counts need the room more than the words about them do. */
	@media (max-height: 800px) and (min-width: 600px) { .panel > .quiet { display: none; } }
	@media (max-width: 599px) {
		.stage { height: calc(100svh - 68px); }
		/* A card has no bar above it on a phone, and neither has the map of its deal. */
		:global(body:has(header.bare)) .stage { height: 100svh; }
		/* Under a thumb. Its height is fixed, so the map knows how much room is left to show the places in. */
		.panel { bottom: 34px; height: 52%; gap: 8px; padding: 14px 16px; }
		.panel > ol { flex: 1 1 auto; }
		.panel > .quiet, .key { display: none; }
	}
</style>
