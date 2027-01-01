# plaza³

plaza³ ("plaza cubed") picks a real place whose listed hours say it is open right now, in one of seven US cities, and gives you one small thing to try there.

- Live: https://third-plaza.amplify.app
- Video: *link to come*

<img src="docs/card.png" alt="A plaza³ card on a phone, with one thing to try and the place to try it" width="300">

There are no accounts, ratings or tracking. It is built on AWS Amplify Gen 3 with the `aws-amplify` skill from the AWS Agent Toolkit: [how the skill was used](docs/amplify-skill.md).

## What to look at

The commands need Node 24 and `pnpm install` first.

| Claim | File | How to check it |
| --- | --- | --- |
| Surprise me works without JavaScript and without the database | [`src/routes/[[city=city]]/+page.server.ts`](src/routes/%5B%5Bcity=city%5D%5D/+page.server.ts) | Turn JavaScript off and press it. `tests/app.spec.ts` does the same, and `tests/outage.spec.ts` takes the database away |
| More than half of first cards have a line about something at that very place, or a named mural or statue close by. The rest have one for that kind of place, and none has a line that fits anywhere | [`src/lib/tries.ts`](src/lib/tries.ts) | `CITY=seattle node --test tests/week.test.ts` deals a week of first cards and prints the shares for one city in about half a minute. Without `CITY` it does all seven, in about three |
| What you type and where you are never leave the page | [`src/lib/ask.ts`](src/lib/ask.ts) | Type a wish with the browser's network panel open. The first test in `tests/app.spec.ts` watches for it |
| The typed words are read by a small trained model on the device, and it shows its work | [`src/lib/read.ts`](src/lib/read.ts), [`src/lib/Reading.svelte`](src/lib/Reading.svelte) | Type a wish and open "How your words were read". `tests/words.spec.ts` fails if a request or the browser's storage holds the words |
| Visitors can read approved notes and nothing else | [`migrations/20261226013000_stories.sql`](migrations/20261226013000_stories.sql) | `node --test tests/policies.test.ts` reads every rule from the database's own catalog, loosens each one in a throwaway copy (58 ways), and fails if one that matters goes unnoticed. The table is in [`docs/evidence/loosened.txt`](docs/evidence/loosened.txt) |
| Each note's check can be watched, step by step, with the time each step took | [`src/routes/leave/+server.ts`](src/routes/leave/+server.ts), [`src/lib/checked.ts`](src/lib/checked.ts) | Leave a note and open "How this was checked". `tests/receipt.spec.ts` reads the steps for a note that goes up and one that is refused |
| The moods are guesses by a small open model that we trained and ran once, offline | [`classifier/train.py`](classifier/train.py) | The page loads `static/places/nyc-moods.json`, which holds only averages. That model does not run on the site |

## What it does

