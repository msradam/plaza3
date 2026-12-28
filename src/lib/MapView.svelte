<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type Map from './Map.svelte';

	/** The map comes when it is needed, so the first page does not wait for it. Its room is held meanwhile. */
	let props: ComponentProps<typeof Map> = $props();
	let says = $state('The map did not load.');
	/** With no connection, starting over would lose the page they are on. */
	const again = () => (navigator.onLine ? location.reload() : (says = 'There is no connection right now.'));
</script>

{#await import('./Map.svelte')}
	<div><p class="wait">Loading the map</p></div>
{:then { default: Map }}
	<Map {...props} />
{:catch}
	<div role="alert"><p>{says}</p><button class="pill" onclick={again}>Try again</button></div>
{/await}

<style>
	div { display: grid; place-content: center; justify-items: center; gap: 12px; width: 100%; height: 100%; background: var(--soft); }
	/* Not worth saying when it comes at once. */
	.wait { font-weight: 600; animation: show 0s 1.5s both; }
	@keyframes show { from { visibility: hidden; } }
</style>
