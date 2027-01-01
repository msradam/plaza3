<script lang="ts">
	import { ROOT, town } from './city.ts';
	import type { Place, Story } from './data.ts';
	import { admits, fact } from './fact.ts';
	import { hoursOf } from './opening.ts';
	import { mapped, mentioned } from './things.ts';
	import { about, around, directions, heads, look, sight, when, type Mine } from './ui.ts';
	import Cover from './Cover.svelte';
	import Feed, { type Item } from './Feed.svelte';
	import MapView from './MapView.svelte';
	import Rows, { type Row } from './Rows.svelte';

	type Props = {
		place: Place;
		story?: Story | Mine;
		others: Item[];
		/** Everyone who followed this story, oldest first. */
		chain: Row[];
		/** The story this one followed. */
		before?: { href: string; says: string };
		now: Date;
		saved: boolean;
		/** False when this browser cannot keep it. */
		kept: boolean;
		storyHref: (item: Item) => string;
		onsave: () => void;
		/** Share the story, and resolve to true if its link was copied. */
		onshare: () => Promise<boolean>;
		/** Find something small to try here. */
		ontry: () => void;
		onback: (e: MouseEvent) => void;
	};
	let { place, story, others, chain, before, now, saved, kept, storyHref, onsave, onshare, ontry, onback }: Props = $props();

	let copied = $state('');
	const site = $derived(place.site && /^https?:/i.test(place.site) && URL.canParse(place.site) ? new URL(place.site) : null);
	const paint = $derived(look(place.kind, story?.id ?? place.id).paint);
	const words = $derived(story ? around(story.body, story.quote) : null);
	const mine = $derived(!!story && 'waiting' in story);
	/** One more line from the map's own tags, and what to know before going in with the age the map gives. */
	const line = $derived(fact(place, now)), head = $derived(admits(place, heads(place)));
</script>

