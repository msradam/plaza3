<script lang="ts">
	import { CITIES, CITY, rootOf } from './city.ts';
	/** Keeps somebody on the map, or on what they saved, when they change city. */
	let { view, inline = false }: { view?: 'map' | 'saved'; /** Part of a sentence, so it looks like words. */ inline?: boolean } = $props();
	let menu: HTMLDetailsElement;
	/** Opens above the button when only there is room, and otherwise below, where the page can scroll to it. The button wraps to the other side when the city's name is long, so the list is moved back onto the screen too. */
	function ontoggle() {
		const list = menu.querySelector('ul')!;
		list.style.translate = '';
		const button = menu.getBoundingClientRect(), under = innerHeight - button.bottom, tall = list.offsetHeight + 14, up = under < tall && button.top >= tall;
		list.style.top = up ? 'auto' : 'calc(100% + 6px)';
		list.style.bottom = up ? 'calc(100% + 6px)' : 'auto';
		const { left, right } = list.getBoundingClientRect(), wide = document.documentElement.clientWidth;
		list.style.translate = `${left < 8 ? 8 - left : Math.min(0, wide - 8 - right)}px`;
	}
</script>

<svelte:document onclick={(e) => { if (!menu.contains(e.target as Node)) menu.open = false; }}
	onkeydown={(e) => { if (e.key === 'Escape' && menu.open) { e.preventDefault(); menu.open = false; menu.querySelector('summary')?.focus(); } }} />

<!-- Another city is a fresh page, so nothing of the last one is left on it. This works without scripts too. -->
<details class={['cities', { inline }]} bind:this={menu} {ontoggle} onfocusout={(e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget as Node)) menu.open = false; }}>
	<summary class={{ pill: !inline, soft: !inline, map: view === 'map' }}><span class="sr">City: </span>{CITY.name}</summary>
	<ul>
		{#each CITIES as c (c.slug)}
			<li><a data-sveltekit-reload href="{rootOf(c)}{view ? `?view=${view}` : ''}" aria-current={c === CITY ? 'true' : undefined}>{c.name}</a></li>
		{/each}
	</ul>
</details>

<style>
	.cities { position: relative; }
	summary { list-style: none; cursor: pointer; }
	summary::-webkit-details-marker { display: none; }
	summary::after { content: ''; width: 9px; height: 9px; margin: -5px 0 0 10px; border: solid var(--ink); border-width: 0 2.5px 2.5px 0; rotate: 45deg; }
	[open] summary::after { margin-top: 5px; rotate: 225deg; }
	.map { min-height: 44px; margin-top: 10px; padding: 8px 16px; }
	/* Tall enough for a finger, without pushing the lines of the sentence apart. */
	.inline { display: inline-block; }
	.inline ul { font-size: 17px; }
	.inline summary { margin: -11px 0; padding: 11px 0; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; white-space: nowrap; }
	.inline summary::after { display: inline-block; margin: 0 3px 3px 8px; }
	.inline[open] summary::after { margin-bottom: -2px; }
	ul { position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: max-content; max-width: calc(100vw - 16px); padding: 8px; border-radius: var(--inner); background: #fff; box-shadow: 0 6px 28px #1c143033; }
	a { display: flex; align-items: center; min-height: 44px; padding: 4px 16px; border-radius: 99px; font-weight: 700; text-decoration: none; }
	/* In a sentence on a phone the list hangs from the sentence, which starts at the edge of the screen. From the word itself it ran off the side of a narrow one. */
	@media (max-width: 599px) {
		.cities.inline { position: static; }
		/* Two across and as wide as the page, so the open list ends above the main button and covers none of it. */
		.inline ul { display: grid; grid-template-columns: 1fr 1fr; width: calc(100vw - 2 * var(--edge)); }
		.inline a { padding-inline: 12px; text-wrap: balance; }
	}
	/* The button is on the right there, near the end of the screen, so the list opens up and to the left. */
	@media (max-width: 599px) { .cities:not(.inline, :has(.map)) ul { inset: auto 0 calc(100% + 6px) auto; } }
	/* On the narrowest ones it has wrapped to the left. */
	@media (max-width: 359px) { .cities:not(.inline, :has(.map)) ul { inset: auto auto calc(100% + 6px) 0; } }
	a:hover, a[aria-current] { background: var(--soft); }
	@media (forced-colors: active) { ul { border: 2px solid; } a[aria-current] { text-decoration: underline; } }
</style>
