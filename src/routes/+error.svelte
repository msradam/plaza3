<script lang="ts">
	import { ROOT } from '#lib/city.ts';
	import { page } from '$app/state';
	const missing = $derived(page.status === 404);
</script>

<svelte:head><title>{missing ? 'Nothing here' : 'Something went wrong'}, plaza³</title></svelte:head>

<main>
	<h1>{missing ? 'There is nothing at this address.' : 'Something went wrong on our side.'}</h1>
	<p>{missing ? 'The rest of the city is still open.' : 'Your plans and saved places are safe on this device. Please try again in a minute.'}</p>
	<a class="pill" href={ROOT}>Back to plaza³</a>
</main>

<style>
	main { display: grid; justify-items: start; gap: 18px; margin: 18px var(--edge); padding: 28px; border-radius: 28px; background: var(--pink); }
	h1 { max-width: 12em; font-size: clamp(38px, 5vw, 64px); }
</style>