<article aria-labelledby="place-title">
	<div class="top">
		<a class="pill white back" href={ROOT} onclick={onback}>Back</a>
		<div class="keep">
			{#if story && !mine}<button class="pill white js" onclick={async () => { const id = story.id; if (await onshare()) copied = id; }}>{copied === story.id ? 'Link copied' : 'Share'}</button>{/if}
			<button class="pill white js" onclick={onsave}>{#key saved}<span>{saved ? 'Saved' : 'Save'}</span>{/key}</button>
		</div>
		<Cover {place} {story} back>{#if !story}<a class="pill white first" href="{ROOT}?place={place.id}&leave=new">Leave the first note</a>{/if}</Cover>
	</div>
	<div class="about">
		<h1 id="place-title" tabindex="-1" data-focus={story ? undefined : ''}>{place.name}</h1>
		{#if saved && !kept}<p class="quiet">This browser will forget that you saved it when you leave.</p>{/if}
		<p class="quiet">{[about(place), place.street, town()].filter(Boolean).join(', ')}</p>
		<!-- Whether it is open decides, so that part alone is in ink. A warning about today follows it quietly. -->
		<p class="quiet">{#each (place.kind === 'chess' && !place.hours ? 'No hours listed. Bring your own pieces.' : hoursOf(place, now)).split(/(?<=\.) (?=It’s a holiday|Holiday hours|Check before|Bring)/) as part, i (i)}{#if i}{' '}{part}{:else}<b class="open">{part}</b>{/if}{/each}</p>
		{#if line}<p class="quiet">{line}</p>{/if}
		{#if head || mapped(place)}<p class="quiet">{[head, mapped(place)].filter(Boolean).join(' ').replace(/\.$/, '')}</p>{/if}
		{#if site}<a class="link" href={site.href} rel="external noopener nofollow">{site.hostname.replace(/^www\./, '')}</a>{/if}

		{#if place.has}
			<p class="told">{mentioned(place, [], 8)}</p>
			<p class="quiet">That was in 2021 or before. <a href="/about#mentioned">Where this comes from</a></p>
		{/if}

		{#if words && story && words[1] && (words[0] || words[2].length > 1)}
			<p class="words" dir="auto">{words[0]}<mark style:background={paint}>{words[1]}</mark>{words[2]}</p>
		{/if}
		{#if story?.example}<p class="quiet">Made-up example</p>{/if}
		{#if mine}<p class="quiet">Yours, not public yet</p>{/if}

		{#if story && (story.started || when(story))}
			<section class="how">
				<h2>{story.started ? 'How it started' : 'When'}</h2>
				{#if story.started}<p dir="auto">{story.started}</p>{/if}
				{#if when(story)}<p class="quiet">{when(story)}</p>{/if}
			</section>
		{/if}

		<div class="row">
			{#if story && !mine}
				<a class="pill" href="{ROOT}?story={story.id}&do=1">Try what they did</a>
				<a class="pill soft" href="{ROOT}?story={story.id}&place={place.id}&leave=same" aria-describedby="opens-form">I tried it too</a>
				<a class="pill soft" href="{ROOT}?story={story.id}&leave=joined" aria-describedby="opens-form">It happened to me somewhere else</a>
				<span id="opens-form" hidden>Opens a form to leave your own note, joined to this one.</span>
			{:else}
				{#if place.kind !== 'chess'}<button class="pill" onclick={ontry}>Find a little thing to try here</button>{/if}
				<a class="pill soft" href={directions(place)} target="_blank" rel="noopener">Get directions</a>
				{#if story}<a class="pill soft" href="{ROOT}?place={place.id}&leave=new">Leave another note</a>{/if}
			{/if}
		</div>
		<!-- Under the buttons, since it comes a moment later and must not move them. -->
		{#await sight(place) then got}{#if got?.found}<div class="by"><got.Nearby {...got.found} /></div>{/if}{:catch}<!-- Something nice to have. The rest does not wait for it. -->{/await}
		<div class="map">
			<MapView places={new Map([[place.id, place]])} stories={story ? [story] : []} focus={[place]} />
		</div>
	</div>
	<div class="rule">
		{#await import('./Known.svelte') then { default: Known }}<Known {place} {now} {line} {head} />{:catch}<!-- The page says all it has to without it. -->{/await}
		{#await import('./Ask.svelte') then { default: Ask }}
			{#if story}{#key story.id}<Ask about="story" id={story.id} waiting={mine} summary="Ask us to remove this" />{/key}{/if}
			<Ask about="place" id={place.id} summary="Something wrong with this place?">
				<p>A place earns its dot when anybody can walk in and stay a while, without booking or belonging. We work that out from OpenStreetMap, which has mistakes, so this one may have slipped through. Tell us and we will look.</p>
			</Ask>
		{/await}
	</div>

	{#if chain.length || before}
		<section class="chain">
			<h2>{chain.length ? 'What it started' : 'What came before'}</h2>
			{#if before}<p><a href={before.href}>{before.says}</a></p>{/if}
			{#if chain.length}<Rows rows={chain} />{/if}
		</section>
	{/if}
	{#if others.length}
		<section class="more"><h2>More from here</h2><Feed items={others} {now} href={storyHref} /></section>
	{/if}
</article>

<style>
	article { display: grid; grid-template-columns: 1.1fr 1fr; gap: 12px 40px; align-items: start; padding: 18px var(--edge) 48px; }
	/* The cover is as tall as what is beside it. */
	.top { position: relative; display: grid; align-self: stretch; }
	.first { place-self: start; margin-left: 26px; }
	.back, .keep { position: absolute; z-index: 1; top: 20px; }
	.back { left: 22px; }
	.keep { display: flex; gap: 8px; right: 22px; }
	.about h1 { font-size: clamp(30px, 4vw, 52px); margin-bottom: 8px; }
	.about p { text-wrap: pretty; }
	.quiet { color: var(--quiet); }
	.open { color: var(--ink); font-weight: 600; }
	.told { margin-top: 14px; font-size: 21px; line-height: 1.35; }
	.words { margin: 18px 0 6px; font-size: 21px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
	.how { margin-top: 20px; padding: 18px 20px; border-radius: var(--inner); background: var(--soft); }
	.how h2 { font-size: 17px; letter-spacing: 0; }
	.how p:not(.quiet) { margin: 6px 0 2px; font-size: 25px; font-weight: 750; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
	.row :first-child:not(:nth-last-child(2)) { grid-column: 1 / -1; }
	.row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0; }
	.row .pill { padding: 12px 8px; }
	.by { margin: -4px 0 18px; }
	.map { height: 220px; border-radius: var(--inner); overflow: hidden; }
	.rule { grid-column: 2; }
	/* Under the cover on a wide screen, and after everything about the place on a narrow one. */
	.chain { grid-area: 2 / 1; margin-top: 16px; }
	.chain h2 { margin-bottom: 8px; }
	.chain p { padding: 8px 0; }
	.chain p a { display: inline-block; padding: 10px 0; }
	.more { grid-column: 1 / -1; margin-top: 24px; }
	.more h2 { margin-bottom: 18px; }
	/* A cover on its own stays the size of the others on the page. */
	@media (min-width: 900px) { .more:has(:global(li:only-child)) { max-width: calc(52.4% - 10px); } }
	@media (max-width: 899px) { article { grid-template-columns: minmax(0, 1fr); } .rule, .chain { grid-area: auto; } }
	@media (max-width: 599px) {
		article { padding-top: 0; }
		.top { margin: 0 calc(var(--edge) * -1); }
		.back, .keep { top: 16px; }
		.back { left: 12px; }
		.keep { right: 12px; }
		.top :global(.cover p) { padding-inline: 16px; }
		.first { margin-left: 16px; }
		.row { grid-template-columns: 1fr; }
		.top :global(.cover) { border-radius: 0 0 var(--box) var(--box); }
		.map { height: 190px; }
	}
</style>
