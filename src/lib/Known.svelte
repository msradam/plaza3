<script lang="ts">
	import { CITY } from './city.ts';
	import type { Place } from './data.ts';
	import { copied, entry, guessed } from './known.ts';

	/** `line` and `head` are what the page says under the hours. */
	let { place, now, line, head }: { place: Place; now: Date; line: string; head: string } = $props();
	const href = $derived(entry(place.id)), ours = $derived(guessed(place, now, line, head));
	const fetched = $derived(new Date(`${CITY.asof}T00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }));
</script>

{#if href}
	<details>
		<summary>How we know this place</summary>
		<p>It comes from <a {href} rel="external noopener">its entry on OpenStreetMap</a>, a map that anybody can edit. We fetched our copy on {fetched}.</p>
		<p>The tags of that entry give {new Intl.ListFormat('en', { type: 'conjunction' }).format(copied(place))}.</p>
		{#if ours.length}<p>These parts are our reading or our guess. {ours.join(' ')} {#if place.kind !== 'chess'}<a href="/about#guess">How we guess</a>{/if}</p>{/if}
		<p>Anybody can <a {href} rel="external noopener">correct the entry on OpenStreetMap</a>. We cannot say when a correction would show here.</p>
	</details>
{/if}

<style>
	summary { display: flex; align-items: center; width: fit-content; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	p { text-wrap: pretty; overflow-wrap: anywhere; }
	p + p { margin-top: 8px; }
	p:last-child { margin-bottom: 14px; }
</style>
