"""Find more reviews that may show the moments a random sample almost never contains. Same held-out places as prepare.py.

Writes data/mined.jsonl. Its test rows are picked by wording, so they show whether a model can tell these moments apart,
not how common they are.
"""
import collections, json, random, re
from prepare import D, group, held_out

ME = r"(me|my|us|our|you|your|everyone|everybody)"
CUES = {
    "reciprocity": rf"remember(s|ed)? {ME}\b|kn(ew|ows?|ow) {ME} (by |order|name|usual|face)|(my|the|your|our) usual\b|greets? {ME} by|by (first )?name|look(s|ed|ing)? out for|has my order|(am|are|been|become|became) (a )?regulars?\b|treats? (me|us|you) like (family|a friend)|like family|(gave|saved|paid|lent) (me|us) ",
    "people_over_place": r"\bthe people\b|the regulars|sense of community|community (feel|vibe|spirit|here)|(great|amazing|wonderful|awesome|lovely|good) (community|crowd|company|people)|like (a )?family|(come|came|go|return|stay)\w* (back )?(here )?for the (people|community|company|crowd|vibe|friend)|makes? (this|the) place",
    "equalizer": r"(everyone|everybody|anyone|all) (is|are|was|were|feels?) (so |very |always )?(welcom|accept|includ|invited|treated)|all walks of life|walks of life|welcom\w* (to )?(all|every|any)\w*|(newbie|beginner|newcomer|first[- ]timer|novice)s?\b|(taught|teach|showed|explained)\w* (me|us|you|new|how)|inclusive|diverse (crowd|group|clientele|mix|people)|all (levels|backgrounds)|never (judged|judge)|no judg|joined? (in|a game|their|the table)|by (myself|yourself) and",
    "playful_mood": r"\blaugh|\bgiggl|\bjok(e|es|ed|ing)\b|hilarious|\bsilly\b|\bbanter|goof|cracks? (me|us) up|\bprank|sense of humou?r|playful|\bplayed\b|karaoke|trivia",
    "communication_activity": r"conversations?\b|chatt(ed|ing)|\bto chat\b|(great|good|nice|long|had a) (chat|talk)|got (to )?talking|started talking|talk(ed|ing)? (to|with) (other|stranger|people|the regular|local|friend)|discussions?\b|debat|catch(ing)? up|book club",
}
CUES = {k: re.compile("(?i)" + v) for k, v in CUES.items()}

if __name__ == "__main__":
    assert CUES["reciprocity"].search("she knows my name") and not CUES["reciprocity"].search("a regular Barnes & Nobles")
    kinds = {g: group(p) for g, p in json.loads((D / "chosen.json").read_text()).items()}
    used = {(r["g"], r["text"]) for r in map(json.loads, open(D / "sample.jsonl"))}
    pool = collections.defaultdict(list)
    for line in open(D / "nyc_reviews.jsonl"):
        r = json.loads(line); t = r["text"].strip(); g = r["g"]
        if not kinds[g] or not 40 <= len(t) <= 1200 or "Translated by Google" in t or (g, t) in used: continue
        used.add((g, t))
        for k, cue in CUES.items():
            if cue.search(t): pool[(k, held_out(g))].append({"g": g, "group": kinds[g], "text": t})
    rng, out, taken = random.Random(11), [], set()
    for (k, test), rows in sorted(pool.items()):
        rng.shuffle(rows); per, n = collections.Counter(), 0
        for r in rows:
            if n == (500 if test else 2500): break
            if (r["g"], r["text"]) in taken or per[r["g"]] >= 25: continue
            taken.add((r["g"], r["text"])); per[r["g"]] += 1; n += 1
            out.append({"id": 100000 + len(out), "split": "mined-test" if test else "train", "pick": k, **r})
        print(f"{k:24} {'test ' if test else 'train'} found {len(rows):6} took {n}")
    assert not {r["g"] for r in out if r["split"] == "train"} & {r["g"] for r in out if r["split"] != "train"}
    (D / "mined.jsonl").write_text("".join(json.dumps(r) + "\n" for r in out)); print(len(out))
