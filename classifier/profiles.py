"""Give each place its eight moods, once, offline, with the trained model. The site only ever gets the averages.
Usage: python profiles.py fetch STATE CITY [CITY ...]   streams one state's reviews and keeps those of our places in data/reviews-CITY.jsonl
       python profiles.py match [CITY ...]              picks which reviews to read
       uv run --with torch --with transformers --with pillow python profiles.py score [SECONDS]   scores what is not scored yet, and can be stopped and started again
       python profiles.py write [CITY ...]              averages them into static/places/CITY-moods.json
It needs data/ (review text and weights), which is not in the public repository."""
import collections, difflib, gzip, hashlib, json, math, pathlib, re, sys, time, unicodedata, urllib.request
ROOT = pathlib.Path(__file__).parent.parent; DATA = ROOT / "data"
JOBS, DONE = DATA / "profile-jobs.jsonl", DATA / "profile-scores.jsonl"
KEYS = list(json.loads((ROOT / "classifier/dimensions.json").read_text())["dimensions"])
MOST, LEAST, PRIOR = 20, 10, 6   # reviews read for a place, the fewest that say anything, and how many average reviews every place is given

def plain(s): return re.sub(r"[^a-z0-9 ]", "", re.sub(r"[-&/]", " ", unicodedata.normalize("NFD", s).lower())).strip()
FILLER = {"the", "cafe", "coffee", "shop", "bookstore", "books", "library", "nyc", "new", "york", "public", "and", "co", "bar", "house", "of"}
def same(a, b):
    a, b = plain(a), plain(b)
    if a == b or difflib.SequenceMatcher(None, a, b).ratio() > .85: return True
    x, y = set(a.split()) - FILLER, set(b.split()) - FILLER
    return bool(x) and bool(y) and (x <= y or y <= x)
def km(a, b): return math.hypot((a[0] - b[0]) * 111.3 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110.6)
assert same("Think Coffee", "Think Coffee NYC") and same("Hex & Company", "Hex and Company") and not same("Joe Coffee", "Blue Bottle Coffee")

FROM = "https://mcauleylab.ucsd.edu/public_datasets/gdrive/googlelocal/"   # Google Local Data 2021, UC San Diego
def lines(name): return gzip.open(urllib.request.urlopen(FROM + name + ".json.gz", timeout=60), "rb")

def pair(places, theirs):
    """Which of our places each of their listings is, if any. `theirs` gives (id, name, longitude, latitude)."""
    grid = collections.defaultdict(list)
    for p in places: grid[round(p["at"][0], 2), round(p["at"][1], 2)].append(p)
    best = {}
    for g, name, lng, lat in theirs:
        x, y = round(lng, 2), round(lat, 2)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for p in grid.get((round(x + i / 100, 2), round(y + j / 100, 2)), []):
                    if (d := km(p["at"], (lng, lat))) < .15 and d < best.get(p["id"], (9,))[0] and same(p["name"], name): best[p["id"]] = (d, g)
    owner = {}
    for pid, (d, g) in best.items():
        if g not in owner or d < owner[g][0]: owner[g] = (d, pid)   # one listing belongs to one place
    return {g: pid for g, (_, pid) in owner.items()}

def fetch(state, *cities):
    listed = [(r["gmap_id"], r["name"], r["longitude"], r["latitude"]) for r in map(json.loads, lines("meta-" + state)) if r["name"]]
    owner = {}
    for c in cities:
        found = pair(json.loads((ROOT / f"static/places/{c}.json").read_text())["places"], listed); print(c, len(found), "places paired", flush=True)
        owner |= {g.encode(): (c, pid) for g, pid in found.items()}
    out = {c: open(DATA / f"reviews-{c}.part", "w") for c in cities}; n = 0; t0 = time.time()
    for l in lines("review-" + state):
        n += 1
        if n % 10_000_000 == 0: print(state, n, "read in", round(time.time() - t0), "s", flush=True)
        if (hit := owner.get(l[l.rfind(b'"gmap_id": "') + 12:l.rfind(b'"')])) and (text := json.loads(l)["text"]) and 20 <= len(text) <= 1500:
            out[hit[0]].write(json.dumps({"p": hit[1], "text": text}) + "\n")   # nothing about who wrote it is kept
    for c, f in out.items(): f.close(); pathlib.Path(f.name).rename(DATA / f"reviews-{c}.jsonl")
    print(state, n, "reviews read in", round(time.time() - t0), "s")

