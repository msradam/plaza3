import { createHash, timingSafeEqual } from 'node:crypto';
import { PREVIEW_PASSWORD } from '$app/env/private';
import type { Handle } from '@sveltejs/kit/hooks';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** A page that sets its own stricter rule keeps it. No request says which page it came from, since the address of a card names a place that may be near somebody. */
function safe(response: Response): Response {
	for (const [name, value] of [['x-content-type-options', 'nosniff'], ['referrer-policy', 'strict-origin'], ['x-frame-options', 'SAMEORIGIN']])
		if (!response.headers.has(name)) response.headers.set(name, value);
	// The reviewer's page may sit in no frame at all. This goes on the end of the site's policy, since a second policy from the page would replace it.
	const policy = response.headers.get('content-security-policy');
	if (policy && response.headers.get('x-frame-options') === 'DENY') response.headers.set('content-security-policy', `${policy}; frame-ancestors 'none'`);
	return response;
}

/** What a chat leaves on the end of a link: the full stop or bracket of the sentence around it. No address here ends in one. It looks only from the first of them, or a long row of dots would be read again from each. */
const TAIL = /(?<![.,;:!?)>\]*'"\/]|%(?:22|27|29|2C|3E|5D|E2%80%99|E2%80%9D))(?:[.,;:!?)>\]*'"\/]|%(?:22|27|29|2C|3E|5D|E2%80%99|E2%80%9D))+$/i;

/** Keeps the preview closed. The files the pages load (scripts, open map data) are served before this runs and stay readable. */
export const handle: Handle = async ({ event, resolve }) => {
	const link = event.url.pathname + event.url.search, clean = link.replace(TAIL, '') || '/';
	// Two slashes at the start would lead to another site.
	if (event.request.method === 'GET' && link !== clean && !clean.startsWith('//')) return safe(new Response(null, { status: 307, headers: { location: clean, 'cache-control': 'no-store' } }));
	if (!PREVIEW_PASSWORD) return safe(await resolve(event));
	const [scheme, given = ''] = (event.request.headers.get('authorization') ?? '').split(' ');
	const password = scheme.toLowerCase() === 'basic' ? Buffer.from(given, 'base64').toString().split(':').slice(1).join(':') : '';
	if (!timingSafeEqual(digest(password), digest(PREVIEW_PASSWORD)))
		return new Response('This preview is private.', { status: 401, headers: { 'www-authenticate': 'Basic realm="plaza cubed preview", charset="UTF-8"', 'cache-control': 'no-store' } });
	const response = safe(await resolve(event));
	response.headers.set('cache-control', 'private, no-store');
	response.headers.set('x-robots-tag', 'noindex');
	return response;
};