- Surprise me only picks places whose opening hours we can read and that stay open for at least 45 minutes more, or 90 when there is a choice (or the time limit, when that is shorter). Places with unclear hours are never picked. On a public holiday it goes by the usual hours, leaves out libraries and places that say they close, and tells you to check first.
- Nearby does the same from where you are standing, usually within a mile. The device is asked where it is only when you press it, or ask for something "near me", and the answer stays in the page.
- "Start from" on the front page sets where Surprise me deals from: the whole city, where you are, or a neighborhood. Only the choice is remembered, on the device, and never where you were. Every card names the street. With a starting point it also says how far the place is, and the minutes on foot when it is within a mile and a half.
- "I have" beside it sets how long you have: 30 minutes, an hour, 90 minutes, or all day. With a starting point, a place is dealt only when the walk there and back leaves 20 minutes or more there before it closes, and the card says the sum. Only the choice is remembered, on the device.
- "Going" beside those deals for later: this evening, tomorrow morning or afternoon, or the coming Saturday afternoon. Only places whose listed hours say they are open then for 45 minutes or more are dealt, never on a holiday and never on hours nobody has checked for two years. The card says "Open tomorrow at 10:30 am, until 7:30 pm, by its listed hours. Check before you go." The choice is kept nowhere.
- "Something else to try here" on a card keeps the place and swaps only the little thing to try. No line comes back until the others that fit have had a turn.
- "If the door is shut" goes to the nearest place within half a mile, in a straight line, that a deal could pick at that moment, worked out in the browser. `node scripts/spares.ts` counts 4,915 of the 5,162 places a deal can pick (95.2%) with such a spare, before the clock is looked at.
- No kind of place comes up three times running when another kind fits, and a place already dealt on this device waits until the others run out.
- After three cards in a row, the next "Try another place" shows the three under "Three is plenty. Pick one." "Keep rolling" always deals a fourth. Only those three cards are held, in the page, and no count is shown, kept or sent.
- Type what you are in the mood for, and the cover repaints itself when it recognizes a mood. Open places that fit light up in a list and on the map. It knows this city's neighborhoods, so "coffee in Harlem" stays within a mile of Harlem when it can, and 18 to 35 landmarks in each, so "a bar near the High Line" works too, and "not a cafe" never gives a cafe. The card then says only what had a part in the choice.
- A word the word model never learned is read as the nearest one it knows, and the panel says which: "serene, read as peaceful". The 985 pairs come from how 817,909 public reviews use both words (`classifier/neighbors.py`), with a threshold set by rule and nobody choosing pairs by hand, so some are odd.
- Where the browser can turn speech into words on the device, the mood box has "Say it". It only ever starts with the browser's on-device switch set, and where a browser cannot do that there is no button.
- Bars say that they may be 21 and over, and between five in the morning and five in the afternoon nobody is sent to one without asking. A wish that names a child ("with my 4 year old", "kid friendly") is dealt no bar unless it names a kind of place, and "How this was picked" says so. It goes by a list of words, so it misses some. From December to February no card suggests the patio or the roof, except in Los Angeles. Museums say that entry may cost money, unless the map knows. Outdoor chess tables are only on the map, since nobody lists their hours.
- A place can carry one more line that its OpenStreetMap entry says in so many words: a happy hour that is on now, its one late night of the week, or the year it opened. An age limit from the map replaces our guess. "How we know this place" on a place's page links to that very entry, says which parts are the map's and which are our reading, and when our copy was fetched.
- There are seven cities, each at its own address, such as `/la`. Opening hours follow that city's clock. A link to a place opens in the right city, and Places near me says when you are closer to another one.
- The little models are drawn by `node scripts/sprites.ts` from shapes in that file, into small pixel sheets. The site plays them as pictures, so there is no 3D library to download. They move for about five seconds, or when pointed at, and stay still for people who ask their device for less motion.
- "How this was picked" is under every card dealt to you: how many places there were, how many were left after each thing that had a part, and that one was drawn. The counts come from the dealer itself (`deal()` in `src/lib/ui.ts`), and `tests/week.test.ts` counts them again on its own.
- Every draw has a seed. "How this was picked" ends with it, the minute and the start, and `node scripts/redeal.ts nyc <seed> <minute>` prints the same place and the same counts. A card with a start or a time limit names them, and they go after the minute: `<start> 0 <limit>`. A card dealt for later says so, and takes the word `ahead` at the end. A card that anybody can run again also has "Deal it again here", which deals the same seed, minute, start and time limit afresh in the browser and says whether the same place and the same counts came out. When your location, typed words or earlier cards had a part, the card says so and gives no code, because those stay on the device.
- "Watch it on the map", under "How this was picked", replays that same deal on the map a step at a time. Every place starts as a dot, each step fades the ones it left out, and the last dot is the card. "I have" on that page deals the same seed again with other minutes. The lines come from the same record as the card's ([`src/lib/Draw.svelte`](src/lib/Draw.svelte)), and `tests/draw.spec.ts` compares the two.
- "A place for two" makes a link that carries one person's neighborhood and minutes after the `#`. The other person adds theirs, and both phones deal the same place: one that each of them can walk to and stay at for 20 minutes or more within their own time. No server takes part. [How the draw works](docs/architecture.md) has the link format, the walking estimate and what is left out.
- "Why this mood?" under the mood box lists the words that counted toward the mood, each as "a lot", "some" or "a little", and offers the runner-up when it was close ([`src/lib/why.ts`](src/lib/why.ts), [how the model reads a sentence](docs/mood-model.md)).
- A card gives its facts as rows: hours, the walk, how long there is to stay when a time was set, and the address.
- "Roll together" makes a link for two or more people. The seed and the start ride after the `#`, which a browser never sends to a server, so every phone deals the same place by itself. The link is good for 30 minutes, and it can carry the whole city or a neighborhood, never where you are.
- "Roll a hop" deals up to three places in a row, each within half a mile of the last in a straight line and open when you would get there. Times are a guess: 45 minutes at each stop and 10 to the next. `node scripts/rehop.ts nyc <seed> <minute>` prints the same hop. On a weekday at 3 pm, 80% of New York hops have three stops and 30% of Los Angeles ones; `tests/week.test.ts` prints every city. With a mood chosen, every stop is dealt by that mood, as a card is. Such a hop has no code and no link to send, because nobody else can deal it again. "Walk it" opens walking directions through every stop in Google Maps, and "Take this hop with me" keeps the stops under Saved as one hop, in order, on this device.
- On a wide screen a card has "Open on your phone", a QR code of its own link drawn by `src/lib/qr.ts`. A plan's time rides after the `#` too.
- The map can stand up. "3D map" tilts it, and each place then wears a small round sign with the pixel mark of its kind, in the paint of its cover, over pale buildings. A place's own page has "See it in 3D", which flies down, goes round the place once and rests. Any touch stops the turn, and people who ask for less motion get the tilted view with no flight.
- Little plans stay on your device until you finish with them. Pick a later time and the browser makes a calendar file with a reminder half an hour before. Times are only offered when we can read the hours and the place stays open for at least 45 minutes more. Nothing is sent anywhere.
- Shared links have a picture with the suggestion and the place in it. The server draws it with `src/lib/server/picture.ts`, from the same models and letters, and only from words that are already in this repository.
- Notes are one or two sentences. An open safety model, gpt-oss-safeguard on Amazon Bedrock, reads each new one once. A clear pass makes it public at once. Anything it doubts is refused there and then, and the writer is told why. If the model cannot be reached, the note is not published. Nobody approves notes by hand.
- "How this was checked" is under the answer to every note: that contact details were looked for, how long the database took to keep it, how long the model on Bedrock took and what it said, and whether it went up. The times are that request's own. Where the owner sets `TRY_CHECK=on`, the About page also has a box to try the check on a sentence that is kept nowhere. Tries are limited for each visitor, and to 200 a day for everybody, by `try_check` in the newest migration.
- The About page prints the rules the safety model is given, word for word from the code, with the model's name and the exact request. Each receipt carries a short code of those rules, and the note keeps it. "Ask the database yourself" on the same page sends five requests from your own browser and shows which rule answered each: one read that is answered, one that comes back empty because the rows are hidden, and three things that are refused. The fifth calls the function that keeps a note, without our server's key, and the function itself says no.
- Strings on the map join two real notes when one followed the other to the same kind of moment in a second place. Made-up examples say so and never get a string.

