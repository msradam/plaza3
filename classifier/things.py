"""Find the things people have mentioned at each place, such as a cat or a fireplace. Fixed rules count words: no model reads anything.
Usage: python things.py                 writes scripts/things.json, which scripts/places.py puts into the city files
       python things.py show THING [N]  prints the words around some matches, to check a rule by eye
It needs data/reviews-CITY.jsonl from profiles.py fetch, which is not in the public repository. No review text leaves data/."""
import collections, json, pathlib, random, re, sys
ROOT = pathlib.Path(__file__).parent.parent
CITIES = "nyc la chicago sf seattle boston philly".split()
FEW, SHARE, RECENT = 3, .005, 2016   # the fewest reviews that must say it, the least part of all of them, and the year the latest of them must be from or after
PLAIN = {("music", "vinyl"), ("museum", "art"), ("gallery", "art"), ("game", "games")}   # goes without saying
ITS_NAME = {("n2138399538", "yard"), ("n7296799858", "readings")}   # Secret Garden Books and Book Club: only the name matched
HAS = r"(?:ha(?:s|ve|d)|with|there(?:'s| is| are| was)|got|love[ds]?|like[ds]?|nice|cozy|the|an?|their|great)"
# Each one is something a person would notice from a chair. Words with a second meaning ask for company: "bar cat", not "cat".
THINGS = {
    "cat": r"(?:resident|shop|store|bookstore|book ?shop|house|library|bar|bodega|friendly|cute|sweet|adorable|sleepy|their|the|a|two|kitty) (?:cats?|kitty|kitties)\b(?!'s (?:cradle|meow|pajamas))(?! (?:cafe|caf\u00e9|food|people|lady|litter|lovers?|in the hat|books?|themed|art|person|poster|shirt|toys?|stuff|statues?|figurines?|pictures?))",
    "dogs": r"dog[- ]friendly|dogs? (?:are |is )?(?:welcome|allowed)|(?:brought|bring|brings|bringing) (?:my|our|your|their|the) (?:dogs?|pups?|puppy)\b",
    "yard": r"\b(?:patio|back ?yard|back garden|courtyard|garden (?:seating|area|patio|out back|in the back)|(?:beautiful|lovely|secret|little|sculpture|outdoor|hidden) garden)\b",
    "roof": r"\broof ?top\b|\broof deck\b",
    "fire": r"\bfire ?places?\b|\bfire ?pits?\b",
    "games": r"\bboard ?games?\b|\bjenga\b|\bshuffle ?board\b|\bfoos ?ball\b|\bping ?pong\b|\bbocce\b|\bcorn ?hole\b",
    "pool": r"\bpool tables?\b|\bbilliards?\b|\b(?:play|shoot|shooting|playing|played) (?:some )?pool\b",
    "darts": r"\bdarts?\b|\bdart ?boards?\b",
    "pinball": r"\bpin ?ball\b|\barcade\b|\bskee ?ball\b",
    "jukebox": r"\bjuke ?box\b",
    "photobooth": r"\bphoto ?booths?\b",
    "piano": r"\b(?:a|the|grand|upright|old|baby) piano\b(?! (?:bar|lessons?|teacher|player))",
    "live": r"\blive (?:music|band|bands|jazz|blues|performances?|dj)\b|\bopen[- ]mics?\b",
    "karaoke": r"\bkaraoke\b",
    "trivia": r"\btrivia\b|\bquiz night\b|\bpub quiz\b",
    "dance": r"\bdance ?floor\b|\b(?:place|room|space|spot|night) (?:to|for) danc(?:e|ing)\b",
    "vinyl": r"\b(?:play(?:s|ing|ed)?|spin(?:s|ning)?|on|listen(?:ing)? to) (?:\w+ ){0,2}(?:vinyl|records)\b|\brecord player\b|\bturntables\b|\blistening (?:station|booth)s?\b",
    "art": r"\b(?:art|artwork|paintings|photos|photography|photographs) (?:on|adorning|covering|lining|along) (?:the|its|their|every) walls?\b|\blocal (?:art|artists?|artwork)\b",
    "mural": r"\bmurals?\b",
    "plants": r"\b(?:lots of|many|beautiful|so many|the|hanging|indoor|green|potted|with) plants\b|\bplants (?:everywhere|all over|hanging)\b",
    "couch": r"\b(?:couch(?:es)?|sofas?(?! bed)|arm ?chairs?|comfy chairs?|comfortable chairs|easy chairs?|lounge chairs?)\b",
    "window": r"\bwindow seats?\b|\b(?:seats?|seating|tables?|sit|sat|sitting|bar|counter|nook) (?:by|in|near|at|along) the (?:front |big |large )?windows?\b|\b(?:big|large|huge|tall|floor[- ]to[- ]ceiling) windows\b",
    "view": r"\b(?:great|beautiful|amazing|nice|lovely|gorgeous|stunning|incredible|fantastic|spectacular|awesome|best|breathtaking) views?\b",
    "used": r"\bused books?\b|\bsecond[- ]?hand books?\b",
    "rare": r"\b(?:rare|antique|antiquarian|first[- ]edition) (?:books?|editions?|copies|finds?)\b|\bfirst editions\b",
    "readings": r"\bauthor (?:events?|talks?|readings?|signings?|visits?)\b|\bpoetry (?:readings?|nights?|slams?)\b|\bbook (?:clubs?|signings?|readings?|launch(?:es)?|talks?)\b",
    "fish": r"\bfish ?tanks?\b",
    "popcorn": r"\b(?:free|complimentary) (?:\w+ )?popcorn\b|\bpopcorn machine\b",
    "typewriter": r"\btypewriters?\b",
    "glass": r"\bstained[- ]glass\b",
    "lamps": r"\bchandeliers?\b",
    "tin": r"\btin ceilings?\b",
}
NOT = re.compile(r"(?i)\b(?:no|not|n[o']t|without|wish|if only|used to|lack\w*|never|removed|missing|instead of|closed|get rid)\b[^.!?]{0,22}$")
RULES = {k: re.compile("(?i)" + v) for k, v in THINGS.items()}
GONE = re.compile(r"(?i)^[^.!?]{0,15}\b(?:gone|closed|removed|broken|out of (?:service|order)|not allowed)\b")
def found(rule, text): return next((m for m in rule.finditer(text) if not NOT.search(text[max(0, m.start() - 40):m.start()]) and not GONE.search(text[m.end():m.end() + 40])), None)
assert found(RULES["cat"], "Sweet staff and a resident cat!") and not found(RULES["cat"], "I bought cat food and The Cat in the Hat") and not found(RULES["fire"], "I wish they had a fireplace") and not found(RULES["photobooth"], "sad that the photo booth is gone")

