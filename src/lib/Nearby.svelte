<script module lang="ts">
	export { nearby, warm } from './near.ts';
</script>

<script lang="ts">
	// ui.ts fetches this only for an open card or place, so the first page stays light.
	let { says, href }: { says: string; href: string } = $props();
</script>

<p class="sight">{says} <a {href} target="_blank" rel="noopener">See where</a></p>

<style>
	p { text-wrap: pretty; margin-top: 10px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
	a { color: inherit; white-space: nowrap; }
</style>
