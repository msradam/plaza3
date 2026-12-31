<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { CITIES } from '#lib/city.ts';
	import { MOMENT_KEYS, MOMENTS } from '#lib/moments.ts';
	import type { PageProps } from './$types';
	import { heard, put, QUESTIONS, verdict, type Got } from './questions.ts';

	let { data, form }: PageProps = $props();
	let checking = $state(false);
	/** What this browser got back for each of the questions, once somebody asks. */
	let got = $state<Got[]>([]);
	let asking = $state(false);
	async function ask() {
		if (asking) return;
		asking = true;
		got = [];
		// One after the other, so that the answers arrive in the order they are read.
		for (const q of QUESTIONS) got.push(await put(q));
		asking = false;
	}
	/** How many answers are in, and how many are what was promised. A broken promise is said first. */
	const tally = $derived.by(() => {
		const n = (is: string) => got.filter((g, i) => verdict(QUESTIONS[i], g).is === is).length, all = QUESTIONS.length;
		if (asking) return `${got.length} of ${all} answered so far.`;
		return `${n('broken') ? `${n('broken')} of ${all} did not answer as promised. ` : ''}${n('kept')} of ${all} answered as promised.${n('silent') ? ' The database did not answer the rest just now.' : ''} Each answer is under its question.`;
	});
</script>

