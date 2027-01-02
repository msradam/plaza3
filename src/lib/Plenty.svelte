<script lang="ts" generics="Kept extends { place: string; href: string; because: { paint?: string } | null }">
	// Fetched when a fourth card in a row is asked for, since the first page has no use for it.
	import type { Place } from './data.ts';
	import type Drawn from './Art.svelte';
	import { trying } from './tries.ts';
	import { look } from './ui.ts';

	type Props = {
		/** The page's own drawings. Handed over and not fetched from here, or the file it comes in is cut in two and the first page loads one more. */
		Art: typeof Drawn;
		/** The three cards they were dealt in a row, the oldest first, as the page keeps them: the place by its id, and the address with what to try there. */
		cards: Kept[];
		places: Map<string, Place>;
		/** What the page's own lists say under a place: its kind and where, then its hours. */
		more: (place: Place) => string[];
		/** Opens one of them again as it was dealt, with its why and how it was picked. */
		onpick: (card: Kept) => void;
		/** Deals a fourth. It always does: this page is a nudge, and never a wall. */
		onroll: () => void;
	};
	let { Art, cards, places, more, onpick, onroll }: Props = $props();
	/** Each as the cover of its card, in the same paint and with the same drawing. Nothing here says how many times they asked. */
	const picks = $derived(cards.flatMap((card) => {
		const p = places.get(card.place), name = card.href.split('try=')[1];
		return p ? [{ card, ...look(p.kind, `${name}@${p.id}`, card.because?.paint), title: p.name, tries: trying(name, p) ?? p.name, more: more(p) }] : [];
	}));
	/** A cover that is pressed opens through the page, which still has its why and how it was picked. A press that asks for a new tab is left to the browser. */
	const pick = (e: MouseEvent, card: Kept) => {
		if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		onpick(card);
	};
</script>

<div class="plenty">
	<h1 tabindex="-1" data-focus>Three is plenty. Pick one.</h1>
	<ol>
		{#each picks as p (p.card.href)}
			<li>
				<a href={p.card.href} style:background={p.paint} onclick={(e) => pick(e, p.card)}>
					<span class="says">
						<!-- What there is to try comes first, as it does on the card. -->
						<b>{p.tries}</b>
						<span class="where">{p.title}<span class="sr">.</span></span>
						{#each p.more as line, i (i)}<span>{line}</span>{/each}
					</span>
					<span class="art"><Art drawing={p.drawing} /></span>
				</a>
			</li>
		{/each}
	</ol>
	<button class="link" onclick={onroll}>Keep rolling</button>
</div>

<style>
	/* Three covers of one size fill the screen under the heading: side by side where three fit, so they can be weighed against each other, and one under the other on a phone. */
	.plenty { display: grid; justify-items: start; gap: 16px; padding: 18px var(--edge) 24px; }
	h1 { font-size: clamp(36px, 4.4vw, 60px); }
	/* As tall as the screen has room for under the header and the heading, with "Keep rolling" still in sight, and no taller than a cover should be on a tall tablet. */
	ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; width: 100%; height: clamp(340px, 100svh - 300px, 620px); margin: 0; padding: 0; list-style: none; }
	li { display: grid; min-height: 0; }
	a { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 14px; padding-top: 24px; border-radius: var(--box); overflow: hidden; text-decoration: none; overflow-wrap: anywhere; }
	.says { display: grid; align-content: start; padding: 0 24px; font-size: 15px; font-weight: 550; text-wrap: pretty; }
	b { margin-bottom: 10px; font-size: clamp(21px, 2.5vw, 34px); font-weight: 750; line-height: 1.06; letter-spacing: -0.025em; text-wrap: balance; }
	.where { font-size: 17px; font-weight: 700; }
	a:hover b { text-decoration: underline; text-underline-offset: 3px; }
	.art { position: relative; min-height: 0; margin-bottom: 8px; }
	.art :global(svg) { position: absolute; inset: 0; }
	@media (max-width: 599px) {
		.plenty { grid-template-rows: auto 1fr auto; min-height: calc(100svh - 68px); gap: 12px; padding: 14px var(--edge) 18px; }
		/* The words beside the drawing, so that three fit one screen. */
		ol { grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; gap: 10px; height: auto; }
		a { grid-template: minmax(120px, auto) / minmax(0, 1fr) 36%; gap: 0; padding: 16px 0; }
		.says { padding: 0 0 0 16px; }
		.art { margin: 0 4px 0 0; }
	}
</style>
