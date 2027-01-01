/** What one request got back. A status of 0 is no answer at all. `rows` is how long the list was, when it was a list. `body` is the start of the answer, as it came. */
export type Got = { status: number; rows?: number; code?: string; message?: string; body?: string };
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
	/** The line that answers, exactly as its file in migrations/ has it, and where in the file it is. A test fails when the file no longer has it there. */
	sql: string;
	file: string;
	line: number;
	/** Whether the answer is the one the rule promises. */
	kept: (got: Got) => boolean;
};
/** A missing grant on one table, in the database's own words. The status is 401 for a visitor and 403 for somebody signed in. */
const denied = (table: string) => (g: Got) => (g.status === 401 || g.status === 403) && g.code === '42501' && g.message === `permission denied for table ${table}`;
/** A function that any visitor may call and that says no by itself, in its own words. */
const turned = (g: Got) => (g.status === 401 || g.status === 403) && g.code === '42501' && g.message === 'Not allowed';

export const QUESTIONS: Question[] = [
	{
		asks: 'Read the public notes',
		method: 'GET', path: '/rest/stories?select=id&status=eq.approved&limit=1',
		expect: 'HTTP 200 and a list. The list is empty when nobody has left a note yet.',
		rule: 'The policy stories_read_approved lets anybody read a note once its status is approved.',
		sql: "create policy stories_read_approved on public.stories for select to anon, authenticated using (status = 'approved');", file: '20261226013000_stories.sql', line: 19,
		kept: (g) => g.status === 200 && g.rows !== undefined
	},
	{
		asks: 'Read the notes that are not public',
		method: 'GET', path: '/rest/stories?select=id&status=neq.approved&limit=1',
		expect: 'HTTP 200 and an empty list.',
		rule: 'The same policy hides every other note. The answer is an empty list and not an error, so a visitor cannot tell whether there are any.',
		sql: "create policy stories_read_approved on public.stories for select to anon, authenticated using (status = 'approved');", file: '20261226013000_stories.sql', line: 19,
		kept: (g) => g.status === 200 && g.rows === 0
	},
	{
		asks: 'Add a note straight into the table',
		method: 'POST', path: '/rest/stories', body: { place_id: 'n1', moment: 'other', body: 'x', quote: 'x' },
		expect: 'HTTP 401, and the database says 42501: permission denied for table stories.',
		rule: 'No visitor may insert into the table. A note comes in only through the function leave_entry, which wants a key that our server has and your browser does not.',
		safe: 'The row sent here is one letter long, and the table takes nothing under fifteen, so it could not be kept even if this rule were gone.',
		sql: 'revoke insert on public.stories from anon, authenticated;', file: '20261226090000_one_way_in.sql', line: 3,
		kept: denied('stories')
	},
	{
		asks: 'Read who looks after the site',
		method: 'GET', path: '/rest/admins?select=user_id&limit=1',
		expect: 'HTTP 401, and the database says 42501: permission denied for table admins.',
		rule: 'Only somebody who is signed in may read that table, and the policy admins_see_self would show them their own row and no other. A visitor is not signed in.',
		sql: 'grant select on public.admins to authenticated;', file: '20261226080000_reviewers.sql', line: 5,
		kept: denied('admins')
	},
	{
		asks: 'Call the function that keeps a note, with no key',
		method: 'POST', path: '/rest/rpc/leave_entry', body: { gate: '', visitors: ['', ''], kind: 'story', entry: {} },
		expect: 'HTTP 401, and the database says 42501: Not allowed.',
		rule: 'This is the one way a note gets in. Any visitor may call the function, because our server calls it as a visitor too. Its first step checks the key it was given against the one our server holds, and without that key it stops there.',
		safe: 'What is sent here is an empty note and no key, and the function stops before it reads the note.',
		sql: "raise exception 'Not allowed' using errcode = '42501';", file: '20261226090000_one_way_in.sql', line: 34,
		kept: turned
	}
];

/** Sends one from this browser, with the key the page already has, and says what came back. An address that cannot be made is no answer, like a lost connection. */
export async function put(q: Question, signal = AbortSignal.timeout(8000)): Promise<Got> {
	const r = await (async () => fetch(new URL(q.path.slice(1), import.meta.env.AMPLIFY_BACKEND_URL), {
		method: q.method, headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY, ...(q.body && { 'content-type': 'application/json' }) }, body: q.body && JSON.stringify(q.body), signal
	}))().catch(() => null);
	if (!r) return { status: 0 };
	const raw = await r.text().catch(() => ''), text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : undefined);
	let said: unknown = null;
	try { said = JSON.parse(raw); } catch { /* Not JSON, so there is no list and no code to read. */ }
	// The start is enough to show. The requests ask for one row of one column, so an answer is never long unless something is wrong.
	const got = { status: r.status, body: raw.length > 300 ? `${raw.slice(0, 300)}…` : raw };
	if (Array.isArray(said)) return { ...got, rows: said.length };
	const { code, message } = (said ?? {}) as Record<string, unknown>;
	return { ...got, code: text(code), message: text(message) };
}

/** Whether nothing can be told from an answer: none came, or the database is asleep or busy. */
const quiet = (g: Got) => !g.status || g.status === 429 || g.status >= 500;

/**
 * What the database did, in a few words, read from the answer alone. Three of these must never be taken for one another:
 * rows came back, an empty list came back with no error (row level security hid whatever is there), and an error status came back.
 */
export function did(g: Got): string {
	if (quiet(g)) return 'Did not answer';
	if (g.status >= 300) return 'Refused';
	if (g.rows === undefined) return 'Accepted';
	return g.rows === 0 ? 'Answered with an empty list' : `Answered with ${g.rows} row${g.rows === 1 ? '' : 's'}`;
}

/** The status and the error code as they came: "HTTP 401, code 42501: permission denied for table admins". The code is Postgres's own, or the data API's. */
export function heard(g: Got): string {
	if (!g.status) return 'Nothing came back';
	return `HTTP ${g.status}${g.code ? `, code ${g.code}${g.message ? `: ${g.message}` : ''}` : ''}`;
}

/**
 * How an answer is to be read. 'kept': the rule answered as promised. 'silent': nothing can be told, because the database is asleep or busy.
 * Anything else is 'broken', and a note that was taken is the loudest of those.
 */
export function verdict(q: Question, g: Got): { is: 'kept' | 'silent' | 'broken'; says: string } {
	if (quiet(g)) return { is: 'silent', says: 'The database did not answer just now, which says nothing about its rules. Please try again in a minute.' };
	if (q.kept(g)) return { is: 'kept', says: 'As promised.' };
	if (q.method === 'POST' && g.status < 300) return { is: 'broken', says: 'The database took a row from a visitor. That must never happen.' };
	if (g.code === '23514') return { is: 'broken', says: 'The rule let the row through, and only the table’s own check on length stopped it. That must never happen.' };
	if (g.rows) return { is: 'broken', says: 'Something came back that a visitor must never see.' };
	return { is: 'broken', says: 'That is not the answer we promised.' };
}