<svelte:head>
	<title>About, plaza³</title>
	<meta name="description" content="How plaza³ (plaza cubed) works, what is stored, the eight moods and where the data comes from." />
	<meta property="og:title" content="About plaza³" />
	<meta property="og:description" content="How it works, what is stored, and where the data comes from." />
	<meta property="og:url" content="{page.url.origin}/about" />
	<meta property="og:image" content="{page.url.origin}/og.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<main>
	<h1>About</h1>
	<p class="big">A little thing to try, somewhere you can walk in.</p>
	<!-- The page is long, and what it can prove is far down it. Each link says what its heading says. -->
	<nav aria-label="On this page">
		<a class="link" href="#guess">How we guess your mood</a>
		<a class="link" href="#stored">What is stored</a>
		<a class="link" href="#built">How it is built</a>
		<a class="link" href="#ask">Ask the database yourself</a>
		<a class="link" href="#rules">What the safety model is told</a>
		{#if data.tryIt}<a class="link" href="#try">Try the note check</a>{/if}
		<a class="link" href="#sources">Sources</a>
	</nav>
	<p>Press “Surprise me” and plaza³ picks a place in your city that is open now, with something small to try there. We wrote the suggestions. Nobody checks whether you did them. It knows {CITIES.length} cities: {new Intl.ListFormat('en', { type: 'conjunction' }).format(CITIES.map((c) => c.name.replace(' and ', ' with ')))}. If you go, you can leave a note for the next person.</p>
	<p>When somebody follows a note, has the same kind of moment in another place and writes about it, a string joins the two notes on the map. If you see a note marked “Made-up example”, plaza³ invented it to show what a note looks like, and it never gets a string.</p>

	<p>plaza³ is made by one person, <a href="https://github.com/msradam">msradam</a>. The <a href="https://github.com/msradam/plaza3">code is open</a>.</p>

	<h2 id="guess">How we guess your mood</h2>
	<p>When you type what you are in the mood for, the word model is loaded into the page. It is a small model we trained: 3,000 words and pairs, each with a weight for every mood. It adds up the weights of the words it finds in what you typed, to see which of the eight moods they lean to. It can be wrong, and you can press the other mood when two are close. The words you type are never sent anywhere.</p>
	<p>If what you type sounds like you are in danger, the page shows the 988 number instead of a place. That is a list of phrases too, and it will miss some. You can <a href="tel:988">call</a> or <a href="sms:988">text</a> 988 at any hour in the US, whatever this page says.</p>
	<p>The places have moods too. For those we trained an open 0.8B model, once and offline. It learned from the average scores that two larger open models, Gemma and Muse, gave to public reviews of New York places, written up to 2021. Then it read reviews of about 2,300 of our cafes, bookshops, libraries and game cafes, and we kept only the averages. Museums, galleries, record shops and nearly all bars have no moods yet. It never sees what you type. No review text is on this site, and that model does not run here. When a mood has no good match we pick from everything that is open.</p>

	<h2 id="mentioned">What people have mentioned</h2>
	<p>We counted words like cat, fireplace and pool table in public reviews from 2021 and before, with a fixed list and no AI. A thing is named only when at least three reviews of the same place bring it up, one of them from 2016 or later. Take it as a hint, since cats retire and couches wear out. We do not show the reviews, stars or who wrote them. Seats outside and wifi come from OpenStreetMap instead.</p>

	<h2>Things close by</h2>
	<p>Murals, sculptures, statues, fountains, clocks, views and little free libraries come from OpenStreetMap too. We name one when it is about three minutes away on foot, measured in a straight line. We leave out memorials and anything we know is indoors or behind a ticket. Murals get painted over, so it may be gone. Wheelchair access, stairs and kinds of food are also as the map lists them, so check with the place if it matters.</p>

	<h2>How a place earns its dot</h2>
	<p>Anybody can walk in and stay a while, without booking or belonging. We work that out from OpenStreetMap, so takeaway counters, big chains, school libraries, members’ clubs, airports and anything inside a zoo or aquarium are left out, though a few mistakes will slip through. Many bars are 21 and over, and some museums charge, so the card says so. Outdoor chess tables are on the map but never picked, because nobody lists their hours.</p>

	<h2 id="stored">What is stored</h2>
	<p>A note keeps the place, your words, the line you put on the cover, the mood they lean to, how and when it started if you say, the time you sent it and the note you followed. With it we keep what the safety model said, the code of the rules it was given and the model’s name. There is no name, email or account.</p>
	<p>An open safety model, gpt-oss-safeguard on Amazon Bedrock, reads your note first, and gets only your words. If it finds nothing wrong, the note is public at once. Anything it doubts is not put up, and you are told why. If the model cannot be reached, the note is not put up either. Nobody approves notes by hand. If you ask us to remove a note or tell us about a place, we store your reason and note, and only the people who look after the site see them.</p>
	<p>This browser keeps your saved places, your little plans, and a copy of your note for up to 14 days. An unfinished note and what you said you were in the mood for are kept until you close the tab. Nearby and Places near me use your location inside the page only, and forget it when you leave. Their miles are in a straight line, so a river may be in the way.</p>
	<p>The streets on the map come from OpenFreeMap. Your browser asks it for the part of the map on your screen, so it can see your internet address and roughly which area you are looking at. It gets nothing you typed and not your location.</p>
	<p>To stop one person sending hundreds of notes, we turn your internet address into a code that changes every day and keep the code with the hour. Codes older than two days are deleted the next time anybody sends something. We do not store the address itself with it, and the code is never stored with your note. The company that hosts this site may keep addresses in its own logs of visits. It also sets one cookie, so that a page you have open keeps working when we put up a new version. The cookie names that version, is the same for everybody, and is gone after a day.</p>

	<h2>Taking a note down</h2>
	<p>Every note has “Ask us to remove this” under it, for whoever wrote it, the place, or anybody described in it. Asking hides the note at once.</p>

	<h2>Opening times</h2>
	<p>Opening times come from OpenStreetMap and may be out of date. When nobody has checked them or changed the map entry for two years, the card says how old they are. When we cannot read them, we say that we are not sure, we never send you there by surprise, and we offer no times for later. On a public holiday we go by the usual hours, leave out libraries and places that say they close, and ask you to check first.</p>

	<h2>The eight moods</h2>
	<table>
		<thead><tr><th scope="col">What you want</th><th scope="col">What happened</th><th scope="col">Name in the study it comes from</th></tr></thead>
		<tbody>
			{#each MOMENT_KEYS as m (m)}<tr><th scope="row">{MOMENTS[m].wants}</th><td>{MOMENTS[m].says}</td><td>{MOMENTS[m].paper}</td></tr>{/each}
		</tbody>
	</table>
	<p>They come from a study by <a href="https://doi.org/10.4018/ijthi.293201">Langlais and Vaux (2022)</a>, CC BY. The study found nine traits of a third place and tested them on four social networks: Facebook, Snapchat, Instagram and Twitter. It did not test cafes. We borrowed eight of the nine and wrote our own questions for cafes and shops. Nobody has tested those on places, so take them as a playful way to choose.</p>

	<h2 id="built">How it is built</h2>
	<p>plaza³ runs on AWS Amplify. Amplify serves the pages, keeps the notes in its Postgres database, and signs in the person who looks after the site. A safety model on Amazon Bedrock reads each new note. The database itself decides who may read what, and visitors get approved notes and nothing else. The places and their moods are plain files, so Surprise me and the map still work when the database is asleep. How to run it yourself is <a href="https://github.com/msradam/plaza3#run-it">with the code</a>.</p>
	<p id="ask">You do not have to take our word for that. Here are five things any browser can ask the database with the key that every page of this site carries, and the line of the database’s own rules that answers each. Your browser sends them itself, and they do not pass through our server.</p>
	<button class="pill soft ask" aria-disabled={asking} onclick={ask}>{asking ? 'Asking' : 'Ask the database yourself'}</button>
	<!-- The answers land far below the button, one under each question, so the count is said here. -->
	<div role="status">{#if got.length}<p class="said">{tally}</p>{/if}</div>
	<p class="quiet plain">Asking needs JavaScript. Without it, this is what the database answers.</p>
	<ol class="asked">
		{#each QUESTIONS as q, i (q.path)}
			{const said = $derived(got[i] && verdict(q, got[i]))}
			<li>
				<strong>{q.asks}</strong>
				<code>{q.method} {q.path}{#if q.body}<br />{JSON.stringify(q.body)}{/if}</code>
				<p>It should answer: {q.expect}</p>
				<p>{q.rule}</p>
				{#if q.safe}<p>{q.safe}</p>{/if}
				<p class="quiet">The line that answers, from <a href="https://github.com/msradam/plaza3/blob/main/migrations/{q.file}">{q.file}</a>:</p>
				<code>{q.sql}</code>
				<div role="status">{#if said}<p class={['said', { broken: said.is === 'broken' }]}>Your browser got: {heard(got[i])} {said.says}</p>{/if}</div>
			</li>
		{/each}
	</ol>

	<h2 id="rules">What the safety model is told</h2>
	<p>The safety model takes its rules from us with every note. These are the rules, word for word. This page prints them from the same line of code that the server sends, so the two cannot differ. {#if data.model}The model is {data.model}, an open model that Amazon Bedrock runs.{/if}</p>
	<pre>{data.rules}</pre>
	<p>“How this was checked”, under a note you leave, names these rules by the code <b>{data.code}</b>, next to the model’s name. The code is the first 8 characters of the SHA-256 of the rules above, so one changed letter gives another code.</p>
	{#if data.model}
		<details>
			<summary>The exact request for one note</summary>
			<pre>{data.sent}</pre>
		</details>
		<p>To ask for yourself, put your own words where it says {data.words} and POST it to /v1/chat/completions on Amazon Bedrock’s bedrock-mantle endpoint with an AWS account of your own, or to any other service that runs this open model. You then have the same rules and the same open model, and the answer may still differ from ours.</p>
	{/if}

	{#if data.tryIt}
		<h2 id="try">Try the note check</h2>
		<p>Type one or two sentences, as if you were leaving a note. The server looks for contact details, then asks the same safety model on Amazon Bedrock that reads every real note, and tells you what it said and how long it took.</p>
		<!-- Works as a plain form post. With scripts the answer arrives in place and the words stay in the box. -->
		<form method="POST" action="?/check#try" {@attach enhance(() => { checking = true; return async ({ update }) => { await update({ reset: false }); checking = false; }; })}>
			<label class="label" for="words">A note to check</label>
			<textarea id="words" name="words" class="field" rows="3" dir="auto" required minlength="15" maxlength="400" aria-describedby="kept" value={form?.words ?? ''}></textarea>
			<button class="pill" aria-disabled={checking}>{checking ? 'Checking' : 'Check it'}</button>
		</form>
		<div role="status">
			{#if form?.answer}
				<p class="said">{form.answer}</p>
				{#if form.heavy}<p class="said">If things are hard right now, you do not have to be alone with it. <a href="tel:988">Call</a> or <a href="sms:988">text</a> 988 at any hour in the US. It is free.</p>{/if}
			{/if}
		</div>
		<p id="kept" class="quiet">Your words go to the model and come back with its answer. We do not keep them, and no note is made. We do count the try, under the same daily code of your internet address that counts notes, so one connection gets five tries an hour and fifteen a day. All visitors together get 200 a day, because each try is a paid call to the model.</p>
	{/if}

	<h2 id="sources">Sources</h2>
	<ul>
		<li>Places and map: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ODbL, with tiles from <a href="https://openfreemap.org">OpenFreeMap</a>. The positions of landmarks come from Wikipedia.</li>
		<li>Moods of places and what people have mentioned: averages and counts from Google Local Data 2021, UC San Diego (Li, Shang and McAuley 2022; Yan et al. 2023).</li>
		<li>The cover that changes while you type was inspired by <a href="https://github.com/anishfn/shapeshift">ShapeShift</a> by Anish Gupta.</li>
	</ul>
</main>

<style>
	main { max-width: calc(68ch + 2 * var(--edge)); padding: 18px var(--edge) 64px; }
	h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.04em; margin-bottom: 24px; }
	.big { font-size: 24px; font-weight: 600; line-height: 1.25; }
	/* At this size a heading's first line sits on the same line as the text beside it. */
	h2 { margin-top: 36px; font-size: 26px; }
	nav { display: flex; flex-wrap: wrap; gap: 0 20px; margin-top: 14px; font-size: 15px; }
	/* A heading that was jumped to keeps a little air above it. */
	[id] { scroll-margin-top: 18px; }
	p, li { margin-top: 10px; text-wrap: pretty; }
	li:first-child { margin-top: 0; }
	ul { margin-top: 10px; }
	form { display: grid; justify-items: start; gap: 12px; margin-top: 16px; }
	form .label { margin-bottom: -6px; }
	textarea { resize: none; field-sizing: content; min-height: 98px; max-height: 240px; }
	[role='status']:has(p) { margin-top: 16px; padding: 14px 16px; border-radius: 18px; background: var(--soft); }
	.said { margin-top: 0; font-weight: 600; }
	.said + .said { margin-top: 8px; font-weight: 450; }
	.said a { font-weight: 700; padding: 10px 0; }
	.ask { justify-self: start; margin-top: 16px; }
	/* A button that could do nothing is not shown, and a line says so in its place. */
	.plain { display: none; }
	@media (scripting: none) {
		.ask { display: none; }
		.plain { display: block; }
	}
	.asked { margin-top: 16px; padding-left: 1.4em; }
	.asked li { margin-top: 28px; }
	.asked li::marker { font-size: 21px; font-weight: 750; }
	.asked strong { display: block; font-size: 21px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; text-wrap: balance; }
	/* The one typeface, in an outline, so that a filled box is always an answer. A long address breaks where it must. */
	pre { white-space: pre-wrap; }
	details { margin-top: 10px; }
	summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	details pre { margin-top: 0; }
	code, pre { display: block; margin-top: 10px; padding: 9px 13px; border: 2px solid var(--soft-hover); border-radius: 16px; font: inherit; font-size: 15px; font-weight: 550; overflow-wrap: anywhere; }
	.asked .quiet + code { margin-top: 6px; }
	/* A promise that did not hold is the one loud thing on this page. */
	[role='status']:has(.broken) { background: var(--pink); }
	.broken { font-size: 21px; font-weight: 750; }
	.quiet { color: var(--quiet); font-size: 15px; }
	table { width: 100%; margin-top: 10px; border-collapse: collapse; }
	th, td { text-wrap: pretty; padding: 6px 12px 6px 0; text-align: left; vertical-align: top; overflow-wrap: break-word; }
	tbody th { font-weight: 450; }
	@media (max-width: 374px) { th, td { padding-right: 8px; font-size: 14px; } }
	@media (min-width: 700px) { th, td { padding-right: 20px; } }
	/* Headings beside what they are about, where there is room. */
	@media (min-width: 1000px) {
		main { display: grid; grid-template-columns: 17em minmax(0, 66ch); column-gap: 40px; max-width: none; align-content: start; }
		main > * { grid-column: 2; }
		main > h1, main > h2 { grid-column: 1; }
		main > h1 { grid-row: span 4; }
		main > h2 { text-wrap: balance; }
		main > h2 + * { margin-top: 40px; }
		/* Its first row has room of its own above the words. */
		main > h2 + table { margin-top: 34px; }
	}
</style>
