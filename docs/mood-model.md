# The word model that reads the mood box

This is about the small model that runs in the browser and reads what somebody types into "What are you in the mood for?". The moods of places come from a different model that ran once, offline, and is described in the README. Every number here was counted from the files in this repository on January 1, 2027. Where a fact comes from the README and not from code, it says so.

## What it is

It is a linear model: a table of words with eight numbers each, and a sum.

| | Count | Where |
| --- | --- | --- |
| Moods | 8 | `keys` in `src/lib/words.json`, named for visitors in `src/lib/moments.ts` |
| Words and pairs with weights | 3,000 | `words` in `src/lib/words.json` |
| Of those, single words | 1,420 | |
| Of those, pairs of words | 1,580 | |
| Weights per entry | 8, whole numbers in hundredths, from -61 to 151 | |
| Usual spread of each mood | 8 numbers, from 0.171 to 0.255 | `spread` in the same file |
| Neighbors | 985 words, read as 327 different listed words | `near` in `src/lib/neighbors.json` |
| Size of the word list | 103,872 bytes, 35,530 compressed | |
| Size of the neighbors | 19,328 bytes, 6,593 compressed | |

The eight moods, in the order of the file, are `relationship_initiation` (Meet someone), `equalizer` (Go alone, join in), `communication_activity` (Get talking), `active_passive` (Stay a while), `reciprocity` (Somewhere friendly), `people_over_place` (Find my people), `playful_mood` (Laugh) and `cognitive_separation` (Take a break). They are eight of the nine traits of a third place in Langlais and Vaux (2022). The study tested its scale on social networks. The questions for cafes and shops in `classifier/dimensions.json` are ours, and nobody has tested them on places.

## How it is trained

`classifier/words.py` makes `words.json`. It needs a file of scored reviews that is not in the repository, because it holds review text.

The reviews are public reviews of New York places from a collection made in 2021 (README). `classifier/prepare.py` keeps reviews of cafes, bookshops, libraries and board game cafes, between 40 and 1,200 characters long, leaves out chains and machine translations, and holds out whole places for testing, so no place is on both sides. `classifier/mine.py` adds reviews picked by wording for the moods a random sample almost never has.

The labels are guesses by larger models, and no person made them. `classifier/score.py` asks an open model one question for each mood and reads the answer as a number from 0 to 1 that keeps the model's doubt. The README says two models scored 11,125 reviews (Gemma 4 31B and Muse Glimmer 1.5 30B) and that their average is the label.

The fit has four steps.

1. Every review becomes a row of ones and zeros: which single words and which pairs of neighboring words it has (`CountVectorizer` with `ngram_range=(1, 2)`, `binary=True`, and only entries in five training reviews or more). Each row is scaled to length one, so a review with n known entries gives each of them 1 over the square root of n.
2. A ridge regression with no intercept predicts each mood's label minus its average over the training reviews. Its strength is the one of 0.3, 1, 3 and 10 that does best on the validation places.
3. The 3,000 entries that matter most are kept: largest weight for any mood, times the square root of how many training reviews have the entry. The regression is fitted again on those alone.
4. The weights are multiplied by 100 and rounded. `spread` is the standard deviation of each mood's label over the training reviews.

`classifier/train.py` is not part of this. It trains the 0.8B model that scored the places.

The README's table compares the word model with the average of the two labelling models on held out New York places: the same order 0.60 on 1,000 random reviews and 0.75 on 1,062 reviews picked by wording, where 1.00 is the same ranking. `docs/evidence/mood-model-table.txt` has each mood. That measures agreement with other models on reviews. How well it reads short typed wishes has not been measured.

## How a sentence is read

The code is `weighed` and `lean` in `src/lib/read.ts`. `ask` in `src/lib/ask.ts` runs first and takes out what is asked for in plain words.

### Cutting the sentence into words

The text is put in lower case, accents are dropped, and an apostrophe inside a word is removed, so "don't" is `dont`. Words are runs of letters and digits. A few spellings are mended on the way ("cofee", "w/o"). Names of this city's neighborhoods and sights are taken out as places and never read as moods. Words of one letter are skipped, as in training.

A word of five letters or more that is not in any list is compared with every known word. If exactly one known word is the same with two neighboring letters swapped, or one letter missing or extra, it is read as that word. A changed letter is not forgiven, because it often makes another word.

### Filler words

`FILLER` in `read.ts` has 162 words that say nothing about a mood however a sentence is put ("a", "really", "somewhere", "want"). A filler word is never counted by itself, and a pair of two filler words is never counted. A pair of a filler word and another word is ("to read").

