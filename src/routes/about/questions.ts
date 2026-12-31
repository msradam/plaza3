/** What one request got back. A status of 0 is no answer at all. `rows` is how long the list was, when it was a list. */
export type Got = { status: number; rows?: number; code?: string; message?: string };
/** One thing a visitor's own browser asks the database, with the key every page carries, and the rule that should answer. */
export type Question = {
	asks: string;
	method: 'GET' | 'POST';
	/** Under the database's web address. It holds no key, so it is shown as it is. */
	path: string;
	body?: object;
	/** What should come back, in words, for somebody who cannot or will not press the button. */
	expect: string;
	rule: string;
	/** Why sending it can do no harm, where that needs saying. */
	safe?: string;
	/** The line that answers, exactly as its file in migrations/ has it. A test fails when the file no longer does. */
	sql: string;
	file: string;
	/** Whether the answer is the one the rule promises. */
	kept: (got: Got) => boolean;
};
/** A missing grant, in the database's own words. The status is 401 for a visitor and 403 for somebody signed in. */
const denied = (g: Got) => (g.status === 401 || g.status === 403) && g.code === '42501' && /permission denied/.test(g.message ?? '');
/** A function that any visitor may call and that says no by itself, in its own words. */
const turned = (g: Got) => (g.status === 401 || g.status === 403) && g.code === '42501' && g.message === 'Not allowed';

export const QUESTIONS: Question[] = [
	{
		asks: 'Read the notes that are public',
		method: 'GET', path: '/rest/stories?select=id&status=eq.approved&limit=1',
		expect: 'HTTP 200 and a list. The list is empty when nobody has left a note yet.',
		rule: 'The policy stories_read_approved lets anybody read a note once its status is approved.',
		sql: "create policy stories_read_approved on public.stories for select to anon, authenticated using (status = 'approved');", file: '20261226013000_stories.sql',
		kept: (g) => g.status === 200 && g.rows !== undefined
	},
	{
		asks: 'Read the notes that are not public',
		method: 'GET', path: '/rest/stories?select=id&status=neq.approved&limit=1',
		expect: 'HTTP 200 and an empty list.',
		rule: 'The same policy hides every other note. The answer is an empty list and not an error, so a visitor cannot tell whether there are any.',
		sql: "create policy stories_read_approved on public.stories for select to anon, authenticated using (status = 'approved');", file: '20261226013000_stories.sql',
		kept: (g) => g.status === 200 && g.rows === 0
	},
	{
		asks: 'Add a note straight into the table, past our server',
		method: 'POST', path: '/rest/stories', body: { place_id: 'n1', moment: 'other', body: 'x', quote: 'x' },
		expect: 'HTTP 401, and the database says 42501: permission denied for table stories.',
		rule: 'No visitor may insert into the table. A note comes in only through the function leave_entry, which wants a key that our server has and your browser does not.',
		safe: 'The row sent here is one letter long, and the table takes nothing under fifteen, so it could not be kept even if this rule were gone.',
		sql: 'revoke insert on public.stories from anon, authenticated;', file: '20261226090000_one_way_in.sql',
		kept: denied
	},
	{
		asks: 'Read the list of people who look after the site',
		method: 'GET', path: '/rest/admins?select=user_id&limit=1',
		expect: 'HTTP 401, and the database says 42501: permission denied for table admins.',
		rule: 'Only somebody who is signed in may read that table, and the policy admins_see_self would show them their own row and no other. A visitor is not signed in.',
		sql: 'grant select on public.admins to authenticated;', file: '20261226080000_reviewers.sql',
		kept: denied
	},
	{
		asks: 'Call the function that keeps a note, without the key our server has',
		method: 'POST', path: '/rest/rpc/leave_entry', body: { gate: '', visitors: ['', ''], kind: 'story', entry: {} },
		expect: 'HTTP 401, and the database says 42501: Not allowed.',
		rule: 'This is the one way a note gets in. Any visitor may call the function, because our server calls it as a visitor too. Its first step checks the key it was given against the one our server holds, and without that key it stops there.',
		safe: 'What is sent here is an empty note and no key, and the function stops before it reads the note.',
		sql: "raise exception 'Not allowed' using errcode = '42501';", file: '20261226090000_one_way_in.sql',
		kept: turned
	}
];

/** Sends one from this browser, with the key the page already has, and says what came back. */
export async function put(q: Question, signal = AbortSignal.timeout(8000)): Promise<Got> {
	const r = await fetch(new URL(q.path.slice(1), import.meta.env.AMPLIFY_BACKEND_URL), {
		method: q.method, headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY, ...(q.body && { 'content-type': 'application/json' }) }, body: q.body && JSON.stringify(q.body), signal
	}).catch(() => null);
	if (!r) return { status: 0 };
	const said: unknown = await r.json().catch(() => null), text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : undefined);
	if (Array.isArray(said)) return { status: r.status, rows: said.length };
	const { code, message } = (said ?? {}) as Record<string, unknown>;
	return { status: r.status, code: text(code), message: text(message) };
}

/** What came back, in a sentence: "HTTP 401. The database says 42501: permission denied for table admins." */
export function heard(g: Got): string {
	if (!g.status) return 'No answer.';
	const list = g.rows === undefined ? '' : g.rows === 0 ? ' An empty list.' : g.rows === 1 ? ' A list of one.' : ` A list of ${g.rows}.`;
	return `HTTP ${g.status}.${list}${g.code ? ` The database says ${g.code}${g.message ? `: ${g.message}` : ''}.` : ''}`;
}

/**
 * How an answer is to be read. 'kept': the rule answered as promised. 'silent': nothing can be told, because the database is asleep or busy.
 * Anything else is 'broken', and a note that was taken is the loudest of those.
 */
export function verdict(q: Question, g: Got): { is: 'kept' | 'silent' | 'broken'; says: string } {
	if (!g.status || g.status === 429 || g.status >= 500) return { is: 'silent', says: 'The database did not answer just now, which says nothing about its rules. Please try again in a minute.' };
	if (q.kept(g)) return { is: 'kept', says: 'As promised.' };
	if (q.method === 'POST' && g.status < 300) return { is: 'broken', says: 'The database took a row from a visitor. That must never happen.' };
	if (g.code === '23514') return { is: 'broken', says: 'The rule let the row through, and only the table’s own check on length stopped it. That must never happen.' };
	if (g.rows) return { is: 'broken', says: 'Something came back that a visitor must never see.' };
	return { is: 'broken', says: 'That is not the answer we promised.' };
}
