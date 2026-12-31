<script lang="ts" module>
	import type { Place, Story } from './data.ts';
	import type { Mine } from './ui.ts';
	export type Item = { place: Place; story?: Story | Mine };

	/** Widths out of 60 that fill every row: a wide first cover, rows of three, and pairs so no cover is left alone. */
	function width(i: number, n: number): number {
		if (n === 1) return 60;
		if (n === 2) return i ? 26 : 34;
		if (n === 4) return i === 0 || i === 3 ? 34 : 26;
		if (i < 3) return i ? 18 : 24;
		const pairs = n % 3 === 1 ? 4 : n % 3 === 2 ? 2 : 0;
		return i >= n - pairs ? 30 : 20;
	}
</script>

<script lang="ts">
	import { doors } from './opening.ts';
	import { about, access } from './ui.ts';
	import Cover from './Cover.svelte';

	/** `ways` says whether there is wheelchair access, where somebody is choosing where to go. */
	let { items, now, href, ways = false }: { items: Item[]; now: Date; href: (item: Item) => string; ways?: boolean } = $props();
</script>

<ul>
	{#each items as { place, story }, i (story?.id ?? place.id)}
		<li style:--w={width(i, items.length)}>
			<a href={href({ place, story })}>
				<Cover {place} {story} />
				<span class="under">
				<span class="who">
					<!-- Without a note the cover says the name. -->
					<span>{#if story}<b>{place.name}</b>{/if}{[about(place), ways && access(place)].filter(Boolean).join('. ')}</span>
					<span class="right">
						{#if doors(place, now).open !== null}<span>{doors(place, now).says}</span>{/if}
						{#if story?.example}<span>Made-up example</span>{/if}
						{#if story && 'waiting' in story}<span>Yours, not public yet</span>{/if}
					</span>
				</span>
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul { display: grid; grid-template-columns: repeat(60, 1fr); margin: 0 -11px; }
	li { grid-column: span var(--w); grid-row: span 2; display: grid; grid-template-rows: subgrid; padding: 0 11px; }
	a { grid-row: 1 / -1; display: grid; grid-template-rows: subgrid; margin-bottom: 14px; border-radius: var(--box); text-decoration: none; }
	a:hover b { text-decoration: underline; text-underline-offset: 3px; }
	.under { padding: 13px 4px; container-type: inline-size; }
	.who { display: flex; justify-content: space-between; gap: 12px; color: var(--quiet); text-wrap: pretty; }
	.who b { display: block; font-size: 21px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; color: var(--ink); overflow-wrap: anywhere; }
	.right { padding-top: 2px; flex: none; max-width: 55%; text-align: right; }
	.right span { display: block; }
	@media (max-width: 1099px) {
		li { grid-column: span 30; }
		li:first-child:nth-last-child(odd) { grid-column: 1 / -1; }
	}
	/* One under the other in a narrow card, where a long name and its hours would share one line. */
	@container (max-width: 440px) { .who { display: block; } .right { display: block; padding-top: 0; max-width: none; text-align: left; } }
	@media (max-width: 699px) { li, li:first-child:nth-last-child(odd) { grid-column: 1 / -1; } }
</style>
