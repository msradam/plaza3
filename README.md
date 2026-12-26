# plaza³

**A little thing to try, somewhere you can walk in.**

Say it "plaza cubed". Press "Surprise me" and it picks a bookshop, café, library or game café in New York that is open right now, with one small thing to try there: *Find the tiniest book on one shelf.* Take the card with you. If you go, leave a note for the next person.

No account, no ratings, no tracking.

<!-- Add the live address and the video here once both are public. -->

## What it does

- **Surprise me** only picks places whose opening hours we can read and that stay open for at least 45 minutes more. Holidays and unclear hours count as unknown, so those places are never dealt.
- **What are you in the mood for?** The cover repaints itself as you type. The reading happens in the page with a list of 3,000 words. Nothing you type is sent.
- **Little plans** stay on your device until you finish with them.
- **Notes** are one or two sentences. A person checks each one before it is public.
- **Strings** on the map join two real notes about the same kind of moment in two places. Made-up examples say so and never get a string.

Pages arrive as finished HTML, so links preview properly and "Surprise me" works without JavaScript.

## Run it

You need Node 24, pnpm, Docker and the AWS CLI with Amplify Gen 3.

```sh
pnpm install
aws amplifygen3 local run
aws amplifygen3 local migration apply
```

Saving a note needs `STORY_SECRET` (32 characters or more) in `.env.local`. `scripts/gate.ts` prints the database key that goes with it. `dev/examples.sql` holds the made-up examples.

```sh
pnpm check   # types
pnpm test    # logic
pnpm build
```

## How it is built

SvelteKit on AWS Amplify Gen 3, with its managed Postgres. Browsers can read approved notes and nothing else, enforced by row level security. Notes come in through one server route, which checks them, limits how many one connection can send, and calls one database function. The map is MapLibre with OpenFreeMap tiles.

| Folder | What is there |
| --- | --- |
| `src/routes` | Pages, the save route and the reviewer's page |
| `src/lib` | Logic with its tests, and the components |
| `migrations` | Tables, policies and functions |
| `scripts` | Builds the list of places from OpenStreetMap |
| `classifier` | Everything about the mood model |

## The mood model

The eight moods come from a study of third places by Langlais and Vaux (2022). We wanted to know which moods suit which places, so we trained a small open model (0.8 billion parameters) to read a public set of place reviews from 2021. Two larger open models scored 11,125 reviews, and the small one learned from the average of the two.

This table compares each method with that average, on places none of them had seen. A 1.00 would be the same ranking.

| | 1,000 random reviews | 1,062 harder reviews |
| --- | --- | --- |
| Small model, untrained | 0.45 | 0.58 |
| Browser word list (101 KB) | 0.59 | 0.74 |
| Full word counting | 0.70 | 0.79 |
| Larger 4B model, untrained | 0.70 | 0.79 |
| **Small model, trained** | **0.88** | **0.91** |

It measures agreement with two other models, not with people, and it says nothing about how well short wishes are read. The final training run cost about $5.18.

The trained model does not run on the site. It ran once, offline, and the site only holds the averages for each place. The review text and the weights are not in this repository.

## Credits

- Places: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Tiles: [OpenFreeMap](https://openfreemap.org).
- Moods: Langlais and Vaux (2022), [doi 10.4018/ijthi.293201](https://doi.org/10.4018/ijthi.293201), CC BY, adapted.
- Reviews: Google Local Data 2021, UC San Diego. Li, Shang and McAuley (2022); Yan et al. (2023).
- The cover that changes while you type was inspired by [ShapeShift](https://github.com/anishfn/shapeshift) by Anish Gupta.

MIT license.
