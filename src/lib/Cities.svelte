<script lang="ts">
	import { CITIES, CITY, rootOf } from './city.ts';
	/** Keeps somebody on the map, or on what they saved, when they change city. */
	let { view }: { view?: 'map' | 'saved' } = $props();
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
<details class="cities" bind:this={menu} {ontoggle} onfocusout={(e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget as Node)) menu.open = false; }}>
	<summary class={['pill', 'soft', { map: view === 'map' }]}><span class="sr">City: </span>{CITY.name}</summary>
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
	ul { position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: max-content; max-width: calc(100vw - 16px); padding: 8px; border-radius: 24px; background: #fff; box-shadow: 0 6px 28px #1c143033; }
	a { display: flex; align-items: center; min-height: 44px; padding: 4px 16px; border-radius: 99px; font-weight: 650; text-decoration: none; }
	/* The button is on the right there, near the end of the screen, so the list opens up and to the left. */
	@media (max-width: 599px) { .cities:not(:has(.map)) ul { inset: auto 0 calc(100% + 6px) auto; } }
	/* On the narrowest ones it has wrapped to the left. */
	@media (max-width: 359px) { .cities:not(:has(.map)) ul { inset: auto auto calc(100% + 6px) 0; } }
	a:hover, a[aria-current] { background: var(--soft); }
	@media (forced-colors: active) { ul { border: 2px solid; } a[aria-current] { text-decoration: underline; } }
</style>
