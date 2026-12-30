import type { PageServerLoad } from './$types';

// No other site may put this page in a frame, where a press meant for something else could approve a story. The hook adds the same rule to the site's policy.
export const load: PageServerLoad = ({ setHeaders }) =>
	setHeaders({ 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
