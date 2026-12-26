<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { loadPencil, loadPlaces, loadStories, type Area, type Pencil, type Place, type Story } from '#lib/data.ts';
	import { CITY } from '#lib/city.ts';
	import { MOMENT_KEYS, MOMENTS } from '#lib/moments.ts';
	import { cityTime, opening, openNow } from '#lib/opening.ts';
	import {
		about, arrive, beginning, blank, due, followers, headline, keepDraft, keepMine, keepPlans, keepSaved, loadDraft, loadMine, loadPlans, loadSaved, look, nearest, openFirst,
		type Draft, type Mine, type Plan
	} from '#lib/ui.ts';
	import Do from '#lib/Do.svelte';
	import Feed, { type Item } from '#lib/Feed.svelte';
	import MapView from '#lib/Map.svelte';
	import PlacePage from '#lib/PlacePage.svelte';
	import PlaceSearch from '#lib/PlaceSearch.svelte';
	import Rows, { type Row } from '#lib/Rows.svelte';
	import Tell from '#lib/Tell.svelte';

	let places = $state.raw(new Map<string, Place>());
	let areas = $state.raw<Area[]>([]);
	let approved = $state.raw<Story[]>([]);
	let mine = $state.raw<Mine[]>([]);
	let saved = $state.raw<string[]>([]);
	let plans = $state.raw<Plan[]>([]);
	let planKept = $state(true);
	/** Where the person is, once they press for it. It stays in this page. */
	let me = $state.raw<[number, number] | null>(null);
	let finding = $state<'' | 'looking' | 'refused' | 'failed'>('');
	let pencil = $state.raw<Record<string, Pencil>>({});
	let placesDone = $state(false);
	let storiesDone = $state(false);
	/** Places are worth showing alone once the stories are late. */
	let late = $state(false);
	let trouble = $state<string[]>([]);
	let draft = $state<Draft>(loadDraft());
	let left = $state.raw<Mine | null>(null);
	let kept = $state(true);
	let said = $state('');
	let limit = $state(20);
	let now = $state.raw(new Date());
	/** The time covers are ordered by. It moves only when a list is opened, never while one is being read. */
	let asOf = $state.raw(new Date());
	/** True once we have moved inside the site, so Back can be the browser's own. */
	let moved = false;

	const at = $derived(page.url.searchParams);
	const moment = $derived(MOMENT_KEYS.find((m) => m === at.get('moment')) ?? null);
	const view = $derived(at.get('leave') ? 'tell' : at.get('do') && at.get('story') ? 'do' : at.get('story') || at.get('place') ? 'place' : at.get('view') === 'map' ? 'map' : at.get('view') === 'saved' ? 'saved' : at.get('view') === 'near' ? 'near' : 'home');

	const all = $derived([...mine, ...approved].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id)));
	const items = (some: (Story | Mine)[]): Item[] => some.flatMap((story) => { const place = places.get(story.place_id); return place ? [{ place, story }] : []; });
	const feed = $derived(openFirst(items(all), asOf));
	const shown = $derived(moment ? feed.filter((x) => x.story?.moment === moment) : feed);
	/** For a mood with no stories: others that are open now, or any others when none are. */
	const elsewhere = $derived.by(() => {
		const others = feed.filter((x) => x.story?.moment !== 'other');
		const open = others.filter((x) => openNow(x.place.hours, asOf));
		return open.length ? { says: 'Open now, about something else', items: open } : { says: 'Stories about something else', items: others };
	});

	const asked = $derived(all.find((s) => s.id === at.get('story')));
	const place = $derived(places.get(asked?.place_id ?? at.get('place') ?? ''));
	const here = $derived(place ? all.filter((s) => s.place_id === place.id) : []);
	const story = $derived(asked ?? here[0]);
	const after = $derived(story ? followers<Story | Mine>(story.id, all) : []);
	const chain = $derived(after.flatMap((s): Row[] => {
		const p = places.get(s.place_id);
		if (!p) return [];
		const you = 'waiting' in s, here = p.id === place?.id;
		return [{
			id: s.id, href: `/?story=${s.id}`, paint: look(p.kind, s.id).paint, title: `“${headline(s)}”`,
			lead: here ? `Then ${you ? 'you' : 'somebody'} did it here too` : `Then it happened to ${you ? 'you' : 'somebody'} at ${p.name}`,
			more: [beginning(s), s.example ? 'Made-up example' : '', you ? 'Yours, waiting to be read' : ''].filter(Boolean)
		}];
	}));
	const before = $derived.by(() => {
		const s = all.find((x) => x.id === story?.joins), p = s && places.get(s.place_id);
		return s && p ? { href: `/?story=${s.id}`, says: `It followed “${headline(s)}” ${p.id === place?.id ? 'here' : `at ${p.name}`}` } : undefined;
	});
	/** What this is, in words that are true of the stories there are. */
	const line = $derived.by(() => {
		const madeUp = approved.filter((s) => s.example).length, real = approved.length - madeUp;
		return `${real && !madeUp ? 'Real moments' : 'Moments'} in places you can just walk into, and how they started.${!madeUp ? '' : real ? ' The made-up ones say so.' : ' These first ones are made up.'}`;
	});
	const ask = $derived.by(() => {
		const plan = due(plans, asOf.getTime()), p = plan && places.get(plan.place);
		return plan && p ? { plan, name: p.name, href: all.some((s) => s.id === plan.story) ? `/?story=${plan.story}&place=${p.id}&leave=same` : `/?place=${p.id}&leave=new` } : null;
	});
	const near = $derived(me ? nearest(places.values(), me, asOf) : null);
	const nearRows = $derived((near?.found ?? []).slice(0, limit).map(({ place: p, far }): Row => {
		const s = all.find((x) => x.place_id === p.id);
		return {
			id: p.id, href: s ? `/?story=${s.id}` : `/?place=${p.id}`, paint: look(p.kind, s?.id ?? p.id).paint, title: p.name,
			more: [about(p), [far < 0.1 ? 'Under 0.1 miles' : `${far.toFixed(1)} miles`, opening(p.hours, now)].filter(Boolean).join('. '), s ? `“${headline(s)}”` : ''].filter(Boolean)
		};
	}));
	const first = $derived((at.get('leave') === 'joined' || at.get('leave') === 'same') && asked && !('waiting' in asked) ? asked : null);
	const lost = $derived((at.get('leave') === 'joined' || at.get('leave') === 'same') && !first);
	const loading = $derived(!placesDone || (!storiesDone && (view === 'home' || at.has('story') || !late)));
	const keeping = $derived(saved.flatMap((id): Item[] => { const p = places.get(id); return p ? [{ place: p, story: all.find((s) => s.place_id === id) }] : []; }));

	const hrefOf = ({ place, story }: Item) => (story ? `/?story=${story.id}` : `/?place=${place.id}`);
	const heading = $derived(cityTime(now).minute < 17 * 60 ? 'Where to today?' : 'Where to tonight?');

	function back(e?: Event) {
		if (moved) {
			e?.preventDefault();
			history.back();
		} else if (!e) goto('/');
	}

	afterNavigate(async ({ from, to: target, type }) => {
		if (!target) return;
		const q = target.url.searchParams;
		// Opening the page counts as following a link, unless the browser is bringing back a page we had.
		const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
		const followed = type === 'enter' ? entry?.type === 'navigate' : type !== 'popstate';
		if (q.get('leave')) draft = arrive($state.snapshot(draft), q.get('story'), q.get('place'), followed);
		if (type === 'enter' || !from) return;
		moved = true;
		left = null;
		if (type !== 'popstate') { asOf = new Date(); limit = 20; }
		await tick();
		if (type === 'link' && view === 'home' && from.url.pathname === '/' && !['leave', 'story', 'place', 'view'].some((k) => from.url.searchParams.has(k))) {
			said = `${shown.length} ${shown.length === 1 ? 'story' : 'stories'}`;
			return;
		}
		said = '';
		// Going back returns to the link that was followed. Going on starts at the new heading.
		const gone = from.url.pathname + from.url.search;
		const link = type === 'popstate' ? [...document.links].find((a) => a.getAttribute('href') === gone) : null;
		(link ?? document.querySelector<HTMLElement>('main [data-focus]'))?.focus({ preventScroll: true });
	});

	async function onleft(s: Mine) {
		mine = [s, ...mine];
		kept = keepMine(mine);
		left = s;
		draft = blank();
		await tick();
		scrollTo(0, 0);
		document.getElementById('tell-title')?.focus({ preventScroll: true });
	}
	function toggle(id: string) {
		const had = saved.includes(id);
		saved = had ? saved.filter((x) => x !== id) : [id, ...saved];
		said = keepSaved(saved) ? (had ? 'Removed from saved' : 'Saved') : 'This browser will forget it when you leave.';
	}
	function plan(go: boolean) {
		if (!asked || !place) return;
		const rest = plans.filter((p) => p.story !== asked.id);
		plans = go ? [...rest, { story: asked.id, place: place.id, at: Date.now() }] : rest;
		planKept = keepPlans(plans);
	}
	async function answer(old: Plan, later: boolean) {
		plans = plans.flatMap((p) => (p !== old ? [p] : later ? [{ ...p, at: Date.now() }] : []));
		keepPlans(plans);
		said = later ? 'We will ask again another time' : 'Forgotten';
		await tick();
		document.querySelector<HTMLElement>('main [data-focus]')?.focus({ preventScroll: true });
	}
	function locate() {
		if (!navigator.geolocation) { finding = 'failed'; return; }
		finding = 'looking';
		navigator.geolocation.getCurrentPosition(
			({ coords }) => { me = [coords.longitude, coords.latitude]; finding = ''; asOf = new Date(); },
			(e) => { finding = e.code === e.PERMISSION_DENIED ? 'refused' : 'failed'; },
			{ timeout: 10_000, maximumAge: 60_000 }
		);
	}
	async function share(s: Story | Mine, where: Place): Promise<boolean> {
		const url = `${location.origin}/?story=${s.id}`;
		said = '';
		if (navigator.share) {
			try {
				await navigator.share({ title: where.name, text: `“${headline(s)}” ${where.name}`, url });
				said = 'Shared';
				return false;
			} catch (e) {
				if (e instanceof Error && e.name === 'AbortError') return false;
			}
		}
		try {
			await navigator.clipboard.writeText(url);
			said = 'Link copied';
			return true;
		} catch {
			prompt('Copy this link', url);
			return false;
		}
	}

	async function load() {
		trouble = [];
		storiesDone = late = false;
		const patience = setTimeout(() => (late = true), 1500);
		const note = (e: unknown) => { trouble.push(e instanceof Error ? e.message : 'Something did not load.'); };
		await Promise.all([
			places.size || loadPlaces().then((c) => { areas = c.areas; places = c.places; }).catch(note).finally(() => (placesDone = true)),
			loadStories().then((s) => {
				approved = s;
				// Once a story has been read and published, the public copy takes over from the one kept here.
				mine = mine.filter((m) => !s.some((x) => x.id === m.id));
				keepMine(mine);
			}).catch(note).finally(() => (storiesDone = true))
		]);
		clearTimeout(patience);
	}
	onMount(() => {
		saved = loadSaved();
		mine = loadMine();
		plans = loadPlans();
		load();
		loadPencil().then((p) => (pencil = p)).catch(() => {});
		const clock = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(clock);
	});

	$effect(() => keepDraft($state.snapshot(draft)));

	const title = $derived(view === 'tell' ? 'Tell yours' : view === 'place' ? place?.name : view === 'map' ? 'Map' : view === 'saved' ? 'Saved' : view === 'near' ? 'Near me' : view === 'do' ? 'Do what they did' : '');