This means part of the list is never read by the page: 143 of the 1,420 single words are filler words, and 494 of the 1,580 pairs are two filler words. The page can reach 2,363 of the 3,000 entries.

### Pairs

A pair is two words that stand side by side in the same phrase. A comma, a full stop, a "no", or a name of a place between them ends the phrase, and no pair crosses it. A word that was read as its neighbor joins no pair, because the pairs were learned from the neighbor's own sentences.

### The sum

Each known word or pair is counted once, however often it is written. For each mood:

```
lean = (sum of the weights of the known words and pairs) / 100 / sqrt(n) / spread
```

n is the number of known words and pairs found. This is the sum `words.py` does, without the average that the training adds back. So a lean of 1 means one usual spread above an average review, and a lean of 0 means nothing either way. It is a weight. It is not a chance, and the page never shows it as a number.

`sum` in `read.ts` is this line of arithmetic. `lean` calls it with every part, and `why.ts` calls it with one part at a time, so what "Why this mood?" shows is what the reader added up. `src/lib/why.test.ts` checks that the parts come to the lean for every mood, and a one-off comparison of 7,987 texts (every listed entry, every neighbor and 4,000 runs of listed entries) found `lean` and `strongest` the same as before the change, bit for bit. That comparison is not kept in the repository.

### Neighbors

A word that is in no list is looked up in `neighbors.json`. If it is there, it is read as the listed word beside it, with that word's weights, and the page says so: "The word model never learned 'comforting', so it read it as 'cozy'."

`classifier/neighbors.py` makes the table by rule, and nobody picks pairs by hand. Two words are near when the same words stand within two words of them in the reviews. The README says 817,909 reviews were used. A word is a candidate when it is in 30 reviews or more, is not in the list, and is no filler word, kind of place or name. The threshold is set on listed words, whose answer is known: it is the lowest nearness at which near listed words point the same way as often as a word agrees with itself when the model is trained on two halves of the places. A pair is dropped when the bigger model, before the cut to 3,000, has weights for the word that point away from its neighbor's.

"Used in the same spots of a sentence" is close to "means the same" and is not it. Opposites are used alike, so some pairs are odd. `mood.test.ts` counts that 982 of the 985 are read as a mood word when typed alone. The other three are taken first by a plain ask or a mended spelling.

### One word the owner decided

`OWN` in `read.ts` has one entry: "lonely" is read as Meet someone, with a weight of exactly one spread. The owner of the site decided it, because the reviews never taught the model what a lonely visitor wants. No model may add to that table. "Bored" is the owner's word for any place at all: it says no mood, and the page does not say that it was not understood.

## Negation

`ask.ts` marks each word that comes after a "no". The list of such words is `NOT` in that file: no, not, never, without, avoid, hate, the short forms (dont, isnt, cant) and a few in German, French and Spanish. A refusal ends at a full stop or "but", at a comma unless the list plainly goes on ("no cafes, bars or museums"), at words such as "just", "only" and "please", and once it has said what it is about. Phrases that have a "not" and refuse nothing are taken out first ("not sure", "don't mind", "no rush"), and phrases that refuse without one are read as a "without" ("anything but", "instead of", "tired of").

Then `weighed` does three things.

| Where the word stands | What happens to its weights |
| --- | --- |
| The first word of a refusal that is not a filler word | Multiplied by -1, for every mood. "No talking" leans away from what talking leans to, and toward what talking leans away from. The pair that ends at this word is turned round too |
| Any later word of the same refusal | Multiplied by 0. It adds nothing, and it still counts in n |
| "Lonely" after a "no" | Dropped. It adds nothing and does not count in n |

A word counts once, and the first time decides. If somebody writes "no jazz" and later "jazz", jazz stays turned round.

The second row has a side that may surprise: a word that counts for nothing still makes n bigger, so every other word counts a little less. With two known words and one more refused word, each lean is 18 percent lower than without it. `why.test.ts` pins this down as it is today. Changing it would change which moods come out, so it is reported and not changed.

## Which mood is shown

`settle` in `src/lib/mood.ts` picks it, with three thresholds.

| Name | Value | Meaning |
| --- | --- | --- |
| `SHOW` | 0.35 | The strongest mood is shown only when its lean is at least this |
| `SURE` | 1.1 | A new mood replaces the one on show at once when its lean is at least this |
| `GONE` | 0.2 | The mood on show stays until its own lean falls under this |

A new mood that is not sure has to lead twice in a row. This keeps the cover from flickering during typing. The words are read 120 milliseconds after a space or a mark, and 500 milliseconds after a letter, because half a word can look like another one. After that half second, or when the button is pressed, the page takes it that nothing more is coming and settles twice, so the best guess wins.

