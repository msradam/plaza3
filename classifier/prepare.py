"""Pick reviews to label. Whole places are held out for testing, and the test set is a plain random sample."""
import json, random, re, pathlib, collections, hashlib

D = pathlib.Path(__file__).parent.parent / "data"
CHAIN = re.compile(r"(?i)\b(7-?eleven|gamestop|game ?stop|dunkin|starbucks|mcdonald|krispy|tim hortons|subway|wawa|pret a manger|burger king|best buy|target|walmart|staples|ups store)\b")
CUES = re.compile(r"(?i)\bregulars?\b|remember|know (my|our) name|friends?|\bdate\b|community|quiet|escape|laugh|\bfun\b|everyone|beginner|newcomer|"
                  r"conversation|\bchat|talk|game night|book club|event|reading|relax|laptop|study|work(ing)? (here|from)|hours|sit\b|people.watch|lonely|alone|home away|neighbou?rhood")

def group(p):
    cats = p["category"] or []
    if CHAIN.search(p["name"]) or "ermanently" in (p["state"] or ""): return None
    if any(re.search(r"(?i)board game", c) for c in cats): return "game"
    if p["kind"] in ("book", "library"): return p["kind"]
    if p["kind"] == "cafe" and cats[0] in ("Coffee shop", "Cafe", "Espresso bar", "Tea house"): return "cafe"

def held_out(gid): return int(hashlib.sha256(gid.encode()).hexdigest(), 16) % 5 == 0

if __name__ == "__main__":
    places = {g: p | {"group": group(p)} for g, p in json.loads((D / "chosen.json").read_text()).items()}
    pool, seen = collections.defaultdict(list), set()
    for line in open(D / "nyc_reviews.jsonl"):
        r = json.loads(line); p = places[r["g"]]; t = r["text"].strip()
        if not p["group"] or not 40 <= len(t) <= 1200 or "Translated by Google" in t or (r["g"], t) in seen: continue
        seen.add((r["g"], t)); pool[(held_out(r["g"]), p["group"] == "cafe")].append({"g": r["g"], "group": p["group"], "text": t})
    rng, out = random.Random(7), []
    def take(rows, n, split, pick, cap=40):
        used, got = collections.Counter(), 0
        for r in rows:
            if got == n: break
            if r.get("used") or used[r["g"]] >= cap: continue
            r["used"] = True; used[r["g"]] += 1; got += 1
            out.append({"id": len(out), "split": split, "pick": pick, "g": r["g"], "group": r["group"], "text": r["text"]})
    for (test, cafe), rows in sorted(pool.items()):
        rng.shuffle(rows)
        if test: take(rows, 300 if cafe else 700, "test", "random", 15)
        else:
            take(rows, 500 if cafe else 1000, "train", "random")
            take([r for r in rows if CUES.search(r["text"])], 1200 if cafe else 2300, "train", "cue")
    a, b = ({r["g"] for r in out if r["split"] == s} for s in ("train", "test"))
    assert not a & b, "a place is in both splits"
    (D / "sample.jsonl").write_text("".join(json.dumps(r) + "\n" for r in out))
    print(len(out), collections.Counter((r["split"], r["pick"], r["group"]) for r in out), "places", len(a), len(b))