</script>

<svelte:head>
	<title>{title ? `${title}, plaza³` : 'plaza³'}</title>
	<meta name="description" content="Pick a bookstore, cafe, library or game cafe in {CITY.name} by what happened there and how it started. No account." />
</svelte:head>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented && (view === 'place' || view === 'tell' || view === 'do')) back(); }} />

<main class={view}>
	<p class="sr" role="status">{loading ? 'Loading' : said}</p>
	{#if view === 'home'}
		{#if !loading && ask}
			<section class="ask" aria-labelledby="ask">
				<h2 id="ask">Did you go to {ask.name}?</h2>
				<div>
					<a class="pill" href={ask.href} onclick={() => { plans = plans.filter((p) => p !== ask.plan); keepPlans(plans); }}>Yes, tell what happened</a>
					<button class="pill white" onclick={() => answer(ask.plan, true)}>Not yet</button>
					<button class="pill white" onclick={() => answer(ask.plan, false)}>Forget it</button>
				</div>
			</section>
		{/if}
		<h1 tabindex="-1" data-focus>{heading}</h1>
		<p class="line">{line} <span>No account. No phone number.</span></p>
		<nav aria-label="Moods" data-sveltekit-reset="false">
			<a href="/" aria-current={moment ? undefined : 'true'}>Anything</a>
			<a href="/?view=near" data-sveltekit-reset onclick={locate}>Near me</a>
			{#each MOMENT_KEYS as m (m)}<a href="/?moment={m}" aria-current={moment === m ? 'true' : undefined}>{MOMENTS[m].wants}</a>{/each}
		</nav>
	{:else if view === 'saved'}
		<h1 tabindex="-1" data-focus>Saved</h1>
	{:else if view === 'map'}
		<h1 class="sr" tabindex="-1" data-focus>Map</h1>
	{:else if view === 'near'}
		<h1 tabindex="-1" data-focus>Near me</h1>
	{/if}

	<!-- Where the blanks were, so nothing above it moves. -->
	{#if trouble.length}
		<div class="trouble" role="alert">
			{#each trouble as t (t)}<p>{t}</p>{/each}
			<button class="pill soft" onclick={load}>Try again</button>
		</div>
	{/if}
	{#if loading}
		<div class="blanks" aria-hidden="true"><div></div><div></div><div></div></div>
	{:else if view === 'home'}
		{#if shown.length}
			<Feed items={shown.slice(0, limit)} {now} href={hrefOf} />
			{#if shown.length > limit}<button class="pill soft" onclick={() => (limit += 20)}>Show more</button>{/if}
		{:else if !trouble.length}
			<div class="empty"><p>No story like this yet.</p><a class="pill" href="/?leave=new">Tell the first one</a></div>
			{#if elsewhere.items.length}
				<h2>{elsewhere.says}</h2>
				<Feed items={elsewhere.items.slice(0, limit)} {now} href={hrefOf} />
			{/if}
		{:else}
			<a class="pill" href="/?view=map">See places on the map</a>
		{/if}
	{:else if view === 'saved'}
		{#if keeping.length}
			<Feed items={keeping} {now} href={hrefOf} />
		{:else}
			<div class="empty"><p>Places you save will be here, in this browser only.</p><a class="pill" href="/">Find a place</a></div>
		{/if}
	{:else if view === 'near'}
		<div class="near">
			<div role="status">
				{#if finding === 'looking'}<p>Looking for you.</p>
				{:else if finding === 'refused'}<p>That is fine, you do not have to share it. Search for a neighborhood instead.</p>
				{:else if finding === 'failed'}<p>We could not find where you are. Search for a neighborhood instead.</p>
				{:else if near?.found.length && near.found[0].far > 25}<p>You seem to be far from {CITY.name}, the only city here so far.</p>
				{:else if near && !near.sure}<p>We do not know what is open right now, so check before you go.</p>
				{:else if near}<p>Open now, nearest first.</p>{/if}
			</div>
			{#if nearRows.length && near!.found[0].far <= 25}
				<Rows rows={nearRows} />
				{#if near!.found.length > limit}<button class="pill soft" onclick={() => (limit += 20)}>Show more</button>{/if}
			{:else if finding !== 'looking'}
				<PlaceSearch {places} label="Find a place or neighborhood" onpick={(id) => id && goto(`/?place=${id}`)} />
				{#if !near}<button class="pill soft" onclick={locate}>{finding ? 'Try again' : 'Use my location'}</button>
				<p class="quiet">Your location stays in this page. It is not sent to us or kept.</p>{/if}
			{/if}
		</div>
	{:else if view === 'map'}
		<div class="find"><PlaceSearch {places} label="Find a place or neighborhood" onpick={(id) => id && goto(`/?place=${id}`)} /></div>
		<MapView {places} {areas} stories={all} {now} onpick={(id) => goto(`/?place=${id}`)} />
	{:else if view === 'tell' && (left || !lost)}
		{#key `${first?.id} ${at.get('leave')}`}
			<Tell {first} same={at.get('leave') === 'same'} {areas} {places} bind:draft {left} {kept} {now} storyHref={hrefOf} onback={back} {onleft} />
		{/key}
	{:else if view === 'do' && place && asked && !('waiting' in asked)}
		<Do {place} story={asked} {now} planned={plans.some((p) => p.story === asked.id)} kept={planKept} onplan={plan} onback={back} />
	{:else if place && !lost}
		{#key place.id}
			<PlacePage
				{place} {story} {chain} {before} {now}
				others={items(here.filter((s) => s.id !== story?.id && !after.includes(s)))}
				pencil={pencil[place.id]}
				saved={saved.includes(place.id)}
				storyHref={hrefOf}
				onsave={() => toggle(place.id)}
				onshare={() => (story && place ? share(story, place) : Promise.resolve(false))}
				onback={back}
			/>
		{/key}
	{:else if !trouble.length}
		<div class="empty lost"><h1 tabindex="-1" data-focus>{at.get('story') || lost ? 'Story not found' : 'Place not found'}</h1><a class="pill" href="/">See all stories</a></div>
	{/if}
</main>
{#if view === 'home' || view === 'saved' || view === 'near'}<footer><a class="link" href="/about">About</a></footer>{/if}

<style>
	.home, .saved, .near:is(main) { padding: 18px var(--edge) 40px; }
	.home > h1, .saved > h1, .near > h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.045em; }
	.saved > h1, .near > h1 { margin-bottom: 30px; }
	.line { margin-top: 18px; font-size: 21px; line-height: 1.3; }
	.line span { display: block; font-size: 17px; }
	.line span, .quiet { color: var(--quiet); }
	.ask { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; margin-bottom: 28px; padding: 22px 26px; border-radius: 28px; background: var(--pink); }
	.ask h2 { font-size: 27px; }
	.ask div { display: flex; flex-wrap: wrap; gap: 10px; }
	.ask .pill { min-height: 48px; }
	div.near { display: grid; gap: 16px; max-width: 620px; justify-items: start; }
	div.near > :global(*) { width: 100%; }
	div.near > .pill { width: fit-content; }
	nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 26px 0 30px; }
	nav a { display: inline-flex; align-items: center; min-height: 48px; padding: 12px 17px; border-radius: 99px; background: var(--soft); font-weight: 650; line-height: 1.2; text-decoration: none; white-space: nowrap; }
	nav a:hover { background: #e2daee; }
	nav a[aria-current] { background: var(--ink); color: #fff; }
	.blanks { display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 22px; }
	.blanks div { height: 440px; border-radius: 28px; background: var(--soft); }
	.place .blanks, .tell .blanks, .map .blanks { padding: 18px var(--edge); }
	.home > .pill { display: flex; width: fit-content; margin: 12px auto 0; }
	.empty { display: grid; justify-items: start; align-content: space-between; gap: 24px; min-height: 260px; padding: 26px; border-radius: 28px; background: var(--pink); }
	.empty p { max-width: 16em; font-size: 30px; font-weight: 750; line-height: 1.06; letter-spacing: -0.025em; }
	.lost { margin: 18px var(--edge); }
	.lost h1 { font-size: 38px; }
	.home > h2 { margin: 36px 0 18px; }
	.trouble { display: grid; justify-items: start; gap: 12px; margin: 0 0 24px; font-weight: 600; }
	.place > .trouble, .tell > .trouble { margin: 18px var(--edge); }
	.map > .trouble { position: absolute; z-index: 2; left: 16px; bottom: 40px; margin: 0; padding: 14px 16px; border-radius: 24px; background: #fff; }
	.map { position: relative; height: calc(100svh - 84px); min-height: 380px; }
	.find { position: absolute; z-index: 2; top: 16px; left: 16px; width: min(320px, calc(100% - 32px)); padding: 12px 14px 14px; border-radius: 24px; background: #fff; }
	footer { padding: 0 var(--edge) 28px; }
	@media (max-width: 1099px) { .blanks { grid-template-columns: 1fr 1fr; } .blanks div:first-child { grid-column: 1 / -1; } }
	@media (max-width: 599px) {
		.home, .saved, .near:is(main) { padding-top: 8px; }
		.line { margin-top: 14px; font-size: 18px; }
		.line span { font-size: 16px; }
		.ask { padding: 20px; }
		nav { flex-wrap: nowrap; margin: 14px calc(var(--edge) * -1); padding: 6px var(--edge); overflow-x: auto; scrollbar-width: none; }
		nav a { flex: none; }
		.blanks { grid-template-columns: 1fr; }
		.blanks div { height: 350px; }
		.map { height: calc(100svh - 68px); }
	}
</style>
