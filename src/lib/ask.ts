import type { Area, Kind } from './data.ts';
import { miles } from './ui.ts';
import { CITIES, type City } from './city.ts';

/** The words that ask for each thing in things.ts, already plain and in lower case. */
const WISH: Record<string, RegExp> = {
	cat: /\b(?:cats?|kitt(?:y|ies|ens?))\b/,
	dogs: /(?<!\bhot )\b(?:dogs?|pups?|pupp(?:y|ies))\b/,
	yard: /\b(?:patios?|back ?yards?|court ?yards?|(?<!\b(?:square|lefferts|carroll|kew|gramercy) )gardens?|outdoors?|al fresco|(?:sit|sitting|seats?|seating|tables?|somewhere|be|go|read|work|drinks?|coffee) outside|outside (?:seats?|seating|tables?))\b/,
	roof: /\broof ?(?:tops?|deck)?\b/,
	fire: /\b(?:fire ?places?|fire ?pits?|(?:by|near) (?:a|the) fire)\b/,
	pool: /\b(?:pool (?:tables?|halls?)|billiards?|(?:play|shoot|game of|with|has|some) (?:some |a )?pool)\b/,
	darts: /\bdarts?\b/,
	pinball: /\b(?:pin ?ball|arcades?)\b/,
	jukebox: /\bjuke ?box(?:es)?\b/,
	photobooth: /\bphoto ?booths?\b/,
	piano: /\bpianos?\b/,
	live: /\b(?:live (?:music|bands?|jazz|blues)|(?<=\bwith (?:good |great |some )?)music|jazz|open mics?|concerts?)\b/,
	karaoke: /\bkaraoke\b/,
	trivia: /\b(?:trivia|quiz(?:zes)?)\b/,
	dance: /\b(?:dance|dancing|dance ?floor)\b/,
	mural: /\bmurals?\b/,
	plants: /\bplants?\b/,
	couch: /\b(?:couch(?:es)?|sofas?|arm ?chairs?|comfy chairs?)\b/,
	window: /\b(?:windows?|window seats?|natural light)\b/,
	view: /\bviews?\b/,
	used: /\b(?:used|second ?hand) books?\b/,
	rare: /\b(?:(?:rare|antique) books?|first editions?)\b/,
	readings: /\b(?:poetry (?:readings?|nights?|slams?)|(?:book|author) (?:readings?|events?|clubs?|signings?))\b/,
	fish: /\b(?:fish ?tanks?|aquariums?)\b/,
	popcorn: /\bpopcorn\b/,
	typewriter: /\btypewriters?\b/,
	glass: /\bstained glass\b/,
	lamps: /\bchandeliers?\b/,
	tin: /\btin ceilings?\b/,
	comics: /\bcomics?(?: ?book)? ?(?:shops?|stores?)\b/,
	brew: /\b(?:brewer(?:y|ies)|brew ?pubs?|taprooms?)\b/,
	wifi: /\b(?:wi ?fi|internet|laptop)\b/,
	chair: /\b(?:wheel ?chairs?|(?:step|barrier) ?free|accessible(?! by\b)|disabled|ramps?|rollators?|crutches|mobility scooters?|power ?chairs?|(?:use|uses|using|with|on|has|have) (?:an? |my |her |his |their )?(?:walker|cane|crutches)|(?:is|are|im|hes|shes|theyre) in a chair|strollers?|push ?chairs?|elevators?(?! music)|ground floor)\b/,
	free: /(?<!\b(?:step|barrier) )\bfree (?:entry|entrance|admission|(?:art )?(?:museums?|galler(?:y|ies))|exhibits?|exhibitions?|art)\b|\b(?:museums?|galler(?:y|ies)) (?:thats? |that is |with )?free\b/
};
const WISHES = Object.values(WISH).map((w) => w.source).join('|');
/** The things a sentence asks for by name. */
const wished = (words: string): string[] => Object.keys(WISH).filter((k) => WISH[k].test(words));

/** What somebody asked for outright, and the rest of their words. All of it is read here in the page. */
export type Asked = {
	kinds: Kind[]; refused: Kind[];
	/** Neighborhoods and landmarks they named, and neighborhoods they said no to. */
	areas: Area[]; avoid: string[];
	/** A whole borough, as its neighborhoods. One of those named by itself comes before it. */
	borough: { name: string; areas: string[] } | null;
	/** True for "near me" and the like. */
	near: boolean;
	/** Things they want there, such as a fireplace, and things they do not. */
	things: string[]; without: string[];
	/** The other words, for the mood. `no` is true after a "not". An empty word is where a phrase ends. */
	rest: { word: string; no: boolean }[];
	/** A child is coming along, which is why bars are refused. */
	young?: true;
};

/** "A cafe, no coffee snobs" is still a cafe, and "a museum, no modern art" a museum. */
const ABOUT = /\b(?:no|not|without) (?:any |the )?(?:(?:coffee|tea|beer|wine|book|art|museum) (?:snobs?|people|crowds?|bros?|nerds?)|(?:modern|contemporary|abstract) art)\b/g;
const KIND: Record<Exclude<Kind, 'chess'>, RegExp> = {
	game: /\b(?:board ?games?|(?<!\bthe (?:big )?(?=game(?!s| (?:cafe|bar|shop|store|place|room|night))))(?<!\b(?:watch|watching|catch|see|seeing) (?:the |a |some )?(?:\w+ )?)(?<!\b(?:football|basketball|baseball|soccer|hockey|ball|softball|volleyball|tennis|rugby|cricket|knicks|nets|rangers|islanders|yankees|mets|giants|jets|lakers|clippers|dodgers|kings|rams|chargers|bulls|cubs|bears|sox|blackhawks|warriors|niners|seahawks|mariners|kraken|sounders|celtics|bruins|patriots|sixers|eagles|phillies|flyers) )(?<!\b(?:before|after|during) (?:the|my|our|his|her|their) (?:\w+ )?)games?(?! of pool)|gaming|chess|checkers|dice|puzzles?)\b/,
	library: /\blibrar(?:y|ies)\b/,
	book: /\b(?:books|(?:book|comics?) ?(?:shops?|stores?))\b/,
	cafe: /\b(?:coff?ee(?:shops?|houses?)?|cafes?|espresso|latte|cappuccino|tea)\b/,
	bar: /\b(?:(?<!\b(?:sushi|salad|juice|snack|smoothie|coffee|espresso|tea|chocolate) )bars?(?! exam)|pubs?|brewer(?:y|ies)|brew ?pubs?|taprooms?|beer gardens?|taverns?|beers?|wine|cocktails?|alcohol|booze|drink(?:s|ing)?(?! (?:some |a |my )?(?:coffee|tea|water)))\b/,
	museum: /\b(?:museums?|exhibits?|exhibitions?|art)\b/,
	gallery: /\b(?:galler(?:y|ies)|art)\b/,
	music: /\b(?:records|vinyls?|(?:record|music) ?(?:shops?|stores?))\b/
};
const LONG_KINDS = ['library', 'libraries', 'bookstore', 'bookstores', 'bookshop', 'bookshops', 'coffee', 'espresso', 'cappuccino', 'cocktail', 'cocktails', 'museum', 'museums', 'gallery', 'galleries', 'exhibition'];