def match(*cities):
    old = {json.loads(l)["id"] for l in open(JOBS)} if JOBS.exists() else set(); taken = {i.split("#")[0] for i in old}
    with open(JOBS, "a") as f:
        for c in cities:
            texts = collections.defaultdict(set); n = 0
            for r in map(json.loads, open(DATA / f"reviews-{c}.jsonl")): texts[r["p"]].add(r["text"])
            for pid, ts in sorted(texts.items()):
                some = sorted(ts, key=lambda t: hashlib.sha256(t.encode()).digest())
                if len(some) < LEAST or pid in taken: continue
                n += 1
                for i, t in enumerate(some[:MOST]): f.write(json.dumps({"id": f"{pid}#{i}", "text": t}) + "\n")
            print(c, n, "places with enough reviews")

def score(seconds):
    import torch
    sys.path.insert(0, str(DATA / "model"))
    from inference import compile_row
    from transformers import AutoModelForImageTextToText, AutoTokenizer
    done = {json.loads(l)["id"] for l in open(DONE)} if DONE.exists() else set()
    rows = sorted((r for r in map(json.loads, open(JOBS)) if r["id"] not in done), key=lambda r: (int(r["id"].split("#")[1]) >= 12, len(r["text"])))   # twelve for every place before the rest
    dev = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(DATA / "model"); net = AutoModelForImageTextToText.from_pretrained(DATA / "model", dtype=torch.float16 if dev == "mps" else torch.bfloat16).to(dev).eval()
    mark = tok.convert_tokens_to_ids("<decision>"); a, b = (tok.encode(s, add_special_tokens=False)[0] for s in "AB")
    Q = {k: {"type": "noul", "instructions": v["question"]} for k, v in json.loads((ROOT / "classifier/dimensions.json").read_text())["dimensions"].items()}
    t0, n = time.time(), 0
    with open(DONE, "a") as f, torch.inference_mode():
        for i in range(0, len(rows), 8):
            if time.time() - t0 > seconds: break
            part = rows[i:i + 8]; ids = []
            for r in part: ids.append(tok(tok.apply_chat_template(compile_row({"state": {"review": r["text"]}, "questions": Q}).messages, tokenize=False, add_generation_prompt=False, enable_thinking=False), add_special_tokens=False, return_tensors="pt")["input_ids"][0])
            L = max(map(len, ids)); x = torch.full((len(ids), L), tok.pad_token_id or 0); m = torch.zeros_like(x)
            for j, s in enumerate(ids): x[j, :len(s)] = s; m[j, :len(s)] = 1
            pos = torch.stack([(s == mark).nonzero().flatten() - 1 for s in ids]).to(dev)
            h = net.model(input_ids=x.to(dev), attention_mask=m.to(dev), use_cache=False).last_hidden_state
            z = net.lm_head(h[torch.arange(len(ids), device=dev)[:, None], pos])[..., [a, b]].float()
            for r, v in zip(part, (z[..., 1] - z[..., 0]).cpu().tolist()): assert all(map(math.isfinite, v)); f.write(json.dumps({"id": r["id"], "z": [round(q, 3) for q in v]}) + "\n")
            f.flush(); n += len(part)
    print(dev, n, "scored in", round(time.time() - t0), "s,", len(rows) - n, "left")

def write(*cities):
    by = collections.defaultdict(list)
    for l in open(DONE):
        r = json.loads(l); by[r["id"].split("#")[0]].append([1 / (1 + math.exp(-z)) for z in r["z"]])
    for city in cities:
        here = [p["id"] for p in json.loads((ROOT / f"static/places/{city}.json").read_text())["places"]]
        full = {p: by[p] for p in here if len(by.get(p, ())) >= LEAST}; everyone = [v for rs in full.values() for v in rs]
        mean = [sum(c) / len(everyone) for c in zip(*everyone)]
        out = {p: [round(100 * (sum(c) + PRIOR * mean[i]) / (len(v) + PRIOR)) for i, c in enumerate(zip(*v))] for p, v in sorted(full.items())}
        f = ROOT / f"static/places/{city}-moods.json"; f.write_text(json.dumps({"keys": KEYS, "places": out}, separators=(",", ":")))
        print(city, len(out), "places,", f.stat().st_size // 1024, "KB, averages", dict(zip(KEYS, (round(m, 2) for m in mean))))

if __name__ == "__main__":
    if sys.argv[1] == "score": score(float((sys.argv[2:] or ["1e9"])[0]))
    else: {"fetch": fetch, "match": match, "write": write}[sys.argv[1]](*sys.argv[2:])
