<script lang="ts">
	// Card and PlacePage fetch this only when they are open, so the first page stays light.
	import type { Place } from './data.ts';
	import { nearby } from './near.ts';
	let { place }: { place: Place } = $props();
</script>

{#await nearby(place) then sight}
	{#if sight}<p class="sight">{sight.says} <a href={sight.href} target="_blank" rel="noopener">See where</a></p>{/if}
{/await}

<style>
	p { margin-top: 10px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
	a { color: inherit; }
</style>
