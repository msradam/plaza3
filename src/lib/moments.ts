// Eight of the nine traits in Langlais & Vaux (2022), CC BY, doi:10.4018/ijthi.293201, said the way a person would say them.
// They tested their questions on four social networks: Facebook, Snapchat, Instagram and Twitter. The wording here is ours,
// adapted from their Table 1 for cafes and shops, and nobody has tested it there.
export type Eight =
	| 'relationship_initiation' | 'equalizer' | 'communication_activity' | 'active_passive'
	| 'reciprocity' | 'people_over_place' | 'playful_mood' | 'cognitive_separation';
/** `other` is for a story that fits none of the eight. No mood lists it. */
export type Moment = Eight | 'other';

export const MOMENTS: Record<Eight, { wants: string; good: string; says: string; asks: string; paper: string }> = {
	communication_activity: { wants: 'Get talking', good: 'for a conversation', says: 'We got talking', asks: 'Who did you end up in conversation with?', paper: 'Communication as main activity' },
	equalizer: { wants: 'Go alone, join in', good: 'for going alone', says: 'Anyone could join in', asks: 'When were you new, and it didn’t matter?', paper: 'Equalizer' },
	reciprocity: { wants: 'Somewhere friendly', good: 'for friendly company', says: 'Somebody remembered me', asks: 'Who knew your name, your order or your face?', paper: 'Reciprocity' },
	playful_mood: { wants: 'Laugh', good: 'for a laugh', says: 'We laughed', asks: 'What was so funny?', paper: 'Playful mood' },
	active_passive: { wants: 'Stay a while', good: 'for staying a while', says: 'I stayed a while', asks: 'What did you do there, or watch?', paper: 'Active and passive engagement' },
	cognitive_separation: { wants: 'Take a break', good: 'for taking a break', says: 'It was a break', asks: 'What did it give you a rest from?', paper: 'Cognitive separation and reprieve' },
	relationship_initiation: { wants: 'Meet someone', good: 'for meeting someone', says: 'I met someone', asks: 'Who did you meet there, or always meet there?', paper: 'Relationship initiation and maintenance' },
	people_over_place: { wants: 'Find my people', good: 'for finding your people', says: 'I came for the people', asks: 'Who would you miss if it closed?', paper: 'People over place' }
};
export const MOMENT_KEYS = Object.keys(MOMENTS) as Eight[];
export const says = (m: Moment): string => (m === 'other' ? 'None of these' : MOMENTS[m].says);