## How it is built

```mermaid
flowchart LR
  subgraph Amplify[AWS Amplify Gen 3]
    Files[Place lists, static files on the CDN]
    Moods[Mood averages, static files on the CDN]
    Server[SvelteKit server: pages and the note route]
    DB[(Postgres with row level security)]
    Auth[Sign-in, with sign-up off]
  end
  OSM[OpenStreetMap] -->|scripts/places.py| Files
  Reviews[Public reviews, up to 2021] -->|0.8B model, once, offline| Moods
  Words[List of 3,000 words and pairs] -->|reads what you type, in the page| Browser
  Files --> Browser
  Moods --> Browser
  Server -->|finished pages| Browser
  Browser -->|new note| Server
  Server -->|one function, opened by a secret| DB
  DB -->|approved notes only, through the Data API| Browser
  Server -->|a new note's words, once| Model[gpt-oss-safeguard on Amazon Bedrock]
  Model -->|one word| Server
  Person[A person] --> Auth
  Auth -->|takes a note down, or puts one back| DB
```

The site is SvelteKit on AWS Amplify Gen 3, and uses its hosting, server rendering, managed Postgres and sign-in. The map is MapLibre with OpenFreeMap tiles. Pages arrive as finished HTML, so links preview properly and "Surprise me" works without JavaScript.

### What Amplify does here

