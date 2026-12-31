<script lang="ts">
	// Loaded under Saved when a hop was taken whole, so the first page carries nothing for it.
	import type { Snippet } from 'svelte';
	import { hops, route } from './hop.ts';
	import { cityTime, clock } from './opening.ts';
	const DAY = 86_400_000;
	import type { Plan } from './ui.ts';

	/** The plans under Saved, in the page's order, and the row the page draws for one. */
	let { plans, row, now }: { plans: Plan[]; row: Snippet<[Plan]>; now: Date } = $props();
	/** The day a hop was rolled for, as somebody would say it. A hop kept last week must not read as one for today. */
	const day = (at: number) => { const t = cityTime(new Date(at)), days = (t.date - cityTime(now).date) / DAY; return `${['yesterday', 'today', 'tomorrow'][days + 1] ?? new Date(t.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })} from ${clock(t.minute)}`; };
</script>

{#each hops(plans) as one (Array.isArray(one) ? one[0].hop : one.id)}
	{#if Array.isArray(one)}
		<li>
			<h3>A hop of {one.length}, {day(one[0].minute! * 60_000)}</h3>
			<ul>{#each one as p (p.id)}{@render row(p)}{/each}</ul>
			<a class="link" href={route(one.flatMap((p) => (p.where ? [p.where.at] : [])))} target="_blank" rel="noopener">Walk it</a>
		</li>
	{:else}{@render row(one)}{/if}
{/each}

<style>
	/* A kept hop stands on the line that joins its stops, as the walks do on the hop's own page. */
	li { margin: 12px 0; padding-left: 18px; border-left: 2.5px solid var(--ink); }
	h3 { margin: 0; font-size: inherit; font-weight: 700; line-height: 1.25; }
</style>
