<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { createClient } from '@aws-amplifygen3/backend-client-js';
	import { CITIES } from '#lib/city.ts';
	import { loadPlaces, STORY, within, type Place, type Story } from '#lib/data.ts';
	import { worrying } from '#lib/hints.ts';
	import { HELD, person } from '#lib/person.ts';
	import { says } from '#lib/moments.ts';
	import { about, around, headline, when } from '#lib/ui.ts';
	import { REASONS } from '#lib/reasons.ts';

	type Status = 'pending' | 'approved' | 'declined';
	type Seen = Story & { status: Status; checked: 'asked' | 'clear' | keyof typeof HELD | null };
	type Asked = { id: string; story_id: string | null; place_id: string | null; reason: string; note: string | null; created_at: string; story: Seen | null };
	/** The last thing done here, and how to take it back. */
	type Did = { says: string; undo?: () => Promise<Went> };
	/** How a change went. 'unsure' is an error or no answer, when it may have been made all the same. 'asked' is a request that this page did not show yet. */
	type Went = 'done' | 'no' | 'unsure' | 'asked';
	const WENT: Record<Exclude<Went, 'done'>, string> = {
		no: 'Nothing changed. Somebody else may have got there first, or you were signed out.',
		unsure: 'We could not confirm that. Look at where the note is now before you try again.',
		asked: 'Nothing changed. Somebody has just asked us to remove this note. Read that first.'
	};

	const SEEN = `${STORY},status,checked`;
	const PAGE = 100;
	/** How long to wait for an answer, and how long the buttons rest after the list has moved, so that a second press cannot land on the next note. */
	const WAIT = 8000, REST = 1000;
	/** The full client, for people who sign in. Only this page needs it, and it is a quarter of a visitor's download. */
	const db = () => createClient(import.meta.env.AMPLIFY_BACKEND_URL, import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);
	// These rules only save a wasted look. The database decides who may read and change what.
	let backend: ReturnType<typeof db>;
	let who = $state<'looking' | 'out' | 'nobody' | 'reviewer' | 'broken'>('looking');
	let places = $state.raw(new Map<string, Place>());
	let found = $state<'coming' | 'all' | 'some'>('coming');
	let waiting = $state.raw<Seen[]>([]);
	let open = $state.raw<Seen[]>([]);
	let declined = $state.raw<Seen[]>([]);
	let asked = $state.raw<Asked[]>([]);
	/** Stories that a story here was joined to, for showing what it followed. */
	let told = $state.raw(new Map<string, Seen>());
	let limit = $state(PAGE);
	let email = $state(''), password = $state('');
	/** How many things are under way. Counted, because a late answer can come while something else is being done. */
	let jobs = $state(0);
	const busy = $derived(jobs > 0);
	let failed = $state('');
	let did = $state.raw<Did | null>(null);
	let bar = $state<HTMLParagraphElement>();

	const aboutStories = $derived.by(() => {
		const by = new Map<string, { story: Seen; asks: Asked[] }>();
		for (const a of asked) if (a.story && a.story.status !== 'pending') by.set(a.story.id, { story: a.story, asks: [...(by.get(a.story.id)?.asks ?? []), a] });
		return [...by.values()];
	});
	const aboutPlaces = $derived(asked.filter((a) => a.place_id));
	const sent = (at: string) => new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
	const hint = (s: Seen) => { const p = places.get(s.place_id); return person(`${s.body}\n${s.started ?? ''}`, p && `${p.name} ${p.area ?? ''} ${p.street ?? ''}`); };

	/** Counts the readings, so that a late answer cannot bring back an older list, or notes after signing out. */
	let latest = 0;
	async function load() {
		const mine = ++latest, stale = () => mine !== latest;
		const { data: { session }, error: lost } = await backend.auth.getSession();
		if (stale()) return;
		if (lost && lost.status !== 401) { who = 'broken'; return; }
		if (!session) { who = 'out'; return; }
		const { data: me, error } = await backend.from('admins').select('user_id').eq('user_id', session.user.id);
		if (stale()) return;
		if (error) { who = 'broken'; return; }
		if (!me.length) { who = 'nobody'; return; }
		const [w, o, d, a] = await Promise.all([
			backend.from('stories').select(SEEN).eq('status', 'pending').order('created_at').limit(PAGE),
			backend.from('stories').select(SEEN).eq('status', 'approved').order('created_at', { ascending: false }).limit(limit),
			backend.from('stories').select(SEEN).eq('status', 'declined').order('created_at', { ascending: false }).limit(PAGE),
			backend.from('requests').select(`id,story_id,place_id,reason,note,created_at,story:stories(${SEEN})`).eq('handled', false).order('created_at').limit(10 * PAGE)
		]);
		if (stale()) return;
		if (w.error || o.error || d.error || a.error) { who = 'broken'; return; }
		waiting = w.data as unknown as Seen[];
		open = o.data as unknown as Seen[];
		declined = d.data as unknown as Seen[];
		asked = a.data as unknown as Asked[];
		const parents = [...new Set([...waiting, ...open, ...declined].flatMap((s) => s.joins ?? []))];
		const p = parents.length ? await backend.from('stories').select(SEEN).in('id', parents) : null;
		if (stale()) return;
		told = new Map(((p?.data ?? []) as unknown as Seen[]).map((s) => [s.id, s]));
		who = 'reviewer';
	}
	/** Reads everything again. An answer that comes after we gave up still counts. */
	const refresh = () => within(WAIT, load().then(() => true)).then((ok) => { if (!ok) who = 'broken'; }, () => { who = 'broken'; });
	async function signIn(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		jobs++;
		failed = '';
		const said = await within(WAIT, backend.auth.signIn.email({ email: email.trim(), password }).catch(() => null)), error = said ? said.error : { status: 0 };
		password = '';
		if (error) failed = error.status === 401 ? 'That email and password do not match.' : error.status === 429 ? 'Too many tries. Please wait a while.' : 'You could not be signed in. Please try again.';
		else await refresh();
		jobs--;
		await tick();
		document.querySelector<HTMLElement>(error ? '#email' : 'main h1')?.focus();
	}
	async function signOut() {
		if (busy) return;
		jobs++;
		failed = '';
		const going = backend.auth.signOut().catch(() => null), said = await within(WAIT, going);
		if (said && !said.error) await left();
		else failed = said ? 'You are still signed in. Please try again.' : 'We could not confirm that you are signed out. Please try again.';
		jobs--;
		// No answer yet. It may still come, and then the notes have to go.
		if (!said) going.then((late) => { if (late && !late.error) return left(); });
	}
	/** Takes everything off the screen after signing out. */
	async function left() {
		jobs++;
		who = 'looking';
		waiting = open = declined = asked = [];
		told = new Map();
		did = null;
		failed = '';
		await refresh();
		jobs--;
		await tick();
		document.querySelector<HTMLElement>('main h1')?.focus();
	}
	/** Reads the lists again, and lets the buttons rest until whoever is here has seen what moved. */
	async function again() {
		jobs++;
		await refresh();
		await new Promise((r) => setTimeout(r, REST));
		jobs--;
	}
	/** Runs one change, says how it went, and moves focus there, since the button pressed is about to go. */
	async function act(change: () => Promise<Went>, next: Did) {
		if (busy) return;
		jobs++;
		failed = '';
		const going = change().catch(() => 'unsure' as const), said = await within(WAIT, going), went = said ?? 'unsure';
		// It may still go through after we gave up, so the lists are read again when it does.
		if (!said) going.then(again);
		did = went === 'done' ? next : null;
		if (went !== 'done') failed = WENT[went];
		await tick();
		(bar ?? document.querySelector<HTMLElement>('main h1'))?.focus();
		await again();
		jobs--;
	}
	/** Changes a status only if it is still what this page shows, so two reviewers cannot undo each other by accident. Nothing goes public past a request that nobody here has seen. */
	const move = (id: string, from: Status, to: Status) => async (): Promise<Went> => {
		const since = Date.now();
		if (to === 'approved') {
			const { data, error } = await backend.from('requests').select('id').eq('story_id', id).eq('handled', false);
			if (error) return 'unsure';
			if (data.some((r) => !asked.some((a) => a.id === r.id))) return 'asked';
			// The page has said by now that it could not confirm this, so it must not happen behind their back.
			if (Date.now() - since > WAIT - 500) return 'unsure';
		}
		const { data, error } = await backend.from('stories').update({ status: to }).eq('id', id).eq('status', from).select('id');
		return error ? 'unsure' : data.length === 1 ? 'done' : 'no';
	};
	const mark = (id: string, handled: boolean) => async (): Promise<Went> => {
		const { data, error } = await backend.from('requests').update({ handled }).eq('id', id).eq('handled', !handled).select('id');
		return error ? 'unsure' : data.length === 1 ? 'done' : 'no';
	};
	const decide = (s: Seen, to: Status) =>
		act(move(s.id, s.status, to), { says: `${to === 'approved' ? 'Approved, and public now' : to === 'pending' ? 'Waiting again' : s.status === 'approved' ? 'Taken down' : 'Declined'}: “${headline(s)}”`, undo: move(s.id, to, s.status) });
	async function more() {
		if (busy) return;
		jobs++;
		const had = open.length;
		limit += PAGE;
		await refresh();
		jobs--;
		await tick();
		document.querySelectorAll<HTMLElement>('section[aria-labelledby=public] summary')[had]?.focus();
	}
	const finish = (a: Asked) => act(mark(a.id, true), { says: `Request closed. ${a.place_id ? 'The place is still on the site.' : a.story?.status === 'approved' ? 'The note is still public.' : a.story?.status === 'pending' ? 'The note is still waiting.' : 'The note is not public.'}`, undo: mark(a.id, false) });

	onMount(async () => {
		backend = db();
		Promise.allSettled(CITIES.map((c) => loadPlaces(c.slug))).then((all) => {
			places = new Map(all.flatMap((c) => (c.status === 'fulfilled' ? [...c.value.places] : [])));
			found = all.every((c) => c.status === 'fulfilled') ? 'all' : 'some';
		});
		await refresh();
	});
