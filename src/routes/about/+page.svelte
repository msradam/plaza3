<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { CITIES } from '#lib/city.ts';
	import { MOMENT_KEYS, MOMENTS } from '#lib/moments.ts';
	import type { PageProps } from './$types';
	import { did, heard, put, QUESTIONS, verdict, type Got } from './questions.ts';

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
	/** How each answer is to be read, against the rule its question names. */
	const reads = $derived(got.map((g, i) => verdict(QUESTIONS[i], g)));
	/** Said once, when the last answer is in: how many are what was promised. A broken promise is said first, and silence is never counted as a promise kept. */
	const tally = $derived.by(() => {
		if (asking || !got.length) return null;
		const n = (is: string) => reads.filter((r) => r.is === is).length, all = QUESTIONS.length;
		if (n('silent') === all) return { loud: false, says: 'The database did not answer just now, which says nothing about its rules. Please try again in a minute.' };
		return { loud: n('broken') > 0, says: `${n('broken') ? `${n('broken')} of ${all} did not answer as promised. ` : ''}${n('kept')} of ${all} answered as promised.${n('silent') ? ' The database did not answer the rest just now.' : ''}` };
	});
	const REPO = 'https://github.com/msradam/plaza3';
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
	<!-- The page is long, and what it can prove is partway down it. Each link says what its heading says. The parts left out here are linked from the part they belong to. -->
	<nav aria-label="On this page">
		<a class="link" href="#browser">What stays in your browser</a>
		<a class="link" href="#stored">What the server stores</a>
		<a class="link" href="#checked">How a note is checked</a>
		{#if data.tryIt}<a class="link" href="#try">Try the note check</a>{/if}
		<a class="link" href="#ask">Ask the database yourself</a>
		<a class="link" href="#again">Run a draw again</a>
		<a class="link" href="#sources">Sources and limits</a>
		<a class="link" href="#built">How it is built</a>
	</nav>
	<p class="lead">Press “Surprise me” and plaza³ picks a place in your city that is open now, with something small to try there. If you go, you can leave a note for the next person.</p>
	<p>We wrote the suggestions. Nobody checks whether you did them. It knows {CITIES.length} cities: {new Intl.ListFormat('en', { type: 'conjunction' }).format(CITIES.map((c) => c.name.replace(' and ', ' with ')))}.</p>
	<details>
		<summary>Strings between notes, and made-up examples</summary>
		<p>When somebody follows a note, has the same kind of moment in another place and writes about it, a string joins the two notes on the map. If you see a note marked “Made-up example”, plaza³ invented it to show what a note looks like, and it never gets a string.</p>
	</details>

	<h2 id="browser">What stays in your browser</h2>
	<p class="lead">What you type and where you are never leave this browser. The draw is made here, and your saved plans are kept here.</p>
	<p>When you type what you are in the mood for, a small word model is loaded into the page and reads your words there. The words you type are never sent anywhere. <a href="#guess">How we guess your mood</a></p>
	<p>Nearby and Places near me use your location inside the page only, and forget it when you leave.</p>
	<p>Surprise me draws in the page, from the list of places the page has loaded. Without JavaScript the server draws instead, from the same files.</p>
	<p>This browser keeps your saved places, your little plans, and a copy of your note for up to 14 days. An unfinished note and what you said you were in the mood for are kept until you close the tab.</p>
	<p>“Watch it on the map”, under a card, shows that same draw a step at a time. Every place is a dot, and each step fades the ones it left out. The counts on the map are the counts on the card.</p>
	<p>“A place for two” makes a link for somebody who starts somewhere else. It holds a neighborhood and a number of minutes for each of you, after the # in the address, which no browser sends to a server. You both get the same card.</p>
	<p class="quiet">The streets on the map come from OpenFreeMap. Your browser asks it for the part of the map on your screen, so it can see your internet address and roughly which area you are looking at. It gets nothing you typed and not your location.</p>

	<h2 id="stored">What the server stores</h2>
	<p class="lead">The server stores the notes people leave, and what they send when they ask us to remove a note or tell us about a place.</p>
	<p>A note keeps the place, your words, the line you put on the cover, the mood they lean to, how and when it started if you say, the time you sent it and the note you followed. With it we keep what the safety model said, the code of the rules it was given and the model’s name. There is no name, email or account.</p>
	<p>Every note has “Ask us to remove this” under it, for whoever wrote it, the place, or anybody described in it. Asking hides the note at once. If you ask us to remove a note or tell us about a place, we store your reason and note, and only the people who look after the site see them.</p>
	<details>
		<summary>Your internet address, and the one cookie</summary>
		<p>To stop one person sending hundreds of notes, we turn your internet address into a code that changes every day and keep the code with the hour. Codes older than two days are deleted the next time anybody sends something. We do not store the address itself with it, and the code is never stored with your note.</p>
		<p>The company that hosts this site may keep addresses in its own logs of visits. It also sets one cookie, so that a page you have open keeps working when we put up a new version. The cookie names that version, is the same for everybody, and is gone after a day.</p>
	</details>

	<h2 id="checked">How a note is checked</h2>
	<p class="lead">An open safety model, gpt-oss-safeguard on Amazon Bedrock, reads your note first, and gets only your words.</p>
	<p>If it finds nothing wrong, the note is public at once. Anything it doubts is not put up, and you are told why. If the model cannot be reached, the note is not put up either. Nobody approves notes by hand. <a href="#rules">The rules it is given, word for word</a></p>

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

	<h2 id="ask">Ask the database yourself</h2>
	<p class="lead">Your browser can put five questions to the site’s database itself, and show what comes back.</p>
	<p>They go straight to the database with the key that every page of this site carries, and do not pass through our server. Each line opens to show the request, what came back and the rule that decides it.</p>
	<button class="pill soft ask" aria-disabled={asking} onclick={ask}>{asking ? 'Asking' : 'Ask the database yourself'}</button>
	<!-- Said once, when all five are in. The answers themselves are in the list, which is not read out as it fills. -->
	<div role="status" class="tally">{#if tally}<p class={['said', { loud: tally.loud }]}>{tally.says}</p>{/if}</div>
	<p class="quiet plain">Asking needs JavaScript. Without it, open a line to read what the database should answer.</p>
	<ol class="asked">
		{#each QUESTIONS as q, i (q.path)}
			{const g = $derived(got[i])}
			{const read = $derived(reads[i])}
			<li>
				<details>
					<!-- What was tried, then what the database did, then the status and code it sent. All three are read from the answer. -->
					<summary>
						<span class="tried">{q.asks}</span>
						{#if g}
							<span class="did">{did(g)}</span>
							<span class="heard">{heard(g)}</span>
							{#if read?.is === 'broken'}<span class="broken">{read.says}</span>{/if}
						{/if}
					</summary>
					<code>{q.method} {q.path}{#if q.body}<br />{JSON.stringify(q.body)}{/if}</code>
					{#if read?.is !== 'kept'}<p>It should answer: {q.expect}</p>{/if}
					{#if g?.status}
						<p class="quiet">What came back:</p>
						<code>HTTP {g.status}{#if g.body}<br />{g.body}{/if}</code>
					{/if}
					<p>{q.rule}</p>
					{#if q.safe}<p>{q.safe}</p>{/if}
					<p class="quiet">The line that decides, in <a href="{REPO}/blob/main/migrations/{q.file}#L{q.line}">{q.file}, line {q.line}</a>:</p>
					<code>{q.sql}</code>
				</details>
			</li>
		{/each}
	</ol>
	<p class="quiet">These five are examples of the rules and not proof of all of them. A <a href="{REPO}/blob/main/tests/policies.test.ts">test in the repository</a> reads the policies and grants from the database’s own catalog, loosens them one at a time in a throwaway copy, and fails when a loosening is neither caught nor written down as harmless with the reason. <a href="{REPO}/blob/main/docs/evidence/loosened.txt">What it printed</a></p>

	<h2 id="again">Run a draw again</h2>
	<p class="lead">Anybody can run a draw again and get the same place, when nothing private had a part in it.</p>
	<p>“How this was picked”, under a card, counts how many places there were and how many were left after each step. For such a draw it ends with the seed, the minute and where the draw started. “Deal it again here” deals it afresh in your browser and says whether the same place and the same counts came out. With the code, <code class="in">node scripts/redeal.ts</code> deals it from the files of places alone.</p>
	<p>When where you are, a mood, the words you typed or the places this device was dealt before had a part, the card says so and gives no code for the draw, because those stay on the device.</p>

	<h2 id="sources">Sources and limits</h2>
	<p class="lead">Places and opening times come from OpenStreetMap, and may be out of date.</p>
	<p>When nobody has checked the opening times or changed the map entry for two years, the card says how old they are. Miles are in a straight line. Minutes on foot are counted at 25 to the mile along that line, which leaves room for street corners, and a river may still be in the way.</p>
	<details>
		<summary>Opening times we cannot read, and holidays</summary>
		<p>When we cannot read them, we say that we are not sure, we never send you there by surprise, and we offer no times for later. On a public holiday we go by the usual hours, leave out libraries and places that say they close, and ask you to check first.</p>
	</details>
	<details>
		<summary>How a place earns its dot</summary>
		<p>Anybody can walk in and stay a while, without booking or belonging. We work that out from OpenStreetMap, so takeaway counters, big chains, school libraries, members’ clubs, airports and anything inside a zoo or aquarium are left out, though a few mistakes will slip through. Many bars are 21 and over, and some museums charge, so the card says so. Outdoor chess tables are on the map but never picked, because nobody lists their hours.</p>
	</details>
	<details>
		<summary>Things close by</summary>
		<p>Murals, sculptures, statues, fountains, clocks, views and little free libraries come from OpenStreetMap too. We name one when it is about three minutes away on foot, measured in a straight line. We leave out memorials and anything we know is indoors or behind a ticket. Murals get painted over, so it may be gone. Wheelchair access, stairs and kinds of food are also as the map lists them, so check with the place if it matters.</p>
	</details>
	<ul>
		<li>Places and map: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ODbL, with tiles from <a href="https://openfreemap.org">OpenFreeMap</a>. The positions of landmarks come from Wikipedia.</li>
		<li>Moods of places and what people have mentioned: averages and counts from Google Local Data 2021, UC San Diego (Li, Shang and McAuley 2022; Yan et al. 2023).</li>
		<li>The cover that changes while you type was inspired by <a href="https://github.com/anishfn/shapeshift">ShapeShift</a> by Anish Gupta.</li>
	</ul>

	<h2 id="guess">How we guess your mood</h2>
	<p class="lead">A small model we trained reads what you type, in the page. It can be wrong, and you can press the other mood when two are close.</p>
	<p>It is 3,000 words and pairs, each with a weight for every mood. It adds up the weights of the words it finds in what you typed, to see which of the eight moods they lean to.</p>
	<p>If what you type sounds like you are in danger, the page shows the 988 number instead of a place. That is a list of phrases too, and it will miss some. You can <a href="tel:988">call</a> or <a href="sms:988">text</a> 988 at any hour in the US, whatever this page says.</p>
	<details>
		<summary>How the places got their moods</summary>
		<p>The places have moods too. For those we trained an open 0.8B model, once and offline. It learned from the average scores that two larger open models, Gemma and Muse, gave to public reviews of New York places, written up to 2021. Then it read reviews of about 2,300 of our cafes, bookshops, libraries and game cafes, and we kept only the averages. Museums, galleries, record shops and nearly all bars have no moods yet. It never sees what you type. No review text is on this site, and that model does not run here. When a mood has no good match we pick from everything that is open.</p>
	</details>
	<details>
		<summary>The eight moods, and the study they come from</summary>
		<table>
			<thead><tr><th scope="col">What you want</th><th scope="col">What happened</th><th scope="col">Name in the study it comes from</th></tr></thead>
			<tbody>
				{#each MOMENT_KEYS as m (m)}<tr><th scope="row">{MOMENTS[m].wants}</th><td>{MOMENTS[m].says}</td><td>{MOMENTS[m].paper}</td></tr>{/each}
			</tbody>
		</table>
		<p>They come from a study by <a href="https://doi.org/10.4018/ijthi.293201">Langlais and Vaux (2022)</a>, CC BY. The study found nine traits of a third place and tested them on four social networks: Facebook, Snapchat, Instagram and Twitter. It did not test cafes. We borrowed eight of the nine and wrote our own questions for cafes and shops. Nobody has tested those on places, so take them as a playful way to choose.</p>
	</details>

	<h2 id="mentioned">What people have mentioned</h2>
	<p class="lead">We counted words like cat, fireplace and pool table in public reviews from 2021 and before, with a fixed list and no AI.</p>
	<p>A thing is named only when at least three reviews of the same place bring it up, one of them from 2016 or later. Take it as a hint, since cats retire and couches wear out. We do not show the reviews, stars or who wrote them. Seats outside and wifi come from OpenStreetMap instead.</p>

	<h2 id="rules">What the safety model is told</h2>
	<p class="lead">The safety model takes its rules from us with every note. These are the rules, word for word.</p>
	<p>This page prints them from the same line of code that the server sends, so the two cannot differ. {#if data.model}The model is {data.model}, an open model that Amazon Bedrock runs.{/if}</p>
	<pre>{data.rules}</pre>
	<p>“How this was checked”, under a note you leave, names these rules by the code <b>{data.code}</b>, next to the model’s name. The code is the first 8 characters of the SHA-256 of the rules above, so one changed letter gives another code.</p>
	{#if data.model}
		<details>
			<summary>The exact request for one note</summary>
			<pre>{data.sent}</pre>
		</details>
		<p>To ask for yourself, put your own words where it says {data.words} and POST it to /v1/chat/completions on Amazon Bedrock’s bedrock-mantle endpoint with an AWS account of your own, or to any other service that runs this open model. You then have the same rules and the same open model, and the answer may still differ from ours.</p>
	{/if}

	<h2 id="built">How it is built</h2>
	<h3>Your browser</h3>
	<p>The places and their moods are plain files. The page loads them and makes the draw, so Surprise me and the map still work when the database is asleep.</p>
	<h3>The Amplify app</h3>
	<p>plaza³ runs on AWS Amplify. Amplify serves the pages, keeps the notes in its Postgres database, and signs in the person who looks after the site.</p>
	<h3>Postgres</h3>
	<p>The database itself decides who may read what, and visitors get approved notes and nothing else. A note gets in only through one function, which wants a key that our server has and your browser does not.</p>
	<h3>Amazon Bedrock</h3>
	<p>A safety model on Amazon Bedrock reads each new note.</p>
	<p class="lead">plaza³ is made by one person, <a href="https://github.com/msradam">msradam</a>. The <a href={REPO}>code is open</a>, and how to run it yourself is <a href="{REPO}#run-it">with the code</a>.</p>
</main>

<style>
	main { max-width: calc(68ch + 2 * var(--edge)); padding: 18px var(--edge) 64px; }
	h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.04em; margin-bottom: 24px; }
	.big { font-size: 24px; font-weight: 600; line-height: 1.25; }
	/* At this size a heading's first line sits on the same line as the text beside it. */
	h2 { margin-top: 36px; font-size: 26px; }
	/* A part of the last heading, said in the weight of a row's title. */
	h3 { margin: 18px 0 0; font-size: 17px; font-weight: 750; line-height: 1.2; letter-spacing: -0.02em; }
	h3 + p { margin-top: 2px; }
	/* Who made it, and where the code is, stands clear of the last part. */
	h3 ~ .lead { margin-top: 18px; }
	nav { display: flex; flex-wrap: wrap; gap: 0 20px; margin-top: 14px; font-size: 15px; }
	/* A heading that was jumped to keeps a little air above it. */
	[id] { scroll-margin-top: 18px; }
	p, li { margin-top: 10px; text-wrap: pretty; }
	li:first-child { margin-top: 0; }
	ul { margin-top: 10px; }
	/* Each part opens with one line in ink. What follows is quiet, and small print is small. */
	main > p, details > p, ul, td { color: var(--quiet); }
	main > .big, .lead { color: var(--ink); }
	.lead { font-weight: 600; }
	p b { color: var(--ink); }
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
	/* Five lines, each with what was tried and then what the database did. A long address breaks where it must. */
	.asked { margin-top: 16px; padding-left: 1.4em; overflow-wrap: anywhere; }
	.asked li { margin-top: 0; border-top: 2px solid var(--soft); }
	.asked li:last-child { border-bottom: 2px solid var(--soft); }
	.asked li::marker { font-weight: 600; }
	.asked details { margin-top: 0; }
	.asked [open] { padding-bottom: 16px; }
	.asked summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 2px 12px; padding: 11px 0; font-weight: 450; text-decoration: none; }
	.asked summary::after { grid-area: 1 / 2; margin: 4px 3px 0 0; }
	.asked [open] > summary::after { margin-top: 9px; }
	.tried { font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
	.asked summary:hover .tried { text-decoration-thickness: 2.5px; }
	/* What the database did is the line that decides. The status and the code it sent are the facts under it. */
	.did, .heard, .broken { grid-column: 1 / -1; }
	.did { font-weight: 750; }
	.heard { color: var(--quiet); font-size: 15px; font-weight: 550; }
	/* A promise that did not hold is the one loud thing on this page. */
	.broken { justify-self: start; margin-top: 6px; padding: 8px 12px; border-radius: 12px; background: var(--pink); font-weight: 750; }
	[role='status']:has(.loud) { background: var(--pink); }
	.loud { font-size: 21px; font-weight: 750; }
	@media (min-width: 700px) {
		.asked summary { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr) auto; }
		.asked summary::after { grid-area: 1 / 3; }
		.tried { grid-row: 1 / span 2; }
		.did, .heard { grid-column: 2; }
	}
	/* The one typeface, in an outline, so that a filled box is always an answer. */
	pre { white-space: pre-wrap; }
	details { margin-top: 10px; }
	summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	details pre { margin-top: 0; }
	details > p:first-of-type { margin-top: 0; }
	code, pre { display: block; margin-top: 10px; padding: 9px 13px; border: 2px solid var(--soft-hover); border-radius: 16px; font: inherit; font-size: 15px; font-weight: 550; overflow-wrap: anywhere; }
	.asked summary + code { margin-top: 0; }
	.asked .quiet + code { margin-top: 6px; }
	/* A command named inside a sentence stays in the sentence. */
	code.in { display: inline; margin: 0; padding: 0; border: 0; font-size: inherit; font-weight: 600; }
	.quiet { color: var(--quiet); font-size: 15px; }
	table { width: 100%; border-collapse: collapse; }
	table + p { margin-top: 10px; }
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
	}
</style>
