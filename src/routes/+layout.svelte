<script lang="ts">
	import '#lib/app.css';
	import { page } from '$app/state';
	import { ROOT, visit } from '#lib/city.ts';
	// Before anything on the page is drawn. The rest of the page reads the city from here.
	visit(page.params.city);
	let { children } = $props();
	const at = $derived(page.url.searchParams);
	/** Phones give the whole screen to a place or a form. Each has its own way back. */
	const bare = $derived(['place', 'story', 'leave', 'go'].some((k) => at.has(k)) && at.get('go') !== 'none');
</script>

<svelte:head>
	<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-50 -50 100 100'%3E%3Ccircle r='48' fill='%23ff6a45'/%3E%3Ccircle r='34' fill='%23fff'/%3E%3Ccircle r='19' fill='%236b3a22'/%3E%3C/svg%3E" />
</svelte:head>

<header class={{ bare }}>
	<a class="mark" href={ROOT} aria-label="plaza cubed, home">plaza<sup aria-hidden="true">3</sup></a>
	<nav aria-label="Site">
		<a class="link" href="{ROOT}?view=map" aria-current={at.get('view') === 'map' ? 'page' : undefined}>Map</a>
		<a class="link" href="{ROOT}?view=saved" aria-current={at.get('view') === 'saved' ? 'page' : undefined}>Saved</a>
		<a class="pill" href="{ROOT}?leave=new">Leave a note</a>
	</nav>
</header>
{@render children()}

<style>
	header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 18px var(--edge); }
	.mark { line-height: 44px; font-size: 27px; font-weight: 800; letter-spacing: -0.03em; text-decoration: none; white-space: nowrap; }
	.mark sup { margin-left: 0.06em; font-size: 0.62em; line-height: 0; vertical-align: 0.62em; }
	nav { display: flex; flex-wrap: wrap; align-items: center; gap: 28px; }
	.link { justify-content: center; text-decoration: none; }
	.link:hover, .link[aria-current] { text-decoration: underline; text-decoration-thickness: 2.5px; text-underline-offset: 6px; }
	@media (max-width: 599px) {
		header { padding: 14px var(--edge) 10px; }
		.bare { display: none; }
		.mark { font-size: 24px; }
		nav { gap: 8px; }
		nav .pill { min-height: 44px; margin-left: 4px; padding: 10px 16px; }
	}
	@media (max-width: 374px) { .mark { font-size: 21px; } nav { gap: 2px; } }
</style>