</script>

<svelte:head>
	<title>Review, plaza³</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#snippet where(id: string)}
	{const p = $derived(places.get(id))}
	<p class="where"><a href="/?place={id}" target="_blank">{p?.name ?? id}</a> <span class="quiet">{p ? [about(p), p.street].filter(Boolean).join(', ') : found === 'all' ? 'Not on the map' : found === 'coming' ? 'Looking it up' : 'We could not look this place up'}</span></p>
{/snippet}
{#snippet card(s: Seen)}
	{const words = $derived(around(s.body, s.quote))}
	{const parent = $derived(s.joins ? told.get(s.joins) : undefined)}
	{@render where(s.place_id)}
	<p class="words" dir="auto">{words[0]}<mark>{words[1]}</mark>{words[2]}</p>
	<dl>
		<dt>Moment</dt><dd>{says(s.moment)}</dd>
		{#if s.started}<dt>How it started</dt><dd dir="auto">{s.started}</dd>{/if}
		{#if when(s)}<dt>When</dt><dd>{when(s)}</dd>{/if}
		{#if s.joins}<dt>It followed</dt><dd>{parent ? `“${headline(parent)}”` : 'A note that is not on this page'}</dd>{/if}
		{#if s.checked}<dt>First look</dt><dd>{s.checked === 'clear' ? 'The model found nothing.' : s.checked === 'asked' ? 'The model did not answer.' : HELD[s.checked]}</dd>{/if}
		<dt>Sent</dt><dd>{sent(s.created_at)}{s.example ? '. Made-up example' : ''}</dd>
	</dl>
	{#if worrying(`${s.body}\n${s.started ?? ''}`)}<p class="note">The writer may be in danger or thinking about hurting themselves. We cannot write back. Think about whether being public could put them at risk.</p>{/if}
	{#if hint(s)}<p class="note">{hint(s)} Decline it if a stranger could work out who that is.</p>{/if}
{/snippet}
{#snippet asks(some: Asked[], kind: 'story' | 'place')}
	{#each some as a (a.id)}
		<div class="ask">
			<p><strong>{(REASONS[kind] as Record<string, string>)[a.reason] ?? a.reason}</strong> <span class="quiet">{sent(a.created_at)}</span></p>
			{#if a.note}<p class="written" dir="auto">{a.note}</p>{/if}
			<button class="pill soft" disabled={busy} onclick={() => finish(a)}>Close this request</button>
		</div>
	{/each}
{/snippet}

<main>
	<h1 tabindex="-1">Review</h1>
	{#if who === 'reviewer' || who === 'nobody'}<button class="link" disabled={busy} onclick={signOut}>Sign out</button>{/if}
	<div role="status">
		{#if did}
			<p class="did" tabindex="-1" bind:this={bar}>{did.says} {#if did.undo}<button class="pill white" disabled={busy} onclick={() => did?.undo && act(did.undo, { says: 'Put back as it was' })}>Undo</button>{/if}</p>
		{/if}
	</div>
	<p class="wrong" role="alert" hidden={!failed}>{failed}</p>

	{#if found === 'some'}<p class="wrong">Some places did not load, so only their ids are shown. Reload the page to try again.</p>{/if}

	{#if who === 'looking'}
		<p>Loading</p>
	{:else if who === 'broken'}
		<p>We could not reach the notes.</p>
		<button class="pill soft" onclick={() => location.reload()}>Try again</button>
	{:else if who === 'nobody'}
		<p>This account cannot review notes.</p>
	{:else if who === 'out'}
		<form onsubmit={signIn}>
			<div><label class="label" for="email">Email</label><input id="email" class="field" type="email" autocomplete="username" required bind:value={email} /></div>
			<div><label class="label" for="password">Password</label><input id="password" class="field" type="password" autocomplete="current-password" required bind:value={password} /></div>
			<button class="pill" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
		</form>
	{:else}
		{#if aboutStories.length}
			<section aria-labelledby="removal">
				<h2 id="removal">Asked to remove</h2>
				{#each aboutStories as { story: s, asks: some } (s.id)}
					<article aria-label="“{headline(s)}”">
						{@render card(s)}
						{@render asks(some, 'story')}
						{#if s.status === 'approved'}<div class="row"><button class="pill" disabled={busy} onclick={() => decide(s, 'declined')}>Take down</button></div>
						{:else}<p class="quiet">This note is not public.</p>{/if}
					</article>
				{/each}
			</section>
		{/if}
		{#if aboutPlaces.length}
			<section aria-labelledby="places">
				<h2 id="places">Not a place to stay</h2>
				<p class="quiet">Closing a request does not take the place off the site. Adding it to scripts/left-out.json does.</p>
				{#each aboutPlaces as a (a.id)}<article>{@render where(a.place_id!)}{@render asks([a], 'place')}</article>{/each}
			</section>
		{/if}
		<section aria-labelledby="waiting">
			<h2 id="waiting">Waiting</h2>
			{#each waiting as s (s.id)}
				{const mine = $derived(asked.filter((a) => a.story_id === s.id))}
				<article aria-label="“{headline(s)}”">
					{@render card(s)}
					{@render asks(mine, 'story')}
					<div class="row">
						<button class="pill" disabled={busy} onclick={() => decide(s, 'approved')}>Approve</button>
						<button class="pill soft" disabled={busy} onclick={() => decide(s, 'declined')}>Decline</button>
					</div>
				</article>
			{:else}<p>Nothing is waiting.</p>{/each}
			{#if waiting.length === PAGE}<p class="quiet">More will show once these are read.</p>{/if}
		</section>
		<section aria-labelledby="public">
			<h2 id="public">Public</h2>
			{#each open as s (s.id)}
				<details>
					<summary>“{headline(s)}”</summary>
					{@render card(s)}
					<div class="row"><button class="pill soft" disabled={busy} onclick={() => decide(s, 'declined')}>Take down</button></div>
				</details>
			{:else}<p>Nothing is public yet.</p>{/each}
			{#if open.length === limit}<button class="pill soft" disabled={busy} onclick={more}>Show more</button>{/if}
		</section>
		{#if declined.length}
			<section aria-labelledby="declined">
				<h2 id="declined">Declined or taken down</h2>
				{#each declined as s (s.id)}
					<details>
						<summary>“{headline(s)}”</summary>
						{@render card(s)}
						<div class="row"><button class="pill soft" disabled={busy} onclick={() => decide(s, 'pending')}>Put back to waiting</button></div>
					</details>
				{/each}
			</section>
		{/if}
	{/if}
</main>

<style>
	main { max-width: 760px; padding: 18px var(--edge) 64px; }
	h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.045em; margin-bottom: 16px; }
	section { margin-top: 36px; }
	h2 { margin-bottom: 14px; }
	form { display: grid; gap: 16px; justify-items: start; max-width: 380px; margin-top: 16px; }
	form div { width: 100%; }
	article { margin-bottom: 18px; padding: 20px 22px; border-radius: 28px; border: 2px solid var(--soft); }
	.where { font-weight: 750; font-size: 19px; }
	.where a { display: inline-flex; align-items: center; min-height: 44px; }
	.where span { display: block; font-weight: 450; font-size: 16px; }
	.quiet { color: var(--quiet); }
	article > .quiet { margin-top: 12px; }
	h2 + .quiet { margin-bottom: 14px; }
	.words { margin: 12px 0; font-size: 21px; line-height: 1.4; }
	.words, .written, dd { white-space: pre-wrap; overflow-wrap: anywhere; }
	mark { background: #ffcf45; color: inherit; }
	dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 16px; margin: 0; }
	dt { color: var(--quiet); }
	dd { margin: 0; }
	.note { margin-top: 12px; padding: 12px 16px; border-radius: 18px; background: var(--pink); font-weight: 600; overflow-wrap: anywhere; }
	.ask { display: grid; gap: 8px; justify-items: start; margin-top: 14px; padding: 14px 16px; border-radius: 18px; background: var(--soft); }
	.ask .pill { background: #fff; }
	.row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
	.did { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; margin: 12px 0; padding: 14px 18px; border-radius: 24px; background: var(--pink); font-weight: 600; overflow-wrap: anywhere; }
	details { border-top: 2px solid var(--soft); padding: 4px 0; }
	details[open] { padding-bottom: 20px; }
	summary { min-height: 44px; padding: 10px 0; font-weight: 600; cursor: pointer; overflow-wrap: anywhere; }
</style>
