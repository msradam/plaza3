import type { PageLoad } from './$types';

/** The note form is only for the page that leaves a note, so the first page does not carry it. It is fetched here, before the page is made, so the server still draws it. */
export const load: PageLoad = async ({ url, data }) => ({ ...data, Tell: url.searchParams.has('leave') ? (await import('#lib/Tell.svelte')).default : null });