| Piece of Amplify | Its job in plaza³ | Where to look |
| --- | --- | --- |
| Hosting, server rendering and the CDN | One SvelteKit server makes every page, and the CDN serves the place lists straight from files | `amplify.jsonc`, the adapter in `vite.config.ts` |
| Managed Postgres | Notes, requests to remove one, and reports about a place | `migrations/` |
| Data API with the publishable key | Pages read approved notes straight from the database, with no route of ours in between | `notes()` in `src/lib/data.ts` |
| Row level security | The database decides who reads what, so the key that every browser gets shows approved notes and nothing more | `tests/policies.test.ts` |
| Sign-in, with sign-up turned off | One reviewer, whose account is made by hand | `backend.auth` in `amplify.jsonc`, `src/routes/review` |
| Secrets | The key that lets a note in never reaches a browser | `src/env.ts`, `src/routes/leave/+server.ts` |
| Two environments | A preview with its own database, where every migration runs first, then production. The preview's password is checked by this site's own code | `src/hooks.server.ts` |
| Managed firewall | On by default. When it stops a note, the form says so in plain words | `REFUSED` in `src/lib/data.ts` |
| A Bedrock integration that names the model, and the environment's own role | The integration records the one model and its region for the environment. The server signs each call itself with the environment's role, which may call that model, write its logs and reach its backend, and nothing else. There is no key in the code | `src/lib/server/look.ts`, and the role's whole policy in [`docs/evidence/bedrock.md`](docs/evidence/bedrock.md) |
| Metrics in CloudWatch | One command says whether the backend is awake and how much of the free plan is used | `node scripts/usage.ts`, and December's output in [`docs/evidence/usage.txt`](docs/evidence/usage.txt) |
| Rollback | A bad deploy is undone without a rebuild. We ran it on the preview: 2.1 seconds back, 1.6 seconds forward | [`docs/evidence/rollback-drill.txt`](docs/evidence/rollback-drill.txt), [`docs/judging-weeks.md`](docs/judging-weeks.md) |
| Skew protection | A page somebody has open keeps getting the scripts of the deployment that made it, so a deploy does not break it. Most of this site's code loads only when it is needed, which is the case this covers. Amplify does it with one cookie, on by default | [`docs/evidence/on-by-default.txt`](docs/evidence/on-by-default.txt), `node scripts/cookies.ts` |
| Amplify's cache | A card's share picture is drawn once, then served from the cache for a day. Pages are not cached | `src/routes/card.png/+server.ts`, the same evidence file |
| Continuous backups | Production's notes can be restored to any minute of a window that Amplify keeps. We have read the window and have not run a restore | The same evidence file |

The output behind this table is kept in [`docs/evidence`](docs/evidence/README.md).

Left out on purpose: Git deploys, because a push would build and go live with nobody's yes, and edge caching of pages, because a note that was taken down has to be gone the next time anybody looks.

Places, moods and what is close by are static files, one of each for every city, and a page loads only its own. If the database is asleep or paused, Surprise me, mood matching, search and the map still work, and the site says that notes are unavailable.

| Folder | What is there |
| --- | --- |
| `src/routes` | Pages, the save route and the reviewer's page |
| `src/lib` | Logic with its tests, and the components |
| `migrations` | Tables, policies and functions |
| `scripts` | Builds the lists of places from OpenStreetMap and checks their links |
| `classifier` | Everything about the mood model |

## Run it

You need Node 24, pnpm, Docker and the AWS CLI with Amplify Gen 3.

```sh
git clone https://github.com/msradam/plaza3.git && cd plaza3
pnpm install
aws amplifygen3 local run
```

Docker has to be running. This starts a local database, applies the migrations and prints the site's address. It has places and no notes. To add the made-up examples, use a second terminal:

```sh
aws amplifygen3 local db query --file dev/examples.sql
```

To save notes, put a `STORY_SECRET` of 32 characters or more in `.env.local`, start the site again, and give the database the matching key once:

```sh
aws amplifygen3 local db query "$(node --env-file=.env.local scripts/gate.ts)"
```

A local run has no model to ask, so a saved note is not public until somebody approves it at `/review`. Make a local account for that, which asks for a password of 12 characters or more, and put it on the list of reviewers:

```sh
aws amplifygen3 local backend user create --email you@example.com --email-verified
aws amplifygen3 local db query "insert into public.admins values ('$(aws amplifygen3 local backend user get --email you@example.com --query Id --output text)')"
```

Checks:

```sh
pnpm exec playwright install   # once, for the three test browsers
pnpm verify                    # everything below, in order
pnpm check                     # types
pnpm test                      # logic, database rules, and a simulated week
pnpm test:browser              # a production build in Chromium, WebKit and Firefox
```

