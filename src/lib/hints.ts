import { grave } from './grave.ts';

/** Plain word lists, which WILL miss things. The ones about other people are in person.ts, because only the review page needs them. */
const DANGER = /\b((?:hits?|beats?|hitting|beating|chok(?:es?|ed|ing)|threaten(?:s|ed|ing)?|stalk(?:s|ed|ing)?|following|followed) me\b(?! (?:at|in) (?:chess|checkers|scrabble|go|cards|backgammon))|abus(?:e|ed|es|ive|ing)|raped?|assault(?:ed)?|afraid (?:to go home|for my life)|scared (?:to go home|of him|of her|for my life)|not safe at home|unsafe at home)/i;
/** Whether the writer may be in danger or thinking about hurting themselves. */
export const worrying = (text: string): boolean => grave(text) || DANGER.test(text);
