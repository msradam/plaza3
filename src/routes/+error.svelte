<script lang="ts">
	import { ROOT } from '#lib/city.ts';
	import { page } from '$app/state';
	const missing = $derived(page.status === 404);
</script>

<svelte:head><title>{missing ? 'Nothing here' : 'Something went wrong'}, plaza³</title></svelte:head>

<main>
	<h1>{missing ? 'There is nothing at this address.' : 'Something did not load.'}</h1>
	<p>{missing ? 'The rest of the city is still open.' : 'Your plans and saved places are safe on this device.'}</p>
	<div>
		{#if !missing}<a class="pill" href={page.url.href} data-sveltekit-reload>Try again</a>{/if}
		<a class={['pill', { white: !missing }]} href={ROOT} data-sveltekit-reload={!missing || undefined}>Back to plaza³</a>
	</div>
</main>

<style>
	main { display: grid; justify-items: start; gap: 18px; margin: 18px var(--edge); padding: 28px; border-radius: 28px; background: var(--pink); }
	div { display: flex; flex-wrap: wrap; gap: 10px; }
	h1 { max-width: 12em; font-size: clamp(38px, 5vw, 64px); }
</style>
