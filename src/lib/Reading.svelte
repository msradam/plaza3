<script lang="ts">
	import { onMount } from 'svelte';
	import { MOMENTS } from './moments.ts';
	import type { Reading } from './read.ts';
	import { MOOD_LOOK } from './ui.ts';

	/** `how` is null while there is nothing to show. `since` is when the first key was pressed, by the page's own clock, and 0 before it. `heard` is true when some of the words were spoken. */
	let { how, since, heard = false }: { how: Reading | null; since: number; heard?: boolean } = $props();
	/** Each request the browser has finished for this page, with when it ended. It gives the address and never what was sent. Null where the browser keeps no such list, and then nothing is said about requests. */
	let ended = $state.raw<[at: number, address: string][] | null>(null);
	// It is here before the first key as a rule. When it comes later, the browser hands over what it has kept.
	onMount(() => {
		try {
			const watch = new PerformanceObserver((list) => { ended = [...(ended ?? []), ...list.getEntries().map((e) => [e.startTime + e.duration, e.name] as [number, string])]; });
			watch.observe({ type: 'resource', buffered: true });
			ended = [];
			return () => watch.disconnect();
		} catch { /* An old browser. */ }
	});
	const sent = $derived(ended && since ? ended.filter(([at]) => at >= since).map(([, address]) => address) : null);
	/** Some browsers tell the time to the millisecond and no finer, so less than one is all that can be said. */
	const took = (ms: number) => (ms < 1 ? 'under a millisecond' : `${Math.round(ms)} ms`);
	/** Our own addresses without the site's name. What follows a question mark stays, since that is where words could ride along. */
	const short = (address: string) => { const u = new URL(address); return (u.origin === location.origin ? '' : u.host) + u.pathname + u.search; };
	/** Each address once, with how often it was asked for. */
	const asked = $derived([...(sent ?? []).map(short).reduce((all, a) => all.set(a, (all.get(a) ?? 0) + 1), new Map<string, number>())]);
</script>

<!-- What it holds changes as they type, and the line they are reading should not be read out again each time, so nothing here is a status. -->
{#if how}
<details>
	<summary>How your words were read</summary>
	<!-- Beside the headline it has one height and scrolls, and the arrow keys can only scroll what they can reach. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="how" role="group" aria-label="How your words were read" tabindex="0">
		{#if how.pulls.length}
			<p>The words that counted most, strongest first:</p>
			<ul class="pulls">
				{#each how.pulls as p (p.word)}<li><mark class={{ away: !p.toward }} style:--paint={MOOD_LOOK[p.mood].paint}>{p.word}</mark>{#if p.as}, read as {p.as},{/if} {p.toward ? 'toward' : 'away from'} {MOMENTS[p.mood].wants}</li>{/each}
			</ul>
			{#if how.pulls.some((p) => p.as)}<p>A word the word model never learned is read as the nearest one it knows, going by how reviews use both.</p>{/if}
		{:else}
			<p>No word here says a mood to the word model.</p>
		{/if}
		{#if how.asks.length}
			<p>Asked for in plain words:</p>
			<dl>{#each how.asks as [name, what] (name)}<div><dt>{name}</dt><dd>{what}</dd></div>{/each}</dl>
		{/if}
		<p>{#if how.mood && how.chose}You chose <b>{MOMENTS[how.mood].wants}</b>.{:else if how.mood}It settled on <b>{MOMENTS[how.mood].wants}</b>.{:else}It could not tell a mood.{/if}</p>
		{#if heard}<p>Heard on this device.</p>{/if}
		<p>Read on this device in {took(how.ms)}. The word model holds {how.holds.toLocaleString('en-US')} words and pairs, each with a weight for every mood.</p>
		<p><b>Nothing you typed in this box was sent anywhere.</b></p>
		{#if sent}
			<p>Your browser lists the requests this page has made, by address. It does not list what was sent with them. Since your first key it lists {sent.length ? `${sent.length}:` : 'none.'}</p>
			{#if sent.length}<ul class="sent">{#each asked as [address, times] (address)}<li>{address}{times > 1 ? `, ${times} times` : ''}</li>{/each}</ul>{/if}
		{/if}
	</div>
</details>
{/if}

<style>
	summary { display: flex; align-items: center; width: fit-content; min-height: 44px; margin-inline: auto; font-size: 15px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	.how { display: grid; gap: 10px; padding: 18px 20px; border-radius: var(--inner); background: #fff; font-size: 15px; font-weight: 550; text-wrap: pretty; }
	.pulls { display: grid; gap: 6px; font-size: 17px; }
	mark { padding: 1px 6px; background: var(--paint); font-weight: 700; }
	/* A ring and no fill for a word that pushed the mood away. The words beside it say so, too. */
	.away { background: none; box-shadow: inset 0 0 0 2px var(--paint); }
	dl { margin: 0; }
	dl div { display: flex; gap: 8px; }
	dt { flex: none; color: var(--quiet); }
	dd { margin: 0; }
	b { font-weight: 800; }
	.sent { overflow-wrap: anywhere; color: var(--quiet); }
	/* The headline sits against the foot of the box there, so a box that grew and shrank with every word would move it about. */
	@media (min-width: 900px) { .how { align-content: start; height: 300px; overflow-y: auto; } }
</style>