def read():
    """Each place's reviews, once each. The original stands when a review was translated by Google."""
    seen = collections.defaultdict(dict)
    for c in CITIES:
        for l in open(ROOT / f"data/reviews-{c}.jsonl"):
            r = json.loads(l); seen[r["p"]][re.sub(r"\(Original\).*", "", r["text"], flags=re.S)] = r.get("year", 2021)
    return seen
def places(): return {p["id"]: p for c in CITIES for p in json.loads((ROOT / f"static/places/{c}.json").read_text())["places"]}

if __name__ == "__main__":
    seen, known = read(), places(); hits = collections.defaultdict(dict)
    for pid, texts in seen.items():
        if pid not in known: continue
        for k, rule in RULES.items():
            if (known[pid]["kind"], k) in PLAIN or (pid, k) in ITS_NAME: continue
            said = [(y, t) for t, y in texts.items() if found(rule, t)]
            if len(said) >= max(FEW, SHARE * len(texts)) and max(y for y, _ in said) >= RECENT: hits[k][pid] = said
    if sys.argv[1:2] == ["show"]:
        rng = random.Random(5); some = [(p, t) for p, l in hits[sys.argv[2]].items() for t in [rng.choice(l)[1]]]
        for p, t in rng.sample(some, min(int((sys.argv[3:] or [12])[0]), len(some))):
            m = found(RULES[sys.argv[2]], t); print("  ", known[p]["name"][:26], "|", t[max(0, m.start() - 45):m.end() + 35].replace("\n", " "))
    else:
        out = collections.defaultdict(list)
        for k in THINGS:
            for p in hits[k]: out[p].append((len(hits[k][p]) / len(seen[p]), k))
        # The most talked about come first.
        out = {p: [k for _, k in sorted(l, reverse=True)] for p, l in sorted(out.items())}
        (ROOT / "scripts/things.json").write_text("{\n" + ",\n".join(f'\t"{p}": {json.dumps(l)}' for p, l in out.items()) + "\n}\n")
        n = collections.Counter(known[p]["kind"] for p in out); had = collections.Counter(known[p]["kind"] for p in seen if p in known)
        print(len(out), "places with something, of", sum(had.values()), "with reviews", {k: f"{n[k]}/{had[k]}" for k in had}); print({k: len(v) for k, v in hits.items()})
