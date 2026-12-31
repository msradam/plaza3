import type { PageLoad } from './$types';

/** The note form, a place's own page and the search box are only for the addresses that show them, so the first page carries none of them. They are fetched here, before the page is made, so the server still draws them. */
export const load: PageLoad = async ({ url, data }) => {
	const at = url.searchParams;
	const [Tell, PlacePage, PlaceSearch] = await Promise.all([at.has('leave') ? import('#lib/Tell.svelte') : null, at.has('place') || at.has('story') ? import('#lib/PlacePage.svelte') : null, at.has('view') ? import('#lib/PlaceSearch.svelte') : null]);
	return { ...data, Tell: Tell?.default ?? null, PlacePage: PlacePage?.default ?? null, PlaceSearch: PlaceSearch?.default ?? null };
};