const NOT = /^(?:no|not|dnt|nowhere|nothing|nobody|none|nor|neither|never|without|less|avoid|skip|except|besides|hate|cannot|kein(?:e[nmrs]?)?|nicht|ohne|sans|pas|ning[uú]na?|nada|(?:do|does|did|is|are|was|were|ca|wo|would|could|should|have|has|had|ai|need)nt)$/;
/** Phrases with a "not" in them that refuse nothing. */
const IDLE = /\b(?:no (?:wheelchair|ramp|elevator) (?:needed|necessary|required)|(?:dont|do not) need (?:an? |any )?(?:wheelchair|ramp|elevator)(?: access)?|not (?:sure|just|only|(?:(?:too|very|that|so) )?far(?: away)?|picky|fussy|opposed to|against)|(?:dont|do not) (?:know|mind|hate|care(?! for)|have(?! (?:the |any |much )?(?:energy|time|patience|interest)))|no ?(?:one|body|friends) to(?: \w+){1,3} with|no ?(?:one|body) (?:(?:will|would|is going to|ever|really) )*(?:minds?|cares?|bothers?|notices?|judges?|stares?|rush(?:es)?|hurr(?:y|ies))|(?:cant|cannot|can not) (?:find|wait|decide|think)|no (?:matter|idea|rush|hurry|plans?|preference)|never been(?! (?:an?|much|into|big)\b)|nowhere (?:to|else)|why not|(?:wouldnt|would not|wont) (?:mind|say no)|not from (?:here|around here|town|the area)|(?<!\bi )(?:are|is|do|does|did|was|were|ca|wo|would|could|should|have|has)nt (?:there|you(?! dare)|we|they|i|it)|(?:havent|have not|hasnt) (?:been|seen|visited|tried|had(?! (?:\w+ )?luck)|gone)|nothing (?:too )?(?:fancy|special|serious|crazy|big)|(?:my|our) (?:\w+ )?\w+ (?:just |recently )?(?:died|passed away)|(?:miss|lost) (?:my|our) (?:cat|dog|kitten|puppy))\b/g;
const KINDS = Object.values(KIND).map((k) => k.source).join('|');
/** "It doesn't have to be a bar" neither asks for one nor refuses one. The list goes on only up to its "or". */
const EITHER = new RegExp(`\\b(?:doesnt|does not|dont|do not|neednt|need not) (?:(?:have|need) to )?be an? (?:\\w+ )?(?:${KINDS})(?:(?: ?, (?:an? )?(?:${KINDS}))*(?: ?,)? n?or (?:an? )?(?:${KINDS}))?`, 'g');
/** "A bar near the library" is a bar, and so is "a bar near the Whitney Museum". */
const LANDMARK = /\b(near|by|beside|behind|next to|close to|across from|around the corner from|before|after) the (?:(?:public|local|art|science|main) |((?:(?!(?:an?|and|or|with|for|in|on|at|of|then|plus|also|maybe|some)\b)\w+ ){1,3}))?(?:museum|library|gallery|book ?(?:shop|store)|cafe|coffee ?shop|bar|pub)\b/g;
/** Phrases that refuse what follows without a "not" in them. */
const RATHER = /\b(?:(?:anything|anywhere|everything|somewhere) but|(?:instead|sick|tired) of|(?:bored|sick|tired|done|fed up) (?:of|with)(?= (?:all |the |these |those )*(?:bars?|pubs?|drinking|cafes?|coffee|museums?|galler|librar|books|game))|too (?:many|much) (?=bars|pubs|drinking|beer|wine|cafes|coffee|museums|galleries)|no (?:thanks|thank you) to|(?:rather|other) than|(?:allergic to|(?:afraid|scared|terrified|frightened) of)(?= (?:the |my |any |big )?(?:cat|dog|kitt|pup)))\b/g;
/** Somebody who says so wants no bar. The comma ends what is refused there. */
const SOBER = /\b(?:sober|non[ -]?alcoholic|alcohol[ -]free|(?:quit|quitting|stopped|gave up|given up|giving up) (?:drinking|alcohol|booze|beer|wine))\b/g;
/** Somebody bringing a child is dealt no bar, unless they name the kind of place they want. "No kids", "kid free" and "once the kids are asleep" are the other wish. ponytail: a word list, so it misses "my daughter" with no age, and other languages. A place's own rule about children is not on the map. */
const CHILD = /(?<!\b(?:no|not|without|minus|from|off|free of|like|inner|leave|leaving|left|ditch(?:ed|ing)?|drop(?:ped|ping)? off|once|after|when|while|before) (?:(?:an?|my|our|the|any|all|these|those|his|her|their) )*)\b(?:(?:[0-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen) ?(?:(?:years?|yrs?|months?|weeks?)[ -]?old|yo)|(?:kid|kiddo|child|toddler|infant|newborn|grandkid|grandchild|little one|preschooler|tween)s?|children|grandchildren|babies|(?:the|a|our|new) baby|(?:kid|child|family|baby)[ -]friendly)\b(?![ -]free\b| (?:are|r|is|were|was|will be|go|goes|went) (?:at|in|with|asleep|away|out|gone|to|finally)\b)/;
/** Somebody else has the children tonight. */
const MINDED = /\b(?:(?:baby ?)?sitters?|nann(?:y|ies)|child ?care|day ?care)\b/;
/** Changing their mind halfway, as people do out loud. What comes after it counts, and so does what came before if they do not say it again. */
const INSTEAD = /\b(?:(?:no|nah|nope) (?:wait(?! (?:times?|lists?|staff))|sorry|(?:actually )?i mean(?! it))|wait no(?=,| (?:an?|the|in|lets|make|i|actually)\b)|(?<!\b(?:no|not|dont|without|never)\b.*)wait no(?!.*\beither\b)|(?:actually no|no actually)(?= (?:an?|the|not|in|i|lets|make|maybe)\b)|(?:nah|hmm+ no|actually no)(?=,? (?:an?|the|make|lets|maybe)\b)|scrap that|never ?mind(?! (?:the|about|if|that|how|what)\b)|scratch that|on second thoughts?|make (?:that|it) (?=an?\b)|i mean(?! it))\b/g;
/** "Or if not, a cafe" and "a bar if there's no cafe open" would take either. */
const ELSE = new RegExp(`(?:,? ?\\bor )?\\bif (?:there ?(?:s|is|are) )?(?:not|no),? (?=(?:an? |any |the )?(?:${KINDS}))(?!(?:an? |any |the )?games? (?:on|today|tonight)\\b)`, 'g');
/** Steps somebody cannot use are a wish for a way in without them. "No stairs or bars" goes on to refuse bars. */
const STEPS = /\b(?:(?:no|avoid|hate|without|nothing with|trouble with|too many|(?:cant|cannot|can not|dont) (?:use|do|climb|manage|handle|take|like|(?:go|walk|get) (?:up|down))) (?:any |the |many |more )?(?:steps?|stairs)|not upstairs|(?:bad|sore|hurt|injured|broken) (?:knees?|legs?|hips?|ankles?|foot|feet)|(?:knees?|legs?|hips?|ankles?|feet) (?:is|are) (?:really |so |very |pretty )?(?:bad|sore|hurt|hurting|killing me|broken))\b( (?:n?or|and)\b(?! (?:an?|the|some|i|we|want|need)\b))?/g;
/** Somebody who has nothing to spend: "I have no money", "broke today", "somewhere free". */
const MONEY = /\b(?:(?:no|not|without|out of|dont have|havent got|zero) (?:any |much |a lot of )?(?:money|cash)\b(?!,? (?:(?:just|only|but|i|ive|got|have|can|pay|by|with|use|an?|my) )*(?:cards?|credit|debit|venmo|apple pay|plastic)\b)|low on (?:money|cash|funds)|(?:im|i am|were|we are|so|totally|completely|flat|being|feeling|(?<!\b(?:fell|dropped|cracked|slipped) )and|^) ?broke\b(?! (?:up|my|his|her|their|the|our|down|off|a|an)\b)|cant afford (?:anything|much|it)|(?:dont|not|without) (?:want to |wanna |have to |to )?(?:spend|spending) (?:any |much )?(?:money|anything)|(?:somewhere|something|anything|anywhere|stuff|things) (?:thats |that is |is )?free\b(?! (?:time|wi ?fi|parking|of(?! charge)|from|range|spirited|tonight|today|now|at|on|after|until)\b)|(?<!gluten |sugar |dairy |nut |smoke |alcohol |kid )free (?:stuff|things)|(?:somewhere|something|anything|stuff|things) for free|an? (?:(?:nice|cute|cozy|quiet|warm|good|completely|totally|fun|chill|calm|cool|small|little|big|new|pretty|lovely|comfy|peaceful|relaxing|random|decent|nearby|different) )*free (?:place|spot|things?)|costs? nothing|nothing (?:that |which )?costs?|(?:dont want to|without|not) pay(?:ing)?\b(?! (?:much|a lot|attention|a visit|for|my|extra)\b)|^(?:for )?free(?= ?(?:$|and\b|but\b|,(?! ?(?:un)?till?\b| ?(?:for|at|now|tonight|today|after|from|around|before|this)\b)| (?:places?|spots?|some\w+|any\w+|things?|stuff|entry)\b)))(?!\w)/;
/** Asking for a museum that charges nothing, however far "free" is from the word. "A free afternoon" is something else. */
const FREE = /(?<!\b(?:i|we|you|they) )\b(?:(?:(?:museums?|galler(?:y|ies)|entry|entrance|admission|it|that|which|they) (?:is|are)|its|thats|(?<!\b(?:doesnt|does not|dont|do not|neednt|need not)\b[^.,;]*)be|for|something|somewhere|totally|completely) free\b(?! (?:time|hour|afternoon|evening|day|morning|night|weekend|tonight|now|until|till|today|at|on|after|wi ?fi|parking|coffee|food|snacks|drinks)\b)|(?:an?|any|some) free (?:\w+ ){0,2}(?:museums?|galler(?:y|ies)|exhibits?|exhibitions?|art|entry|entrance|admission|ones?|places?|things?|options?|activit(?:y|ies))\b)|\bfree of charge\b|\bno (?:entry|entrance|admission) (?:fees?|costs?|charge)|\b(?:dont|not|no|without)\b[^.,;]*\bpay(?:ing)?\b(?! (?:much |any |close )?(?:attention|respects?)| a visit)/;
/** "The Field Museum is too expensive" and "SoHo is too crowded" want something else. */
const TIRED = /^(?:is|was|looks|seems|gets|feels) (?:(?:way|just|always|really|so|a bit) )*(?:too|boring|overpriced|expensive|crowded|overrated|awful|terrible|horrible)\b/;
const NEAR = /\b(?:near ?by|near (?:me|here)|close ?by|close to (?:me|here)|around (?:me|here)|(?:within )?walking distance)\b/g;

/** Stands in for all of those, and is no word anybody types. */
const HERE = 'zznearzz';
const MUSEUM = /\b(museum|library)\b/;

/** Neighborhoods whose names are ordinary words. "A mission" and "a lake view" are not places, but "in the Mission" is. */
const ORDINARY = new Set(['admiral', 'carpenter', 'cascade', 'city hall', 'clearing', 'corona', 'excelsior', 'fishers', 'high point', 'highland', 'hillside', 'lake view', 'loop', 'magnolia', 'marina', 'meridian', 'mission', 'nomad', 'ocean view', 'old city', 'old town', 'palms', 'poplar', 'riverside', 'south shore', 'sunset', 'the aquarium', 'the bean', 'the broad', 'the common', 'the farmers market', 'the flats', 'the grove', 'the loop', 'the met', 'the observatory', 'the port', 'the wharf', 'utopia']);
/** "A Mission cafe" is in the Mission. */
const ROOM = '(?:(?:wine|dive|cocktail|sports|jazz|coffee|art|book|record) )?(?:cafe|coffee|bar|pub|library|museum|gallery|book ?(?:shop|store)|(?:shop|store)\\b)';
/** What stands before a neighborhood that somebody wants to be out of. */
const AWAY = /(?:^| )(?:outside(?: of)?|far(?: away)? from|away from|out of|escape|escaping|leave|leaving)(?: the)?(?: (?:crowds?|crowding|tourists?|noise|chaos|hustle|bustle|rush|madness|mess|traffic) (?:of|in|at|on|around|near))?(?: the)?$/;
/** "Just leaving the Met" and "coming out of Penn Station" say where somebody is, and a sight is not a part of town to get away from. */
const THERE = /(?:^| )(?:leaving|(?:coming|came|walking|walked|stepping|stepped|getting|got|just) out of)(?: the)?$/;
/** "Not as crowded as Times Square" and "less touristy than Midtown" do not ask for either. "As lively as SoHo" does, and so does "such as SoHo". */
const THAN = /(?:^| )(?:than|(?:as|so) (?!well )\w+(?: \w+)? as)(?: the)?$/, WORSE = /(?:^| )(?:not?|never|nowhere|nothing|without|hate|avoid|less|(?:is|are|was|were|do|does|did|wo|ca|could|should|would)nt)(?= )|(?:^| )(?:more|\w+er) (?:.* )?than(?: the)?$/;
/** "My office near Bryant Park is too loud" is about the office. */
const MINE = /\b(?:my|our) (?:\w+ ){1,3}(?:in|near|at|by|on|around|from|of)(?: the)?$/;
/** What comes before a museum somebody is near, has been to or is standing in, and not one they want to go to. */
const PASSED = /(?:^| )(?:(?<!\b(?:hours?|time|afternoon|morning|day|while) )(?:in|at|inside)|near|next to|close to|distance to|zznearzz to|by|around|beside|behind|between|opposite|from|of|outside|past|after|before|than|leaving|left|hated?|loved|enjoyed|did|done|finished|seen|saw|visited|with)(?: the)?$/;
/** "A bar with Chelsea views" is about the place, and "a bar with Chelsea" may be about a friend. */
const ITS = /^(?:views?|vibes?|energy|feel|style|charm|character|prices?|crowds?|people)\b/;
/** Ordinary words that only start like a sight: "the common area", "in the broad sense". */
const NO_SIGHT = /^(?:the )?(?:common (?:areas?|rooms?|ground|tables?|sense)|broad (?:sense|daylight|terms|strokes|range))\b/;
/** Words that look like a slip for a neighborhood, and neighborhoods that are people's names, too. */
const WORDS = new Set(['jamaican', 'ballad']), FRIEND = /^(?:friend|sister|brother|cousin|boyfriend|girlfriend|wife|husband|partner|named|called|with|meet|meeting|seeing|bring|bringing|taking)$/, PERSON = new Set('austin baldwin beverly bryant chelsea clifton clinton crawford douglas florence graham hayes jefferson kendall logan melrose noe ravenna sheridan stanton sutton travis whitman whitney'.split(' '));
const TO = new Set(['in', 'near', 'around', 'at', 'by', 'to', 'from', 'within', 'into']);

/** "Not in Harlem" and "I don't want to go to Harlem" refuse Harlem. "Not a cafe in Harlem" does not. */
const GO = new Set([...TO, 'on', 'the', 'want', 'wanna', 'like', 'go', 'going', 'be', 'stay', 'too', 'anywhere', 'somewhere', 'or', 'send', 'take', 'bring', 'me', 'us', 'really']);

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(?<=\p{L})['’](?=\p{L})/gu, '').replace(/\bcoff?ee?\b/g, 'coffee').replace(/\bk[ae]r[aeio]+k[ei]\b/g, 'karaoke').replace(/\bbroo?k(?:l[aei]n|yln)\b/g, 'brooklyn').replace(/\bmanhat+[aeiou]?n\b/g, 'manhattan').replace(/\bw\/o\b/g, 'without').replace(/\bw\/ ?/g, 'with ').replace(/(?<=\p{L}) ?\/ ?(?=\p{L})/gu, ' or ').replace(/\p{Extended_Pictographic}/gu, ' . ').replace(/\bst\b\.?/g, 'saint').replace(/\bsq\b\.?/g, 'square');
const split = (s: string) => plain(s).match(/[\p{L}\p{N}]+|[.,;:!?()\n]/gu) ?? [];
const isWord = (s: string | undefined): s is string => !!s && /[\p{L}\p{N}]/u.test(s);

/** Whether `typed` is `real` with two neighbors swapped, or one letter missing or extra. A changed letter often makes another word ("lonely", "lovely"), so it is not forgiven. */
export function slip(typed: string, real: string): boolean {
	const a = typed.length, b = real.length;
	if (typed[0] !== real[0] || a < 5 || Math.abs(a - b) > 1 || (a !== b && Math.min(a, b) < 6)) return false;
	let i = 0;
	while (i < a && typed[i] === real[i]) i++;
	if (a < b) return typed.slice(i) === real.slice(i + 1);
	if (a > b) return typed.slice(i + 1) === real.slice(i);
	return i < a - 1 && typed[i] === real[i + 1] && typed[i + 1] === real[i] && typed.slice(i + 2) === real.slice(i + 2);
}
/** The known word a typo was meant to be, when there is only one. */
export function meant(typed: string, known: Iterable<string>): string {
	let found = '';
	for (const k of known) if (k === typed) return typed;
	for (const k of known) if (slip(typed, k)) { if (found) return typed; found = k; }
	return found || typed;
}

/** Whether they said something plain enough to go by without a mood. */
export const plainly = ({ kinds, refused, areas, avoid, borough, near, things, without }: Asked): boolean => near || !!borough || [kinds, refused, areas, avoid, things, without].some((x) => x.length);

/** What follows a comma when a refusal goes on: "no cafes, bars or museums", "not a cafe, a bar, or a library". "Not a cafe, a library" asks for a library, and so does "not a cafe, a library or a bookstore". */
const ITEM = "(?!(?:somewhere|something|anywhere|anything|maybe|perhaps|just|even|want|wanna|need|give|show|find|i|its|please|but|in|at|near|with|for|to)\\b)[^ ,]+(?: [^ ,]+)?", BARE = `(?!(?:an?|the|any|some)\\b)${ITEM}`;
const GOES_ON = new RegExp(`^(?:${BARE}(?: , ${BARE})*(?: ,)? |${ITEM}(?: , ${ITEM})* , )?n?or ${ITEM}`);
const goesOn = (after: string[]) => { const end = after.findIndex((w) => (w !== ',' && !isWord(w)) || w === 'but' || (w !== 'nor' && NOT.test(w))); return GOES_ON.test(after.slice(0, end < 0 ? undefined : end).join(' ')); };

/** What a refusal is about: a kind of place or a thing in it. */
const OBJECT = new RegExp(`^(?:(?:wine|beer|cocktails?|sports|dive|art|(?:board ?)?games?|coffee|tea|books?|records?|music|jazz|comics?|cats?|dogs?|karaoke|piano) (?:bars?|cafes?|shops?|stores?|houses?|museums?|galler(?:y|ies)|clubs?|rooms?)\\b|${KINDS}|${WISHES})`), A_KIND = new RegExp(`^(?:${KINDS})`), LISTED = new RegExp(`^(?:(?:${KINDS}) )+n?or\\b`);
/** A refusal ends once it has said what it is about, unless one of these comes next: "no bars or cafes", "not a bar that is loud", "no cafes bars or museums". */
const GOES = new Set(['or', 'nor', 'with', 'that', 'which', 'because', 'cuz', 'too', 'person', 'people', 'guy', 'girl', 'gal', 'fan', 'lover', 'type']);
/** "No bars museums galleries", said without commas and with nothing after it. */
const PLURALS = /^(?:(?:bars|pubs|cafes|coffee ?shops|museums|galleries|libraries|bookstores|bookshops|games|records|dogs|cats|kids|crowds)(?: |$))+(?:[^\p{L}\p{N}]|either|pls|plz|please|$)/u;
const stillNo = (after: string[]) => !isWord(after[0]) || GOES.has(after[0]) || (after[0] === 'and' && !/^(?:an?|the|some|i|want|need)$/.test(after[1] ?? '')) || LISTED.test(after.join(' ')) || PLURALS.test(after.join(' '));
/** These end one anywhere, and these once it has said something: "I do not speak good English want coffee". */
const ENDS = new Set(['just', 'only', 'maybe', 'perhaps', 'pls', 'plz', 'please', 'thanks', 'though', 'so']), ASKS = new Set(['want', 'wanna', 'need', 'id', 'give', 'show', 'find', 'lets', 'looking', 'with']);
const SOFT = new Set(['a', 'an', 'any', 'the', 'to', 'i', 'im', 'really', 'even', 'actually', 'think', 'know', 'feel', 'feeling', 'like', 'ever', 'in', 'at', 'for', 'of', 'mood', 'go', 'going', 'want', 'wanna', 'need', 'looking', 'me', 'give', 'show', 'find', 'be', 'place', 'places', 'somewhere', 'anywhere', 'spot', 'you', 'dare', 'all', 'have', 'send', 'take', 'bring', 'us']);
/** The other words that end so say how somebody wants a thing: "I don't truly want a museum". */
const LY = /^(?:(?:un)?(?:friend|love|home|live|sight)ly|lonely|family|early|silly|ugly|chilly|smelly|elderly|costly|deadly|daily|weekly|jolly|jelly|bubbly|holy|heavenly|curly|hilly|cuddly|wobbly|orderly|oily|melancholy|only)$/;
const DEGREE = new Set(['too', 'very', 'so', 'super', 'overly', 'really', 'that']);

/** "Not a loud bar" and "no art museums" refuse some bars and museums, not all of them. */
const LIKE = `(?!${KINDS}|(?:or|and|for|with|of|to|in|at|near|by|from|that|which|is|are|be|want|like|need)\\b)[^ |]+`;
const SOME = new RegExp(`\\bart museums?\\b|(\\ban? (?:${LIKE} ){1,2}|\\b(?:loud|noisy|crowded|packed|busy|fancy|posh|expensive|pricey|sports?|dive|chain|hotel|touristy?|trendy|smoky|dark|big|huge|small|tiny|science|history|childrens|kids) )(?:${KINDS})(?! (?:person|people|guy|girl|gal|fan|lover|type|or|nor)\\b)`, 'g');
/** "A bookshop with a cafe inside" is a bookshop. */
const INSIDE = new RegExp(`((?:${KINDS})[^|]*? with an? (?:[^ |]+ )?)(?:cafe|coffee ?shop|bar|library|gallery|bookshop|bookstore)\\b`, 'g');

/** A place they named with a capital letter that we do not know, so that the card can say so. */
export function unknown(text: string, { areas, avoid, borough }: Asked, city: string): string {
	if (!areas.length && /\b(?:west hollywood|weho)\b/i.test(text)) return 'West Hollywood';
	if (areas.length || avoid.length || borough || text === text.toUpperCase()) return '';
	const name = /\b(?:in|near|around|(?<!\b(?:books?|something|anything|music|records?|poems?|art|painted|written) )by|at|next to|close to|on(?= (?:\p{Lu}[\p{L}'’-]* )+(?:Ave|Avenue|St|Street|Blvd|Boulevard|Rd|Road|Dr|Drive|Parkway)\b)) (?:the )?(\p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*)*)/u.exec(text)?.[1] ?? '';
	return /^(?:|\p{L}|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day.*|January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Fall|Autumn|Winter|English|Spanish|French|Chinese|NYC|SF|LA|DTLA|Philly|Town)$/u.test(name) || plain(city).includes(plain(name)) ? '' : name;
}

export function ask(text: string, areas: Area[] = []): Asked {
	// A capital says that "the Mission" is a name.
	const names = text === text.toUpperCase() ? new Set<string>() : new Set([...ORDINARY].filter((n) => n !== 'sunset' && new RegExp(`${n.includes(' ') ? '' : `(?<=\\S )(?:(?<!\\b(?:[Aa]n?|my|your) )|(?=\\w+ ${ROOM}))`}\\b${n.replace(/\b\w/g, (c) => c.toUpperCase())}\\b`).test(text)));
	const parts = plain(text).replace(/\bbk\b/g, 'brooklyn').split(INSTEAD).filter((x) => x.trim());
	// What they said no to stays so, unless they go on to ask for it.
	const keep = (was: string[], now: string[], asked: string[]) => [...new Set([...was.filter((x) => !asked.includes(x)), ...now])];
	const got = parts.map((x) => read(x, areas, names)).reduce((was, now) => {
		const refused = keep(was.refused, now.refused, now.kinds) as Kind[], without = keep(was.without, now.without, now.things);
		const where = now.areas.length || now.borough || now.near ? now : was, named = now.areas.map((a) => a[0]);
		const avoid = keep(was.avoid, now.avoid, [...named, ...(now.areas.length ? [] : (now.borough?.areas ?? []))]);
		return {
			kinds: (now.kinds.length ? now : was).kinds.filter((k) => !refused.includes(k)), refused, areas: where === now ? now.areas : where.areas.filter((a) => !avoid.includes(a[0])), avoid, borough: where.borough, near: where.near,
			// A wheelchair does not go away with a change of mind. Free entry goes with the museum.
			things: [...new Set([...was.things.filter((k) => (k === 'chair' || !now.things.length) && !(k === 'free' && now.kinds.length && !now.kinds.some((x) => x === 'museum' || x === 'gallery'))), ...now.things])].filter((k) => !without.includes(k)), without, rest: [...was.rest, { word: '', no: false }, ...now.rest]
		};
	}, read('', []));
	const whole = plain(text);
	// A stroller that needs a way in has a child in it.
	return (CHILD.test(whole) || (got.things.includes('chair') && /\b(?:stroller|push ?chair)/.test(whole))) && !MINDED.test(whole) && !got.kinds.length && !got.refused.includes('bar') ? { ...got, refused: [...got.refused, 'bar'], young: true } : got;
}
/** Reads one go at it. */
function read(text: string, areas: Area[], capital = new Set<string>()): Asked {
	const names = areas.flatMap((area) => [area[0], ...(area[4] ?? [])].map((name) => ({ area, parts: split(name).filter(isWord) }))), boroughs = new Set(areas.flatMap((a) => a[3] || []));
	/** "The Brooklyn Museum" is one we know, and not a museum in Brooklyn. */
	const known = (it: string) => { const from = it.replace(/^.*? the /, ''); return names.some((n) => { const name = n.parts.join(' ').replace(/^the /, ''); return n.area[5] && from.startsWith(name) && !/\w/.test(from[name.length] ?? ''); }); };
	const all = split(plain(text).replace(ABOUT, ' ; ').replace(EITHER, ' ').replace(ELSE, ' ; ').replace(/\bno cover(?: charges?)?\b(?: n?or (?:(?:low|small|cheap) cover|(?:(?:an?|any|low|small|cheap|high|one|two|three|[0-9]+|drinks?)[ -]){0,3}min(?:imum)?s?\b|(?!(?:an?|the|some\w*|any(?:where|thing)|cheap|free|maybe|just|else|at|in|near|by|with)\b)))?/g, (it) => (/or $/.test(it) ? ' no ' : ' ')).replace(STEPS, (it, more = '', at, whole: string) => ` step free , ${!/^(?:bad|sore|hurt|injured|broken|knee|leg|hip|ankle|feet)/.test(it) && (more ? !/^ (?:coffee|tea)\b/.test(whole.slice(at + it.length)) : /^ ?, ?(?:bars|pubs|cafes|museums|libraries|galleries|bookstores|bookshops)\b/.test(whole.slice(at + it.length)) && goesOn(split(whole.slice(at + it.length)).slice(1))) ? 'no' : ''}`).replace(/\b(?:not|isnt|nt) (?:(?:too|very|that|so) )?far(?: away)? from\b/g, 'near').replace(/(?<!nt )\bhate elevators?\b/g, ' ').replace(IDLE, ' ').replace(SOBER, ' without alcohol , ').replace(/\b(dog|cat|kid|child|pet)s?[ -]free\b/g, ' without $1s , ').replace(/\brather (?!than\b)([^.,;]+?) than\b/g, '$1 without ').replace(RATHER, ' without ').replace(LANDMARK, (it, near, called = '', at, whole) => (known(whole.slice(at)) ? it : !called ? ' ' : !new RegExp(KINDS).test(whole.slice(0, at) + '|' + whole.slice(at + it.length)) ? it : ` ${near} the ${called}`)).replace(NEAR, ` ${HERE} `));
	const found: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };
	/** The neighborhoods of a borough they said no to, and those around a sight they did. */
	const out: string[] = [], own: string[] = [];
	/** The kind of a museum or library they named as the place to go: "the Brooklyn Museum", though not "near the Brooklyn Museum". */
	let itself: Kind | undefined;
	const stop = () => { if (found.rest.at(-1)?.word) found.rest.push({ word: '', no: false }); };
	/** `no` is true after a "not", and `whole` while nothing but going somewhere has been refused yet. */
	let no = false, whole = false;
	/** Whether a refusal has said anything yet, and whether that was a thing. The word that "not too" is about, and the end of the last thing refused. */
	let past = false, thing = false, degree = -1, last = -1;
	const fixed = all.map((w) => meant(w, LONG_KINDS)), after = (i: number) => fixed.slice(i + 1);
	const end = () => { no = false; stop(); };
	/** Whether a refusal was still open and empty at each word. "I don't want to leave Harlem" is about leaving, and "not crowded, away from Harlem" is not. */
	const open: boolean[] = [];
	const refuses = (i: number) => { const before = all.slice(0, i).join(' '), away = AWAY.exec(before); return away ? !open[before.slice(0, away.index).split(' ').filter(Boolean).length] : no && whole; };
	for (let i = 0; i < all.length; i++) {
		const word = all[i];
		open[i] = no && whole;
		if (no && word === ',' && goesOn(all.slice(i + 1)) && !(thing && A_KIND.test(after(i).join(' ')))) { stop(); continue; }
		if (!isWord(word) || word === 'but') { no = false; stop(); continue; }
		if (NOT.test(word)) { no = whole = true; past = thing = false; degree = DEGREE.has(all[i + 1]) && !/^(?:an?|the|into|in|like|want)$/.test(all[i + 2] ?? '') ? i + 2 : -1; stop(); continue; }
		if (word === HERE) { found.near ||= !(no && whole); stop(); continue; }
		let best: (typeof names)[number] | undefined;
		for (const n of names) {
			if (n.parts.length <= (best?.parts.length ?? 0) || !n.parts.every((p, k) => all[i + k] === p || (p.length > 6 && isWord(all[i + k]) && !WORDS.has(all[i + k]) && slip(all[i + k], p)))) continue;
			const before = all[i - 1] === 'the' ? all[i - 2] : all[i - 1];
			const called = n.parts.join(' '), next = all.slice(i + n.parts.length).join(' '), the = before !== all[i - 1];
			if (NO_SIGHT.test(all.slice(i, i + 4).join(' '))) continue;
			// "A natural history museum" is any of them, and "the Natural History Museum" is one.
			if (n.area[5] && MUSEUM.test(called) && /^(?:an?|any|some)$/.test(all[i - 1] ?? '') && !A_KIND.test(next)) continue;
			if ((PERSON.has(called) && FRIEND.test(all[i - 1] ?? '') && !ITS.test(next)) || (called === 'hollywood' && all[i - 1] === 'west')) continue;
			if (ORDINARY.has(called) && !capital.has(called)) {
				const on = called === 'sunset' ? the || before === 'in' : true;
				const to = TO.has(before) && on, away = AWAY.test(all.slice(0, i).join(' ')), refuse = NOT.test(before ?? '') && (n.parts.length > 1 || the);
				// "Mission coffee" and "a loop bar", though not "sunset drinks" or "an old town bar".
				const kind = !/^(?:an?|my|your|this|one)$/.test(all[i - 1] ?? '') && A_KIND.test(next) && !(called === 'sunset' && /^(?:drink|beer|wine|cocktail)/.test(next));
				if (!to && !away && !refuse && !kind && (isWord(before) || isWord(all[i + n.parts.length]))) continue;
			}
			best = n;
		}
		if (best) {
			const before = all.slice(0, i).join(' '), than = THAN.test(before), worse = than && WORSE.test(before.split(/ [,.;] | but /).at(-1)!);
			const about = all.slice(i + best.parts.length).join(' '), tired = !no && TIRED.test(about) && !MINE.test(before);
			if (tired) {
				const sight = best.area[5];
				if (!sight) found.avoid.push(best.area[0]);
				else if (!/\b(?:near|around|close|by|zznearzz)\b/.test(about)) own.push(sight);
				if (/\b(?:else|like|similar|another|instead)\b/.test(about)) itself ??= MUSEUM.exec(best.parts.join(' '))?.[1] as Kind | undefined;
			}
			else if (than ? worse : refuses(i) && !(best.area[5] && !no && THERE.test(before))) {
				if (best.area[5]) own.push(best.area[5]), out.push(...areas.filter((a) => !a[5] && miles([a[1], a[2]], [best.area[1], best.area[2]]) < 0.5).map((a) => a[0]));
				else found.avoid.push(best.area[0]);
			}
			else {
				if (!found.areas.includes(best.area) && !/ than(?: the)?$/.test(before)) found.areas.push(best.area);
				if (best.area[5] && !no && !PASSED.test(before)) itself ??= MUSEUM.exec(best.parts.join(' '))?.[1] as Kind | undefined;
			}
			i += best.parts.length - 1;
			stop();
			if (no && !stillNo(after(i))) end();
			continue;
		}
		const borough = [...boroughs].find((b) => split(b).filter((p) => p !== 'the').every((p, k) => all[i + k] === p));
		if (borough) {
			const its = areas.filter((a) => a[3] === borough).map((a) => a[0]);
			if (refuses(i)) out.push(...its);
			else found.borough = { name: borough, areas: its };
			if (borough.includes(' ') && !borough.startsWith('The ')) i++;
			stop();
			if (no && !stillNo(after(i))) end();
			continue;
		}
		if (no && i !== degree && i !== degree - 1) {
			const was = all[i - 1], noun = /^(?:an?|the)$/.test(word) && past && !/^(?:of|in|at|to|for|like|with|on|into|me)$/.test(was) && all.slice(0, i).findLast((w) => NOT.test(w)) === 'no';
			if (ENDS.has(word) || noun || (ASKS.has(word) && past && !(word === 'with' && (i - 1 === last || /^(?:one|ones|place|places|somewhere|anywhere|nowhere|spot|luck|up|happy|done|bother|deal)$/.test(was))))) end();
		}
		// "Nothing on in Harlem" is a complaint, and "not on the Upper East Side" is a refusal.
		if (!GO.has(word) || (word === 'on' && all[i - 1] === 'nothing')) whole = false;
		const object = no ? OBJECT.exec(fixed.slice(i).join(' '))?.[0].split(' ') : undefined;
		for (const w of object ?? [fixed[i]]) found.rest.push({ word: w, no });
		if (object) {
			last = i += object.length - 1;
			past = true;
			thing = !A_KIND.test(object.join(' '));
			if (!stillNo(after(i)) || (thing && after(i)[0] === 'with')) end();
		} else if (no) {
			past ||= !SOFT.has(word) && !(/^(?:care|energy|time|patience|interest)$/.test(word) && /^(?:with|for|to|in)$/.test(all[i + 1])) && !(/.ly$/.test(word) && !LY.test(word));
			if (i === degree) { if (/^(?:or|and)$/.test(all[i + 1] ?? '')) degree = i + 2; else if (isWord(all[i + 1])) end(); }
		}
	}
	// "Williamsburg, not Brooklyn" is still Williamsburg.
	found.avoid.push(...new Set([...own, ...out].filter((x) => !found.areas.some((a) => a[0] === x || (a[5] === x && !own.includes(x))))));
	if (found.areas.length) found.borough = null;
	// A game cafe is one kind of place, and so is an art gallery.
	const said = (no: boolean, less = /^$/g) => found.rest.map((r) => (r.word && r.no === no ? r.word : '|')).join(' ').replace(/\b(games?) (?:cafes?|bars?)\b/g, '$1').replace(less, '$1').replace(/\bart (?=galler|museum)/g, '');
	const yes = said(false).replace(INSIDE, '$1'), nope = said(true, SOME);
	for (const k of Object.keys(KIND) as (keyof typeof KIND)[]) {
		if (KIND[k].test(nope)) found.refused.push(k);
		else if (KIND[k].test(yes)) found.kinds.push(k);
	}
	if (itself && !found.kinds.length && !found.refused.includes(itself)) found.kinds.push(itself);
	// "A cafe with board games" is a cafe that has some, or a game cafe. So is "board games and beer".
	const table = /\bwith (?:\w+ )?games?\b|\bboard ?games?\b(?! or\b)/.test(yes) && found.kinds.some((k) => k === 'cafe' || k === 'bar');
	// "I don't drink coffee, tea please" refuses one drink and asks for the other.
	const DRINK = /\b(?:coffee|tea|beer|wine|cocktails?)\b/, other = DRINK.exec(yes)?.[0];
	if (other && DRINK.test(nope) && !nope.includes(other)) for (const k of ['cafe', 'bar'] as const) if (KIND[k].test(other) && found.refused.includes(k) && !new RegExp(`\\b(?:cafes?|bars?|shops?|alcohol|drink\\w*)\\b`).test(nope.replace(/\bdrink (?=coffee|tea|beer|wine)/, ''))) { found.refused = found.refused.filter((x) => x !== k); found.kinds.push(k); }
	// A bar or a cafe has something to pay for, so there it says nothing.
	const free = (found.kinds.some((k) => k === 'museum' || k === 'gallery') && FREE.test(all.join(' '))) || (found.kinds.every((k) => k === 'museum' || k === 'gallery' || k === 'library') && MONEY.test(plain(text).trim()));
	// Nobody refuses a way in for a wheelchair: "my friend can't walk far and uses a wheelchair".
	const need = wished(`${yes} | ${nope.replace(/(?<!\b(?:not|never) )\b(?:no|without|avoid(?:ing)?|bring(?:ing)?(?!.*\b(?:inside|through|in(?! \w))\b)|brought|left|leaving) (?:(?:an?|any|the|my|our|big|huge|double|kids?|child(?:ren)?|baby|babies|toddlers?|dogs?|or) )*(?:stroller|push ?chair)\b(?! (?:up|down|upstairs|downstairs|outside)\b)/.test(plain(text)) ? /\b(?:strollers?|push ?chairs?)\b/g : /\b(?:strollers|push ?chairs)\b/g, ' ')}`).includes('chair');
	found.without = wished(nope).filter((k) => k !== 'chair' && !(free && k === 'free'));
	found.things = [...new Set([...(table ? ['games'] : []), ...wished(yes), ...(need ? ['chair'] : []), ...(free ? ['free'] : [])])].filter((k) => !found.without.includes(k));
	return found;
}

/** Kinds of place that people ask for and that are not on our map. "Near the park" and "after the movies" only say where or when. */
const PASSING = '(?<!\\b(?:near|by|next to|close to|from|after|before|like|past|around|beside|outside|overlooking|across|of) (?:(?:an?|the|my|some) )?)\\b';
const LACK = ([['restaurants', 'restaurants?|diners?|tacos?|pizza|ramen|sushi|burgers?'], ['movie theaters', 'movies?|cinemas?'], ['theaters', '(?<!movie )theat(?:er|re)s?'], ['parks', 'parks?(?! (?:bench|view))'], ['beaches', 'beach(?:es)?'], ['gyms', 'gyms?'], ['nightclubs', 'night ?clubs?'], ['bowling alleys', 'bowling']] as const).map(([name, words]) => [name, new RegExp(`${PASSING}(?:${words})\\b`)] as const);
/** The kinds they asked for that we do not have at all, unless they also named one that we do. */
export function lacks({ rest, kinds }: Asked): string {
	const said = rest.map((r) => (r.no ? '|' : r.word)).join(' '), none = kinds.length ? [] : LACK.filter(([, words]) => words.test(said)).map(([name]) => name);
	return none.length ? `We have no ${none.join(' or ')}.` : '';
}

/** What they asked that we have no way to look for, said plainly. Words about time are not read. The choice called "Going" on the front page is what sets a later time, and with `ahead` it has, so nothing is said of them. */
export function cannot(text: string, ahead = false): string {
	const price = /\b(?:cheap(?:er|est|ish)?|inexpensive|affordable|budget|under \d+)\b|\$/i.test(text), time = /\b(?:tomorrow|next week|(?:this|the) weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|open (?:late|until|till|til|past|at)|at \d+(?::\d\d)? ?(?:am|pm))\b/i.test(text);
	return [price && 'We do not know prices.', time && !ahead && 'This goes by what is open now. Change “Going” to pick a later time.'].filter(Boolean).join(' ');
}

/** Another of our cities, when they named one and no neighborhood here: "a cafe in Philadelphia", typed on the page for New York. */
export function elsewhere(text: string, { areas, avoid, borough }: Asked, here: string): City | undefined {
	if (areas.length || avoid.length || borough) return;
	const name = /\b(?:in|near|around) (new york(?: city)?|nyc|los angeles|l\.?a\.?|chicago|san francisco|sf|seattle|boston|cambridge|philadelphia|philly)\b(?! (?:ave|avenue|st|street|blvd|boulevard|rd|road|dr|drive|parkway|pizza|style)\b)/i.exec(text)?.[1].toLowerCase().replaceAll('.', '');
	const city = name && CITIES.find((c) => c.slug === name || c.name.toLowerCase().includes(name === 'sf' ? 'san francisco' : name.replace(' city', '')));
	return city && city.slug !== here ? city : undefined;
}
