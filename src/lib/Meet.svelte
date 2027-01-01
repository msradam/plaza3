<script lang="ts">
	// Fetched when somebody asks for a place two people can both reach, since the first page has no use for it.
	import { CITY, ROOT } from './city.ts';
	import type { Place } from './data.ts';
	import Art from './Art.svelte';
	import { answered, fitting, freshMeet, readMeet, writeRoll } from './how.ts';
	import { miles, SPARES, the } from './ui.ts';

	type Props = {
		/** What follows "#meet=" in the address: nothing for whoever asks first, and the asker's seed, minutes and neighborhood for whoever answers. No browser sends that part anywhere. */
		code: string;
		places: Map<string, Place>;
		/** Every neighborhood and its middle. */
		hoods: Map<string, [number, number]>;
		now: Date;
		/** Where the device is, once it has said. It is used in this page to find the nearest neighborhood, and only that name goes further. */
		me: [number, number] | null;
		locate: () => Promise<void>;
		/** What the front page had chosen, to start with. */
		start: string;
		spare: number;
		/** True when the link went on the clipboard. */
		share: (path: string, text: string, title: string) => Promise<boolean>;
	};
	let { code, places, hoods, now, me, locate, start, spare, share }: Props = $props();

	const asked = $derived(code ? readMeet(code) : null);
	const whole = $derived(!code || (!!asked && hoods.has(asked.start)));
	const names = $derived([...hoods.keys()].sort((a, b) => a.localeCompare(b)));
	// svelte-ignore state_referenced_locally
	let mine = $state(hoods.has(start) ? start : ''), minutes = $state(SPARES.includes(spare) ? spare : 60);
	/** The asker's link, once it is made. */
	let made = $state(''), copied = $state(false), lost = $state(false);
	const span = (n: number) => (n === 60 ? 'an hour' : `${n} minutes`);
	/** The neighborhood whose middle is nearest the device. Where the device is goes no further than this. */
	async function nearby() {
		lost = false;
		await locate();
		const at = me;
		if (at) mine = names.reduce((a, b) => (miles(hoods.get(b)!, at) < miles(hoods.get(a)!, at) ? b : a));
		else lost = true;
	}
	/** The draw for two as it would be dealt this minute, and how many places it could give. Counted by the deal itself. */
	const draw = $derived(asked && whole && mine ? answered(asked, mine, minutes, places.size, +now) : null);
	const fits = $derived(draw ? fitting(places.values(), draw) : null);
</script>

<div class={["meet", { ready: whole }]}>
	<div>
		<h1 tabindex="-1" data-focus {@attach (h) => { if (document.activeElement === document.body) h.focus(); }}>{whole ? 'A place you can both reach.' : 'This link is not whole.'}</h1>
		{#if !whole}
			<p>A part of it went missing on the way.</p>
		{:else if asked}
			<p>Somebody wants to meet you. They start from {the(asked.start)} and have {span(asked.spare)}.</p>
		{:else}
			<p>You each say where you start and how long you have.</p>
		{/if}
	</div>
	<div class="art"><Art drawing="dice" /></div>
	{#if whole && !made}
		<!-- The choices, and what they come to, are one group. The line about them takes no room until it has something to say. -->
		<div class="pick">
		<div class="row">
			<!-- Neither has a name or a form, so nothing here is sent. -->
			<label class="choice">I start from
				<select bind:value={mine}>
					<option value="" disabled>Choose a neighborhood</option>
					{#each names as n (n)}<option value={n}>{n}</option>{/each}
				</select>
			</label>
			<label class="choice">I have
				<select bind:value={minutes}>{#each SPARES as n (n)}<option value={n}>{span(n)}</option>{/each}</select>
			</label>
			<button class="link" onclick={nearby}>Use the neighborhood nearest me</button>
		</div>
		<div role="status">
			{#if lost}<p class="small">We could not find where you are. Choosing a neighborhood works as well.</p>{/if}
			{#if fits}
				<p class="count">{fits.reach === 1 ? 'One place fits you both right now.' : fits.reach ? `${fits.reach.toLocaleString('en-US')} places fit you both right now.` : 'Nothing fits you both right now.'}</p>
				{#if !fits.reach}<p class="small">{fits.more ? `With ${span(fits.more)} on your side, something does.` : `A neighborhood nearer to ${the(asked!.start)} may do it.`}</p>{/if}
			{/if}
		</div>
		</div>
		<div class="row">
			{#if asked}
				{#if fits && !fits.reach && fits.more}
					<button class="pill" onclick={() => (minutes = fits.more!)}>I have {span(fits.more)}</button>
				{:else}
					<button class="pill" aria-disabled={!fits?.reach} onclick={() => { if (draw && fits?.reach) location.hash = `roll=${writeRoll(draw)}`; }}>Pick one for us</button>
				{/if}
			{:else}
				<button class="pill" aria-disabled={!mine} onclick={() => { if (mine) made = freshMeet(mine, minutes); }}>Make the link</button>
			{/if}
		</div>
	{:else if made}
		<p class="count">Your link is ready. It says {the(mine)} and {span(minutes)}.</p>
		<div class="row">
			<button class="pill" onclick={async () => { copied = await share(`${ROOT}#meet=${made}`, 'Where do you start? One place gets picked that fits us both.', 'plaza³'); }}>{copied ? 'Link copied' : 'Send the link'}</button>
			<button class="link" onclick={() => { made = ''; copied = false; }}>Change it</button>
		</div>
		<p class="small">They answer, and send you back a link with the place on it.</p>
	{:else}
		<div class="row"><a class="pill" href="#meet=">Start a new one</a></div>
	{/if}
	<p class="small">The link holds a neighborhood and a number of minutes, never your location.</p>
	<a class="link" href={ROOT}>Back to plaza³</a>
</div>

<style>
	/* The box the roll page has. Pink when the link is broken. */
	.meet { display: grid; grid-template-columns: 1fr minmax(0, 400px); justify-items: start; align-content: space-between; gap: 18px 24px; min-height: 320px; margin: 18px var(--edge) 48px; padding: 26px; border-radius: var(--box); background: var(--pink); }
	.meet.ready { background: var(--soft); }
	.meet > * { grid-column: 1; }
	.art { position: relative; grid-area: 1 / 2 / span 5; justify-self: stretch; align-self: stretch; min-height: 200px; }
	.art :global(svg) { position: absolute; inset: 0; }
	h1 { max-width: 11em; font-size: clamp(36px, 4.4vw, 60px); }
	p { max-width: 26em; text-wrap: pretty; }
	h1 + p { margin-top: 14px; font-size: 21px; font-weight: 600; line-height: 1.3; }
	.count { font-size: 21px; font-weight: 700; line-height: 1.2; }
	.small { color: var(--quiet); font-size: 15px; font-weight: 550; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 22px; }
	.pick [role='status'] p { margin-top: 12px; }
	.row .pill { min-width: 150px; }
	.row .pill[aria-disabled='true'] { opacity: 0.55; cursor: default; }
	.choice { background: #fff; }
	@media (max-width: 799px) {
		.meet { grid-template-columns: minmax(0, 1fr); }
		.art { grid-area: auto; height: 120px; min-height: 0; }
	}
	@media (max-width: 599px) { .meet { margin: 8px var(--edge) 32px; padding: 20px; } h1 + p { font-size: 17px; } .count { font-size: 19px; } }
</style>
