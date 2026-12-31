import type { PageLoad } from './$types';

/** The note form and a place's own page are only for the addresses that show them, so the first page does not carry either. They are fetched here, before the page is made, so the server still draws them. With no connection the page still opens, and says so where the part would be. */
export const load: PageLoad = async ({ url, data }) => {
	const at = url.searchParams, none = () => null;
	const [Tell, PlacePage] = await Promise.all([at.has('leave') ? import('#lib/Tell.svelte').catch(none) : null, at.has('place') || at.has('story') ? import('#lib/PlacePage.svelte').catch(none) : null]);
	return { ...data, Tell: Tell?.default ?? null, PlacePage: PlacePage?.default ?? null };
};
