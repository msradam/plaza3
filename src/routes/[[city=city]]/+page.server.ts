import { redirect } from '@sveltejs/kit';
import { rootOf, visit } from '#lib/city.ts';
import { loadStories, loadStory, type Place, type Story } from '#lib/data.ts';
import { cityOf, placesOf } from '#lib/server/places.ts';
import { deal, few } from '#lib/ui.ts';
import type { PageServerLoad } from './$types';

/**
 * Everything a link needs to read well before any script runs. Only approved stories are asked for, so one that waits can never be here.
 * The address is read once: moving around inside the page is the browser's job and asks nothing again.
 */
export const load: PageServerLoad = async ({ url, params, untrack, setHeaders }) => {
	const at = untrack(() => new URLSearchParams(url.search));
	const city = visit(untrack(() => params.city)), places = placesOf(city), now = new Date();
	/** Sends a link to the city its place is in. */
	const there = (id: string | null | undefined) => {
		const home = id && !places.has(id) ? cityOf(id) : undefined;
		if (home) redirect(307, `${rootOf(home)}?${at}`);
	};
	if (at.get('go') === 'surprise') {
		const found = deal(places.values(), now);
		redirect(303, `${rootOf(city)}?${found ? `go=${found.place.id}&try=${found.name}` : 'go=none'}`);
	}
	there(at.get('place') ?? at.get('go'));
	// A story that was taken down has to be gone the next time anybody looks.
	setHeaders({ 'cache-control': 'private, no-cache' });
	// The front page's list comes with it, so nothing below has to move when the rest arrives.
	// Picked before anything is waited for, since the city's clock belongs to whichever page started last.
	const starters = ['place', 'go', 'story', 'leave', 'view', 'moment'].some((k) => at.has(k)) ? [] : few(places.values(), now).map((p) => p.id);
	const wait = () => AbortSignal.timeout(2000), id = at.get('story');
	let stories: Story[] | null = await loadStories(wait()).catch(() => null);
	if (stories && id && !stories.some((s) => s.id === id)) stories = [...stories, ...(await loadStory(id, wait()).catch(() => []))];
	if (!at.has('place')) there(stories?.find((s) => s.id === id)?.place_id);
	const wanted = [...starters, at.get('place'), at.get('go'), ...(stories ?? []).map((s) => s.place_id)];
	return { now: now.getTime(), stories, starters, places: [...new Set(wanted)].map((p) => places.get(p ?? '')).filter((p): p is Place => !!p) };
};
