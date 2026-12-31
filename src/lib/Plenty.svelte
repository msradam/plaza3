<script lang="ts" generics="Kept extends { place: string; href: string; because: { paint?: string } | null }">
	// Fetched when a fourth card in a row is asked for, since the first page has no use for it.
	import { on } from 'svelte/events';
	import type { Place } from './data.ts';
	import type List from './Rows.svelte';
	import { trying } from './tries.ts';
	import { look } from './ui.ts';

	type Props = {
		/** The page's own list of rows. Handed over and not fetched from here, or the file it comes in is cut in two and the first page loads one more. */
		Rows: typeof List;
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
	let { Rows, cards, places, more, onpick, onroll }: Props = $props();
	/** Each in the paint of its card. Nothing here says how many times they asked. */
	const rows = $derived(cards.flatMap((c) => {
		const p = places.get(c.place), name = c.href.split('try=')[1];
		return p ? [{ id: p.id, href: c.href, paint: look(p.kind, `${name}@${p.id}`, c.because?.paint).paint, kind: p.kind, title: p.name, tries: trying(name, p) ?? p.name, more: more(p) }] : [];
	}));
	/** A row that is pressed opens through the page, which still has its why and how it was picked. The list only knows how to follow a link, so the press is caught here, on its way up. A press that asks for a new tab is left to the browser. */
	const pick = (e: MouseEvent) => {
		const href = (e.target as Element).closest('a')?.getAttribute('href'), card = cards.find((c) => c.href === href);
		if (!card || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		onpick(card);
	};
</script>

<div class="plenty" {@attach (list) => on(list, 'click', pick)}>
	<h1 tabindex="-1" data-focus>Three is plenty. Pick one.</h1>
	<Rows {rows} />
	<button class="link" onclick={onroll}>Keep rolling</button>
</div>

<style>
	/* Three side by side where there is room, as the front page has them, so they can be weighed against each other. */
	.plenty { display: grid; justify-items: start; gap: 16px; padding: 18px var(--edge) 40px; }
	.plenty > :global(ol) { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); column-gap: 32px; width: 100%; }
	h1 { font-size: clamp(38px, 4.4vw, 60px); }
	@media (max-width: 599px) { h1 { font-size: 36px; } }
</style>
