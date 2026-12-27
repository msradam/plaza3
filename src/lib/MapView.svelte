<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type Map from './Map.svelte';

	/** The map comes when it is needed, so the first page does not wait for it. Its room is held meanwhile. */
	let props: ComponentProps<typeof Map> = $props();
</script>

{#await import('./Map.svelte')}
	<div></div>
{:then { default: Map }}
	<Map {...props} />
{:catch}
	<div role="alert"><p>The map did not load.</p><button class="pill" onclick={() => location.reload()}>Try again</button></div>
{/await}

<style>
	div { display: grid; place-content: center; justify-items: center; gap: 12px; width: 100%; height: 100%; background: var(--soft); }
</style>
