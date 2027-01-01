# How the draw works

This page is about the part of plaza³ that picks a place: the deal, the record it keeps of itself, the map that replays that record, and the link that lets two people get one place that fits them both. The README covers hosting, the database, the note check and the mood models. Every count here can be reproduced with the commands at the end.

## Where things run

The deal runs in the visitor's browser. The page loads one file of places for its city (3,419 places for New York, 792 KB before compression) and everything after that is arithmetic on the device. The words typed into the mood box, the device's location, the start, the minutes and the seed of a draw are never sent to the server. The server draws only when JavaScript is off, from the same files.

That choice is what makes the rest possible. A draw that happens on the device can be replayed on the device, shown on a map with no request, and shared as a short code that a second device turns back into the same card.

## One deal, one record

`deal()` in [`src/lib/ui.ts`](../src/lib/ui.ts) takes the places, a time and what the visitor asked for, and returns one place with one thing to try there. On the way it narrows the list in steps, in this order:

1. Places open for 45 minutes or more from now.
2. Corner shops and the like are left out.
3. Anything the visitor said no to is left out.
4. Places whose hours still allow a stay after the walk there.
5. Places that fit the minutes the visitor has: the walk there and back, and 20 minutes or more at the place.
6. For two people, places that also fit the second person's minutes from the second start.
7. Bars before 5 pm are left out unless asked for.
8. Wheelchair access, when asked for.
9. Places the map says charge for entry, when the visitor asked for free.
10. The kind of place asked for, then things asked for, then places not dealt on this device before.
11. Rings of distance: half a mile, a mile, two miles. The nearest ring that has anything wins.
12. Places that suit the mood, when there is one.
13. A kind is drawn at random, weighted so that common kinds do not crowd out rare ones.
14. One place is drawn.

Each step that removes anything is written to a list with the count that is left. That list is the text under "How this was picked" on a card. The same pass also writes, for every place, the number of the step that removed it. That second record is what the map reads.

Both records come from one function, `sift`, so they cannot disagree. Nothing downstream counts places a second time. `tests/week.test.ts` deals 3,645 cards across the seven cities and a week of hours, recounts every step from the place files alone, and checks that the per-place record shows exactly the stated count at every step. Its last run printed `3645 cards, 2562 with a time limit, 20347 counts, 0 wrong`.

When nothing is found, the deal hands the same two records to the page through a callback, and the page can show where the places went. No draw is claimed in that case.

## Watching a deal on the map

"Watch it on the map", under a card's counts, opens [`src/lib/Draw.svelte`](../src/lib/Draw.svelte). It draws every place in the city as a dot and steps through the record. A dot that a step removed turns pale and small. When 400 or fewer are left, the map moves to them. The last step marks the place that was drawn.

The map asks for nothing new. Each place carries one number, the step that removed it, and each step changes a single paint rule on the map layer (`gone <= step`). No geometry is rebuilt between steps, so stepping is instant on a phone.

A time control on the same panel deals the same draw again with other minutes: same seed, same minute, same start. The visitor sees the time step cut the city down to what an hour or half an hour reaches, and whether the same place survives.

The panel is the text equivalent of the map. It lists the counts as an ordered list, marks the current step, and announces a step once it has settled. "Back a step" and "Next step" are ordinary buttons. With reduced motion asked for, the deal is shown finished and the steps are still there to walk through. The view is loaded only when somebody asks for it, so the first page is no heavier.

## A place two people can both reach

Two people who start in different neighborhoods can get one card that fits both. No server takes part, and no account exists.

1. The first person picks a neighborhood and 30, 60 or 90 minutes. The page makes a seed with `crypto.getRandomValues` and writes a link: `#meet=<seed>.<minutes>.<neighborhood>`.
2. The second person opens it, picks their own neighborhood and minutes, and sees how many places fit both right now. That count is the deal's own.
3. "Pick one for us" writes a second link: `#roll=<seed>.<minute>.<rolls>.<start>~<minutes>~<second start>~<minutes>~<number of places>`.
4. Either person opens that link and gets the same card: the same place and the same thing to try, with each person's walk and time there.

Everything sits after the `#` in the address, which browsers do not send to servers. The link holds a neighborhood name and a number of minutes for each person. It never holds coordinates. "Use the neighborhood nearest me" asks the device where it is, picks the nearest neighborhood in the page, and keeps only the name.

