<script lang="ts">
	import { CITY, ROOT } from './city.ts';
	import type { Place } from './data.ts';
	import { cityTime, clock } from './opening.ts';
	import Art from './Art.svelte';
	import { FRESH, freshRoll, over, readRoll, rolled } from './how.ts';
	import { PAINT, the } from './ui.ts';

	type Props = { /** What follows "#roll=" in the address. No browser sends that part anywhere. */ code: string; places: Map<string, Place>; now: Date; onroll: () => void; /** True when the link went on the clipboard. */ onshare: () => Promise<boolean> };
	let { code, places, now, onroll, onshare }: Props = $props();
	const draw = $derived(readRoll(code));
	const at = (minute: number) => clock(cityTime(new Date(minute * 60_000)).minute);
	const stage = $derived(!draw || (draw.start && ![...places.values()].some((p) => p.area === draw.start)) ? 'broken' : over(draw, +now) ? 'over' : rolled(places.values(), code, 0, +now) ? 'ready' : 'shut');
	let copied = $state('');
	/** A roll that can be rolled has a paint of its own, by its code, as a cover has. Not coral, which the dice are partly made of, and not pink, which is for a roll that is over or broken. */
	const paint = $derived.by(() => { const fit = PAINT.filter((p) => !['#ff6a45', '#ffb8d2'].includes(p)); return fit[[...code].reduce((h, c) => h + c.charCodeAt(0), 0) % fit.length]; });
</script>

<div class="roll" style:background={draw && stage === 'ready' ? paint : undefined}>
	{#if draw && stage === 'ready'}
		<div>
			<h1 tabindex="-1" data-focus {@attach (h) => { if (document.activeElement === document.body) h.focus(); }}>One roll. The same card for everybody.</h1>
			<p>Everybody who opens this link gets the same place and the same little thing to try. It starts from {draw.start ? the(draw.start) : `all of ${CITY.name}`}, as things stood at {at(draw.minute)}.</p>
		</div>
		<div class="art"><Art drawing="dice" /></div>
		<div class="row">
			<button class="pill" onclick={onroll}>Roll</button>
			<button class="link" onclick={async () => { copied = (await onshare()) ? code : ''; }}>{copied === code ? 'Link copied' : 'Send the link'}</button>
		</div>
		<p class="small">Good until {at(draw.minute + FRESH)}. What follows the # in the link stays in your browser, so plaza³ never sees it.</p>
	{:else}
		<div>
			<h1 tabindex="-1" data-focus {@attach (h) => { if (document.activeElement === document.body) h.focus(); }}>{stage === 'over' ? 'This roll is over.' : stage === 'shut' ? 'Nothing was open long enough for this roll.' : 'This roll link is not whole.'}</h1>
			<p>{draw && stage !== 'broken' ? `It was made at ${at(draw.minute)}${stage === 'over' ? `, and is good for ${FRESH} minutes. A place from it may have closed since` : ''}.` : 'A part of it went missing on the way.'}</p>
		</div>
		<div class="art"><Art drawing="dice" /></div>
		<!-- It takes the place of the old one in the address, with the same start. -->
		<div class="row"><button class="pill" onclick={() => location.replace(`#roll=${freshRoll(draw && stage !== 'broken' ? draw.start : '')}`)}>Start a fresh roll</button></div>
	{/if}
	<a class="link" href={ROOT}>Back to plaza³</a>
</div>

<style>
	/* The box an empty page has. Pink when the roll is over or broken, and a paint of its own when it is ready. */
	.roll { display: grid; grid-template-columns: 1fr minmax(0, 400px); justify-items: start; align-content: space-between; gap: 18px 24px; min-height: 320px; margin: 18px var(--edge) 48px; padding: 26px; border-radius: var(--box); background: var(--pink); }
	.roll > * { grid-column: 1; }
	.art { position: relative; grid-area: 1 / 2 / span 4; justify-self: stretch; align-self: stretch; min-height: 200px; }
	.art :global(svg) { position: absolute; inset: 0; }
	h1 { max-width: 11em; font-size: clamp(36px, 4.4vw, 60px); }
	p { max-width: 30em; text-wrap: pretty; }
	h1 + p { margin-top: 14px; font-size: 21px; font-weight: 600; line-height: 1.3; }
	.small { font-size: 15px; font-weight: 550; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 22px; }
	.row .pill { min-width: 150px; }
	@media (max-width: 799px) {
		.roll { grid-template-columns: minmax(0, 1fr); }
		.art { grid-area: auto; height: 170px; min-height: 0; }
	}
	@media (max-width: 599px) { .roll { margin: 8px var(--edge) 32px; padding: 20px; } h1 + p { font-size: 17px; } }
</style>