None of these needs an AWS account. The database tests run every migration in a Postgres inside the test, then try to read and write as a visitor, as somebody signed in and as a reviewer. They also loosen every rule by machine, 58 ways, and check that each one that matters is noticed: 49 are caught, and the other 9 change nothing a visitor can reach, with the reason written beside each. The simulated week deals about 38,000 places in the seven cities and fails if one is refused, farther than it had to be, about to close while another stays open, or given a reason that is not true. The browser tests use a stand-in for the database, which they also make refuse and hang, and run axe on 14 pages at two sizes.

Real phones and screen readers have not been tested yet, and WebKit is close to Safari but is not Safari.

## Privacy and safety

- The words you type in the mood box and your location never leave the page. The map asks OpenFreeMap for the streets on screen, so that service can see roughly which area you are looking at.
- Plans, saved places and unfinished notes are kept in your browser only.
- Opening the site sets one cookie, `__odpl`. Amplify sets it so that an open page keeps working through a deploy. It names the deployment, is the same for every visitor, cannot be read by scripts, and is gone after a day. `node scripts/cookies.ts` prints it for the live site.
- Visitors can read approved notes and nothing else. Row level security enforces that in the database.
- A note comes in through one server route. It refuses links, emails and phone numbers, and limits how much one connection can send, using a code that changes daily in place of the internet address.
- A new note's words go to Amazon Bedrock once, and nothing goes with them. The place, the time and the sender's internet address are not sent. The model's rules are in `POLICY` in `src/lib/server/look.ts`, and our own word lists are asked first.
- Every note has "Ask us to remove this" under it. Asking hides the note at once, whoever asks. One visitor can ask five times an hour and fifteen times a day.
- The person who looks after the site signs in at `/review`, and can take a note down or put one back. Nobody can sign up; that account is made by hand. `node scripts/take-down.ts` takes a note down from a terminal, with no account on the site.

## The mood model