A place fits when both walks there and back, at the pace below, leave 20 minutes or more at the place within each person's time, and the place stays open that long. The distance rings go by the longer of the two walks, so the draw favors places that are fair to both over places next door to one of them. The neighborhood of the first person gets no preference, which it would in a draw for one.

The draw is deterministic: a seeded generator (mulberry32), the minute the second person answered, the two starts and the two times. The link also carries how many places the file had. If the two devices hold different place files, the same seed would give different cards, so the page refuses the link and says why. A link is good for 30 minutes, since opening hours move.

When nothing fits both, the page deals again with more time on the second person's side and says how much would find a place. It does not guess.

This is a small coordination protocol and not cryptography. The second person learns the first person's neighborhood, because the first person chose to send it. Nobody else learns anything, because nothing is sent.

## The walking estimate

Distance is a straight line between two points. Minutes on foot are that distance at 25 minutes a mile.

A mile of walking takes about 20 minutes. On a street grid the way is longer than the straight line by a factor between 1 and 1.41, and 1.27 on average (4/π), so 25 minutes for each straight-line mile is the honest average. Until January 2027 the card and the time budget used 20 and only the opening-hours check used 25. An hour then admitted a place a full mile away with "20 minutes there", which on real streets is nearer 10. All three now use 25. An hour reaches 0.8 miles, and half an hour reaches 0.2.

What this does not know is water. We ran the deal from about 780 starts in New York and 353 in Boston and counted how often the place was on the other bank of a river. A plain draw crossed water in 0.13% of New York deals and up to 2% in Boston. Asking for a rare kind of place raised it to 3.6% in New York and 11% in Boston. In those cases the minutes are too low by a factor of two to five. The About page says that a river may be in the way.

Three better estimates were sized and not built:

| Option | What it would cost | Why not |
| --- | --- | --- |
| A street graph in the browser | About 2 to 6 MB for New York alone, by our estimate. The place file is 792 KB | Too heavy for a first visit on a phone, and too much to test before the deadline |
| A routing service such as Amazon Location | $0.50 per 1,000 pedestrian routes | It would send the visitor's location to a server, which the site promises never to do |
| Hand-drawn water lines with their bridges | 1 to 3 KB a city, about two days of work | The best next step. Not done yet |

## Free to enter

Somebody who types "I have no money" or asks for a free museum gets places that hold `free`: libraries, and museums and galleries that OpenStreetMap tags `fee=no`. When none is in reach the deal used to fall back to any museum. From Midtown, 200 draws for "free museum" gave 86 museums that the map says charge. The deal now leaves out places tagged `fee=yes` before it falls back, and says so as a step. A museum with no tag can still come up, and its card says "Entry may cost money."

Privately owned public spaces were looked at as a new source of places to sit for free. New York's open data lists 392 buildings and gives no clock times for the 56 with restricted hours, and a 2017 audit by the city's Comptroller found 182 of 333 sites missing required amenities. Sending people to a lobby that may be locked is worse than not listing it, so they were left out.

## What the server never sees

| Thing | Where it lives |
| --- | --- |
| Words typed in the mood box | The page. Read there by the word model |
| The device's location | The page, until the tab closes |
| Start, minutes, seed and place of a draw | The page, and the part of the address after `#` when shared |
| Both people's neighborhoods and minutes | The part of the address after `#` |
| Saved plans | The browser's storage |
| A note somebody leaves | The server and the database. This is the one thing that is sent |

`tests/draw.spec.ts` records every request a second phone makes while it answers a link for two and rolls the card, and fails if any request carries either neighborhood, the seed or the link. `tests/app.spec.ts` and `tests/words.spec.ts` do the same for typed words.

## Commands

The commands need Node 24 and `pnpm install`.

| Claim | Command |
| --- | --- |
| The map's record matches every count on every card | `node --test tests/week.test.ts` (about three minutes for all seven cities) |
| A deal's lines, its per-place record and its card agree, and a miss claims no draw | `node --test src/lib/how.test.ts` |
| A card for two fits both people, is the same on both devices, and is refused when the place files differ | The same file, and `pnpm exec playwright test draw.spec.ts` |
| Any card for two can be dealt again from the place files alone | `node scripts/redeal.ts nyc <seed> <minute> "NoHo" 0 90 "" "Chelsea" 90`, with the values under the card's counts |
| Three cards in a row with 30 minutes from NoHo all stay within the walk | `node --test src/lib/how.test.ts` |
| Asking for free never deals a place tagged as charging while another is in reach | The same file |
