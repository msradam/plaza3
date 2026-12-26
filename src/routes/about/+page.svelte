<script lang="ts">
	import { CITY } from '#lib/city.ts';
	import { MOMENT_KEYS, MOMENTS } from '#lib/moments.ts';
</script>

<svelte:head>
	<title>About, plaza³</title>
	<meta name="description" content="How plaza³ (plaza cubed) works, what is stored, the eight moments and where the data comes from." />
</svelte:head>

<main>
	<h1>About</h1>
	<p>Pick a place in {CITY.name} by what happened there and how it started, then go and do the same. If it worked for you too, there or somewhere else, tell yours. A line joins two places where the same thing happened.</p>
	<p>Stories marked “Made-up example” were invented while the site was being built.</p>

	<h2>How a place earns its dot</h2>
	<p>Anybody can walk in, sit down and stay, without booking or belonging. We work that out from OpenStreetMap, so takeaway counters, chains, schools and members’ clubs are left out, though a few mistakes will slip through.</p>

	<h2>What is stored</h2>
	<p>The place, your words, the highlighted phrase, the moment, how and when it started if you say, the time you sent it and the story you joined. There is no name, email or account. A person reads each story before it is public. If you ask us to remove a story or tell us about a place, we store your reason and note, and only the people who read stories see them. This browser keeps your saved places, the places you plan to go, and a copy of your story for up to 14 days while it waits. An unfinished story is kept until you close the tab. Near me uses your location inside the page only.</p>
	<p>To stop one person sending hundreds of stories, we turn your internet address into a code that changes every day and keep the code with the hour. Codes older than two days are deleted the next time anybody sends something. We do not store the address itself with it, and the code is never stored with your story. The company that hosts this site may keep addresses in its own logs of visits.</p>

	<h2>Taking a story down</h2>
	<p>Every story has “Ask us to remove this” under it, for whoever wrote it, the place, or anybody described in it. A person reads each request. The story stays up until they do.</p>

	<h2>Opening times and reviews</h2>
	<p>Opening times come from OpenStreetMap and may be out of date. When we cannot read them, and on public holidays, we show nothing. Notes from reviews were made by a model and may be wrong.</p>

	<h2>The eight moments</h2>
	<table>
		<thead><tr><th scope="col">What you want</th><th scope="col">What happened</th><th scope="col">In the paper</th></tr></thead>
		<tbody>
			{#each MOMENT_KEYS as m (m)}<tr><th scope="row">{MOMENTS[m].wants}</th><td>{MOMENTS[m].says}</td><td>{MOMENTS[m].paper}</td></tr>{/each}
		</tbody>
	</table>
	<p>From Langlais and Vaux (2022), <a href="https://doi.org/10.4018/ijthi.293201">doi 10.4018/ijthi.293201</a>, CC BY. Our version is adapted and has not been tested on places.</p>

	<h2>Sources</h2>
	<ul>
		<li>Places and map: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ODbL, with tiles from <a href="https://openfreemap.org">OpenFreeMap</a>.</li>
		<li>Reviews: Google Local Data 2021, UC San Diego (Li, Shang and McAuley 2022; Yan et al. 2023).</li>
	</ul>
</main>

<style>
	main { max-width: calc(68ch + 2 * var(--edge)); padding: 18px var(--edge) 64px; }
	h1 { font-size: clamp(49px, 5.6vw, 78px); line-height: 0.95; letter-spacing: -0.045em; margin-bottom: 24px; }
	h2 { margin-top: 36px; font-size: 26px; }
	p, li { margin-top: 10px; }
	table { width: 100%; margin-top: 10px; border-collapse: collapse; }
	th, td { padding: 6px 12px 6px 0; text-align: left; vertical-align: top; overflow-wrap: break-word; }
	tbody th { font-weight: 450; }
	@media (max-width: 374px) { th, td { padding-right: 8px; font-size: 14px; } }
	@media (min-width: 700px) { th, td { white-space: nowrap; } }
</style>