The mood on show can therefore be an older one that still has a lean of 0.2 or more while no mood reaches 0.35.

### Ties

Moods are sorted by lean, and the sort keeps the order of the file for moods that lean the same. So in an exact tie the mood that comes first in `keys` wins, unless one of them is on show already, which then stays. With real weights an exact tie is rare. "Lonely" alone is the clear case of one mood at 1 and seven at 0.

### The runner-up

`second` in `mood.ts` gives the mood that came second when it is close: its lean is over `SHOW`, and over three quarters of the lean of the mood on show. This rule was in `Wish.svelte` before, with the same two numbers. The page then puts it beside the mood ("or stay a while?") and under "Why this mood?" ("It was close. Switch to Stay a while"). Picking it goes the same way as picking a mood by name: `only` gives a lean of 1 to that mood and 0 to the rest.

## Unknown words and the fallback

| What was typed | What the reader returns | What the page does |
| --- | --- | --- |
| Nothing | `lean` is null | No mood and no line. The button says "Surprise me" |
| Only words in no list | `lean` is null | No mood. After 0.7 seconds: "We could not tell the mood, but we'll find you somewhere." The button deals any open place |
| Only names for a kind of place ("coffee", "a library") | `lean` is null, though the words have weights | No mood. The kind is taken as a plain ask, and the place is dealt by kind |
| Known mood words, none strong enough | A lean under 0.35 for every mood | No mood, as in the row above, unless an older mood is still on show |
| Words that sound like self-harm | Nothing is read | The 988 line, with no paint, no drawing and no reading kept |
| The word list did not load in 8 seconds | Nothing is read | The button still deals a place, and the card says "The moods did not load, so this is a guess in the dark." |

A word that is in no list, has no neighbor and is no slip of a known word adds nothing and does not count in n. "Why this mood?" names up to three of them.

## "Why this mood?"

`why` in `src/lib/why.ts` makes what the page shows, from the same parts. It loads only when somebody presses the line.

| Shown | Where it comes from |
| --- | --- |
| Up to five words and pairs, strongest first | The parts whose number for the mood on show is above 0, sorted by that number, then by the alphabet |
| "a lot", "some", "a little" | The part's number beside the strongest one: two thirds or more, a third or more, less. These two cut points are new in `why.ts` |
| "no" before a word | The part was turned round by a refusal |
| A word read as its neighbor, or a slip put right | `typed` and `mended` from `weighed` |
| Words it does not know | `lost` from `weighed`: in no list, no kind of place, and not half of a known pair |
| "It was close" | `second` |

No number is shown to visitors. `node scripts/read-wishes.ts FILE` prints the numbers for a file of wishes, for the owner's own check with `docs/mood-sheet.md`.

## The safety word lists

`src/lib/grave.ts` is a list of phrases about self-harm, and a second list of phrases that only sound heavy ("dying for a coffee"). `grave` is asked before the word model. When it says yes, no mood is read, the cover loses its paint and drawing, and the two buttons become "Call 988" and "Text 988". When a sentence could be either, it says yes. `src/lib/hints.ts` adds a list about danger from other people, and `worrying` uses both for notes.

These lists are plain word lists and will miss things. They must not be made weaker, and nothing in the word model may run before them or in their place. "Why this mood?" is not shown for such words, and no reading is kept for them.

## Why it is small

- The whole reading happens in the page, so the words never have to leave it. A bigger model would push toward a server.
- It is 35,530 bytes with gzip, fetched when the box is first used, and the first page's scripts have a limit of 102 KB that a test checks.
- A reading is one pass over the words with a table lookup for each, and needs no library. "How your words were read" prints how long it took on the device.
- It is a sum, so every reading can be taken apart exactly. "Why this mood?" is the sum, shown.
- It costs nothing to run.

## Limits

- It was trained on reviews and reads wishes. A review is long and about a visit that happened. A wish is short and about what somebody wants. Nobody has measured how well wishes are read.
- The labels are guesses by two models. Nobody has compared them with what people say.
- The moods come from a study of social networks, with our own questions for places.
- The reviews are in English, of New York, up to 2021, and of four kinds of place.
- It knows words and pairs, and no other word order. Irony, questions and "not X but Y" are beyond it, apart from the rules for "no".
- Words are cut a little differently than in training: training read "don't" as "don", and the page reads it as a "no".
- 637 of the 3,000 entries are filler and are never read.
- The neighbors are made by rule, and some are odd.
- A word that counts for nothing after a second refusal still lowers the other words a little.
- What a word means is decided by the fit, and for one word by the owner. Nobody else adds words or weights.
