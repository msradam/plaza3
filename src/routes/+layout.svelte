<script lang="ts">
	import '#lib/app.css';
	import font from '@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2?url';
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
	<!-- Asked for early, or the page is drawn in another typeface first and jumps. -->
	<link rel="preload" as="font" type="font/woff2" href={font} crossorigin="anonymous" />
	<link rel="icon" href="/icon.svg" type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/site.webmanifest" />
</svelte:head>

<header class={{ bare }}>
	<a class="mark" href={ROOT} aria-label="plaza cubed, home"><img src="/icon.svg" alt="" width="36" height="36" />plaza<sup aria-hidden="true">3</sup></a>
	<nav aria-label="Site">
		<a class="link" href="{ROOT}?view=map" aria-current={at.get('view') === 'map' ? 'page' : undefined}>Map</a>
		<a class="link" href="{ROOT}?view=saved" aria-current={at.get('view') === 'saved' ? 'page' : undefined}>Saved</a>
		<a class={['pill', { soft: at.has('leave') }]} href="{ROOT}?leave=new">Leave a note</a>
	</nav>
</header>
{@render children()}

<style>
	header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 18px var(--edge); }
	.mark { display: inline-flex; align-items: center; line-height: 44px; font-size: 27px; font-weight: 800; letter-spacing: -0.03em; text-decoration: none; white-space: nowrap; }
	.mark img { margin-right: 9px; }
	.mark sup { margin-left: 0.06em; font-size: 0.62em; line-height: 0; translate: 0 -0.5em; }
	nav { display: flex; flex-wrap: wrap; align-items: center; gap: 28px; }
	.link { justify-content: center; text-decoration: none; }
	.link:hover, .link[aria-current] { text-decoration: underline; text-decoration-thickness: 2.5px; text-underline-offset: 6px; }
	@media (max-width: 599px) {
		header { padding: 14px var(--edge) 10px; }
		.bare { display: none; }
		.mark { font-size: 24px; }
		.mark img { width: 30px; height: 30px; margin-right: 6px; }
		nav { gap: 8px; }
		nav .pill { min-height: 44px; margin-left: 4px; padding: 10px 16px; }
	}
	@media (max-width: 389px) { .mark img { display: none; } }
	@media (max-width: 374px) { .mark { font-size: 21px; } nav { gap: 2px; } }
</style>
