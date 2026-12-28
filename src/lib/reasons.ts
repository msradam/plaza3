/** Why somebody asks for a story to go, or says a place should not be here. The database has the same two lists. */
export const REASONS = {
	story: { wrote: 'I wrote it', about_me: 'It is about me', my_place: 'It is about my business', other: 'Something else' },
	place: { closed: 'It has closed', booking: 'You have to book or belong', no_seats: 'There is nowhere to sit', other: 'Something else' }
} as const;
