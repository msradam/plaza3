---
name: plaza³
description: One open place and one small thing to try there.
colors:
  ink: "#1c1430"
  ink-hover: "#3a2c5c"
  quiet: "#5d5672"
  soft: "#f0ecf6"
  soft-hover: "#e2daee"
  white: "#ffffff"
  coral: "#ff6a45"
  yellow: "#ffcf45"
  mint: "#9be3bd"
  sky: "#a9c8ff"
  pink: "#ffb8d2"
  lilac: "#cdbbff"
typography:
  display:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "clamp(52px, 6.4vw, 104px)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  heading:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.03em"
  row-title:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 450
    lineHeight: 1.35
  small:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 550
  emphasis:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
  button:
    fontFamily: "Gabarito Variable, Arial, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
rounded:
  box: "34px"
  inner: "24px"
  field: "16px"
  pill: "99px"
spacing:
  edge-wide: "48px"
  edge-medium: "28px"
  edge-phone: "20px"
components:
  pill:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    padding: "12px 22px"
    height: "48px"
  pill-hover:
    backgroundColor: "{colors.ink-hover}"
  pill-soft:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  pill-soft-hover:
    backgroundColor: "{colors.soft-hover}"
  pill-chosen:
    backgroundColor: "{colors.soft-hover}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  field:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.inner}"
    padding: "7px 34px 7px 12px"
  pill-white:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
    height: "44px"
  cover:
    textColor: "{colors.ink}"
    rounded: "{rounded.box}"
    padding: "24px"
  facts-panel:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.inner}"
    padding: "24px"
---

# Design of plaza³

## Overview

plaza³ is a playful friend at the next table. Somebody has a free hour, often alone and mostly on a phone, and gets one open place with one odd little instruction. The page is white and quiet, so that a single painted cover with a pixel drawing on it is what people remember.

The moment to protect is the deal: the cube is thrown, one instruction arrives in very large type, and a drawing sits beside it. Anything that competes with it goes.

The instruction comes first. What there is to try comes before the name of the place, on the card and in every list. To test this, cover the names: the page should still make somebody curious.

## Colors

Ink is for words and for the one main action on a screen. Quiet is for facts such as the kind of place and its hours. Soft is for moods and second actions. White is the page and the facts panel.

Coral, yellow, mint, sky, pink and lilac are cover paints. They fill a cover or the small round picture in a list. Pink is also for an error, an empty page and a question we ask. The shared roll draws from yellow, mint, sky and lilac. Text on every paint is ink.

Ink fill means the one main action. What is chosen (a mood, a time, a view of the map) is the soft hover fill with a 2.5 px ink ring inside it, so it can never be taken for the main button.

Paint stays on covers. There is no paint on buttons, links, headings or page backgrounds. The reply that gives the 988 number has no paint and no drawing.

The paints are listed once, as `PAINT` in `src/lib/ui.ts`. The rest are properties at the top of `src/lib/app.css`.

## Typography

Gabarito does everything, and size and weight make the levels. One line on a screen is very large (on a phone it is 36 to 52 px, and no page headline is smaller than 36). Below it are headings at 30, small box headings at 24, row titles at 21, facts at 17 and small print at 15. About's headings are 26, the size at which a heading's first line sits on the line of the text beside it. Type on a cover is fitted to the cover and is outside these steps.

There are six weights: 450 for reading, 550 for small print, 600 for emphasis and links, 700 for buttons, 750 for row titles and 800 for headings.

Under any name there are three levels and no more: one ink line that decides (is it open, what to try), quiet facts, and small print at 15. A note about how the app works goes under "How this was picked" or on About, and not under a name. A count is a number in a narrow column with its words beside it.

A card's headline has three sizes by length: up to 45 letters, up to 70, and longer. Headlines are balanced over their lines, and paragraphs avoid a last line of one word.

## Layout

Everything lines up on the page edge: 48 px on a wide screen, 28 below 900 and 20 below 600. The front page has the headline on the left and the mood box on the right, and one column on a phone. A card has the instruction on the left and the facts on the right.

On a phone "Try another place" stays on the screen, and the drawing gives up its room first. The row of moods scrolls sideways there, and one mood is always cut off at the edge to show that there are more.

## Elevation & Depth

The only shadow is under an open menu, which floats over the page. There are no blurs, and no gradients as decoration. A box is told apart by its fill. Depth belongs to the pixel models, which carry their own shading and cast their own shadow on the paint.

## Shapes

A box on the page has 34 px corners, a box inside it or over the map has 24, and fields have 16. Only something to press, or a short notice, is fully round.

A pill means press. A round pill is a mood or an action. A choice from a list (where to start, how long, when) is a field: a soft box with 24 px corners, a quiet label over the chosen value, and a small arrow. Going to another view, or changing the city, is an underlined link.

## Components

| Component | File | How it looks and behaves |
| --- | --- | --- |
| Pill | | Ink for the one main action, soft for the others, white on a cover. When a step fails, the way out is the ink one |
| Mood box | `Wish.svelte` | The example inside it is at 72% opacity, also while it types itself. The line under the drawing says back what was heard, and what we cannot do, before the button is pressed |
| Card | `Card.svelte` | One label above the headline says whose words it is. The facts sit in a white panel |
| Row | `Rows.svelte` | A round picture, the thing to try, the place, then the facts. Saved plans and the three to pick from are rows too |
| Field | front page | A native select drawn as a soft box. The label is quiet and small, the value is ink at 600 |
| Receipt | `Card.svelte`, `Hop.svelte` | The counts under "How this was picked": each number in a column, its words beside it |
| Drawings | `Art.svelte` | Pixel models that turn slowly. They are never icons for buttons |
| Focus | | A 3 px ink ring, 3 px away |

What moves: the cube when it is thrown, the drawings, a card as it opens, the counts running down under "How this was picked", a plan tucking away when it is saved, a note being set down, and the mood box changing its paint. With reduced motion set, nothing does.

## Do's and Don'ts

- Do say each thing once. If the headline says it, no caption repeats it.
- Do use plain words and short sentences.
- Do keep targets at least 44 px high.
- Do rank what sits under a name. A wall of lines in one weight, or a stack of disclaimers, is a fault.
- Don't show stars, scores, rankings or streaks.
- Don't add a badge, an icon tile, an uppercase label or a second typeface.
- Don't show an invented note, visit, number or quote.
- Don't add a dark theme. The covers are light, and they are the identity.
- The large headline on a wide screen is on purpose. It runs over four lines, each sentence on two, and both buttons are above the fold.