The eight moods come from a study by [Langlais and Vaux (2022)](https://doi.org/10.4018/ijthi.293201). It found nine traits of a third place and tested its scale on four social networks: Facebook, Snapchat, Instagram and Twitter. It did not test cafes. We borrowed eight of the nine and wrote our own questions for cafes and shops ([`classifier/dimensions.json`](classifier/dimensions.json)). Nobody has tested those on places.

Two different things read the moods, and only the first one runs on the site.

1. What you type is read in your browser by the word model, a small model we trained: 3,000 words and word pairs, each with a weight for every mood, in 101 KB. [`classifier/words.py`](classifier/words.py) fits the weights to the same scored reviews, and [`src/lib/mood.ts`](src/lib/mood.ts) adds up the weights of the words it finds. It is a linear model, so no neural network runs in the browser.
2. What suits a place was worked out once, offline. We trained an open 0.8B model ([Intern-Decision-0.8B](https://huggingface.co/internlm/Intern-Decision-0.8B)) on public reviews of New York places, from a collection made in 2021. Gemma 4 31B and Muse Glimmer 1.5 30B, two larger open models, scored 11,125 reviews, and the 0.8B model learned from their average. It then read at least ten reviews for each of 2,510 places in the seven cities, and 2,294 places on the site today have moods from it. The site holds only the averages, 100 KB in all.

This table compares each method with the average of the two larger models, on New York places the 0.8B model had not seen in training. Nothing here measures it in the other six cities. A 1.00 would be the same ranking.

| | 1,000 random reviews | 1,062 harder reviews |
| --- | --- | --- |
| 0.8B model, untrained | 0.45 | 0.58 |
| The word model in the browser (101 KB) | 0.60 | 0.75 |
| Full word counting | 0.70 | 0.79 |
| Larger 4B model, untrained | 0.70 | 0.79 |
| **0.8B model, trained** | **0.88** | **0.91** |

The table measures agreement with two other models, and [`docs/evidence/mood-model-table.txt`](docs/evidence/mood-model-table.txt) has the count for each mood. Nobody has compared the 0.8B model with what people would say. How well short typed wishes are read has not been measured. Review text and model weights are not in this repository.

## What people have mentioned

A card can say "People have mentioned a fireplace", suggest "Sit near the fire, if it's lit", and a wish for a fireplace finds one. `classifier/things.py` counts 32 such things in the same public reviews with fixed word rules. No model is involved. At least three reviews of a place, and one in every 200, must bring a thing up, and one of them must be from 2016 or later. The result, place numbers and names of things, is in `scripts/things.json`. 1,522 places on the site have at least one.

A Google listing is only paired with a place on the map when it is close, has nearly the same name and is a fitting kind of business. Words such as "patio" can still be about the bar next door, and anything may have changed since 2021, so the site says "people have mentioned" and never "there is".

## Something close by

When nobody has mentioned a thing at a place, the card may send people to a sight first: "Find the mural "Paper Chase" nearby, then one of its colors in here." `scripts/nearby.ts` joins the best sight with a short name to each place, and leaves out tributes, protest and faith. Other cards can add "Before or after, find the mural "Greetings from Sunnyside", about 200 feet away". Both are murals, sculptures, statues, fountains, clocks, viewpoints and little free libraries from OpenStreetMap, within about three minutes' walk in a straight line. `scripts/places.py` leaves out memorials, religious figures, graffiti, anything indoors, private or ticketed, and artwork beside a museum. The lists are in `static/places/*-near.json` and load only when a place is picked or opened.

The same script keeps what a place is when the map is more exact ("Tiki bar", "Comic shop"), its food, whether it is upstairs or downstairs, and wheelchair access.

## Limits

- Seven cities and 7,784 places: 4,148 cafes, 1,990 bars and pubs, 522 libraries, 366 bookshops, 249 galleries, 230 museums, 186 spots with outdoor chess tables, 80 record shops and 13 game cafes, 6 of them in New York.

  | City | Places | With hours | With moods | With things people mentioned |
  | --- | --- | --- | --- | --- |
  | New York | 3,419 | 2,356 | 794 | 595 |
  | Seattle | 1,025 | 879 | 295 | 258 |
  | Chicago | 907 | 520 | 311 | 198 |
  | San Francisco | 867 | 577 | 351 | 175 |
  | Los Angeles | 743 | 405 | 279 | 143 |
  | Boston and Cambridge | 382 | 263 | 129 | 74 |
  | Philadelphia | 441 | 341 | 135 | 79 |

- 5,341 places list opening hours, and the site can read 5,170 of them. The rest are on the map but are never picked by Surprise me.
- Late at night few places are open, so the same one can come up again.
- Hours and places come from OpenStreetMap and can be out of date. For 35% of the places with hours, nobody has touched the map entry or checked the hours for two years. The card says so, and those places come up less often.
- Places without moods still turn up in Surprise me. Moods come from reviews written up to 2021, so newer places have none. Museums, galleries, record shops and chess tables have none yet either, and only four bars do, because we have not scored reviews of those kinds.
- Amplify's free plan pauses a backend after seven days without use, and visitors do not wake it. `aws amplifygen3 backend resume` does.

## Costs

Training was a one-time cost of about $7.60 in rented GPU time: $5.18 for the final run and $2.42 for earlier tests. The mood model does not run on the site, so there is nothing to pay each time somebody asks for a place. Reading a new note on Amazon Bedrock is paid for by use, outside Amplify's plan.

<!-- Add what one note costs, once it shows on the bill. -->

The app is built to fit Amplify's free Basic plan, which allows 5 vCPU-hours and 100 BCU-hours (database time) a month.

In its first four days, December 26 to 29, 2026, while it was built and tested, Amplify's own metrics counted about 800 pages made by the server in 0.025 vCPU-hours, and the database used 4.6 BCU-hours. Builds share the CPU allowance and are not in that count. `node scripts/usage.ts` prints the same numbers for the current month.

<!-- Add the AWS running cost here once it is confirmed on the bill. -->

## Credits

- Places: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Tiles: [OpenFreeMap](https://openfreemap.org). Positions of landmarks: Wikipedia.
- Moods: Langlais and Vaux (2022), [doi 10.4018/ijthi.293201](https://doi.org/10.4018/ijthi.293201), CC BY, adapted.
- Reviews: Google Local Data 2021, UC San Diego. Li, Shang and McAuley (2022); Yan et al. (2023).
- The cover that changes while you type was inspired by [ShapeShift](https://github.com/anishfn/shapeshift) by Anish Gupta.
- Typeface: Gabarito, SIL Open Font License.

The code is under the MIT license. The places, hours and sights in `static/places` come from OpenStreetMap and stay under the ODbL.
