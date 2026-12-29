<script lang="ts" module>
	import type { Kind } from './data.ts';
	export type Row = { id: string; href: string; paint: string; kind?: Kind; lead?: string; title: string; tries?: string; more: string[] };
</script>

<script lang="ts">
	import Art from './Art.svelte';
	let { rows }: { rows: Row[] } = $props();
</script>

<ol>
	{#each rows as r (r.id)}
		<li>
			<a href={r.href}>
				<Art disc={r.paint} kind={r.kind} />
				<span>
					{#if r.lead}<span>{r.lead}</span>{/if}
					<!-- What there is to try comes first, as it does on the card. -->
					<b>{r.tries ?? r.title}</b>
					{#if r.tries}<span class="where">{r.title}<span class="sr">.</span></span>{/if}
					{#each r.more as line, i (i)}<span class="quiet">{line.replace(/(?<=\d) (?=[ap]m\b)|(?<=\b(?:Some|No|Wheelchair)) (?=wheelchair|access)|(?<=wheelchair) (?=access)/g, '\u00a0')}</span>{/each}
				</span>
			</a>
		</li>
	{/each}
</ol>

<style>
	ol { margin: 0; padding: 0; list-style: none; }
	a { display: grid; grid-template-columns: 50px 1fr; gap: 14px; align-items: start; padding: 12px 0; border-radius: 16px; text-decoration: none; overflow-wrap: anywhere; }
	a:hover b { text-decoration: underline; text-underline-offset: 3px; }
	a :global(svg) { width: 50px; height: 50px; }
	span > span { display: block; }
	b { display: block; font-size: 21px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; text-wrap: balance; }
	.where { margin-top: 4px; font-weight: 600; text-wrap: pretty; }
	.quiet { color: var(--quiet); text-wrap: pretty; }
</style>
