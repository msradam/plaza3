import { redirect } from '@sveltejs/kit';
import { town, visit } from '#lib/city.ts';
import { cityOf, placesOf } from '#lib/server/places.ts';
import { picture } from '#lib/server/picture.ts';
import { trying } from '#lib/tries.ts';
import type { RequestHandler } from './$types';

/** The picture for a link to a suggestion or a place. It only ever says what is in our own files, so nobody can put words in it. */
export const GET: RequestHandler = ({ url }) => {
	const go = url.searchParams.get('go'), name = url.searchParams.get('try'), id = go ?? url.searchParams.get('place') ?? '';
	const city = cityOf(id), place = city && placesOf(city).get(id), text = place && go ? trying(name, place) : null;
	if (!place || (go && !text)) redirect(302, '/og.png');
	visit(city!.slug);
	return new Response(new Uint8Array(picture(place, town(), text, go ? `${name}@${id}` : id)), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
};
