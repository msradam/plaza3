"""Give each place its eight moods, once, offline, with the trained model. The site only ever gets the averages.
Usage: python profiles.py fetch STATE STREAMS CITY [CITY ...]   reads one state's reviews, a few streams at a time (their server is slow, so be gentle), and keeps those of our places in data/reviews-CITY.jsonl
       python profiles.py match [CITY ...]              picks which reviews to read
       uv run --with torch --with transformers --with pillow python profiles.py score [SECONDS]   scores what is not scored yet, and can be stopped and started again
       python profiles.py write [CITY ...]              averages them into static/places/CITY-moods.json
It needs data/ (review text and weights), which is not in the public repository."""
import collections, concurrent.futures, difflib, gzip, hashlib, io, json, math, pathlib, re, sys, time, unicodedata, urllib.request
ROOT = pathlib.Path(__file__).parent.parent; DATA = ROOT / "data"
JOBS, DONE = DATA / "profile-jobs.jsonl", DATA / "profile-scores.jsonl"
KEYS = list(json.loads((ROOT / "classifier/dimensions.json").read_text())["dimensions"])
MOST, LEAST, PRIOR = 20, 10, 6   # reviews read for a place, the fewest that say anything, and how many average reviews every place is given

def plain(s): return re.sub(r"[^a-z0-9 ]", "", re.sub(r"[-&/]", " ", unicodedata.normalize("NFD", s).lower())).strip()
FILLER = {"the", "cafe", "coffee", "shop", "bookstore", "books", "library", "nyc", "new", "york", "public", "and", "co", "bar", "house", "of"}
def alike(a, b): return plain(a) == plain(b) or difflib.SequenceMatcher(None, plain(a), plain(b)).ratio() > .85
def same(a, b):
    if alike(a, b): return True
    a, b = plain(a), plain(b)
    x, y = set(a.split()) - FILLER, set(b.split()) - FILLER
    return bool(x) and bool(y) and (x <= y or y <= x)
def km(a, b): return math.hypot((a[0] - b[0]) * 111.3 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110.6)
assert same("Think Coffee", "Think Coffee NYC") and same("Hex & Company", "Hex and Company") and not same("Joe Coffee", "Blue Bottle Coffee")

FROM = "https://mcauleylab.ucsd.edu/public_datasets/gdrive/googlelocal/"   # Google Local Data 2021, UC San Diego
class Steady(io.RawIOBase):
    """A big file read in order, a few pieces at a time. A piece that breaks off is asked for again, so an hour of reading is not lost."""
    PIECE = 8 << 20
    def __init__(self, url, at_once):
        self.url, self.left, self.at = url, b"", 0
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60) as r: self.size = int(r.headers["Content-Length"])
        self.pool, self.ahead, self.at_once = concurrent.futures.ThreadPoolExecutor(at_once), collections.deque(), at_once
    def piece(self, a):
        b = min(a + self.PIECE, self.size)
        for wait in (1, 2, 5, 15, 30, 60, 120, 0):
            try:
                with urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={a}-{b - 1}"}), timeout=60) as r: got = r.read()
                if r.status == 206 and len(got) == b - a: return got
            except OSError as e: print("again at", a, e, flush=True)
            time.sleep(wait)
        raise OSError(f"{self.url} stopped at {a}")
    def readable(self): return True
    def readinto(self, into):
        while len(self.ahead) < self.at_once and self.at < self.size: self.ahead.append(self.pool.submit(self.piece, self.at)); self.at += self.PIECE
        if not self.left:
            if not self.ahead: return 0
            self.left = memoryview(self.ahead.popleft().result())
        n = min(len(into), len(self.left)); into[:n] = self.left[:n]; self.left = self.left[n:]; return n
def lines(name, at_once=1): return gzip.open(io.BufferedReader(Steady(FROM + name + ".json.gz", at_once), 1 << 20), "rb")

# What Google called a place that is one of ours. It keeps the reviews of a hotel, a concert hall or a nail salon next door away from a cafe or library of nearly the same name.
FITS = {k: re.compile("(?i)" + v) for k, v in {
    "cafe": r"coffee|\bcaf[eé]|\btea\b|espresso|baker|pastr|patisserie|dessert|juice|donut|bagel|sandwich|restaurant|diner|\bdeli\b|\bbar\b|chocolate|ice cream|cr[eê]perie|\bpie\b",
    "bar": r"\bbar\b|\bpub\b|brew|lounge|beer|restaurant|tavern|club|live music|karaoke|pool hall|distiller|winery|arcade|bowling",
    "library": r"librar", "book": r"book|comic|magazine", "museum": r"museum|histor|landmark|scien|\bart\b|cultur|planetarium|observatory|attraction", "gallery": r"\barts?\b|museum",
    "music": r"record|music|\bcd\b", "game": r"game|caf[eé]"}.items()}
def fits(kind, says): return any(FITS[kind].search(c) for c in says or [])
assert fits("cafe", ["Florist", "Coffee shop"]) and not fits("cafe", ["Hotel"]) and not fits("library", ["Nail salon"]) and not fits("bar", ["Barber shop"])

def pair(places, theirs):
    """Which of our places each of their listings is, if any. `theirs` gives (id, name, longitude, latitude, what it is)."""
    grid = collections.defaultdict(list)
    for p in places:
        if p["kind"] in FITS: grid[round(p["at"][0], 2), round(p["at"][1], 2)].append(p)
    best = {}
    for g, name, lng, lat, says in theirs:
        x, y = round(lng, 2), round(lat, 2)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for p in grid.get((round(x + i / 100, 2), round(y + j / 100, 2)), []):
                    if (d := km(p["at"], (lng, lat))) < .15 and fits(p["kind"], says) and same(p["name"], name):
                        # A museum comes before the shop inside it, which may be nearer to the dot.
                        fit = (not alike(p["name"], name), d, g)
                        if fit < best.get(p["id"], (2,)): best[p["id"]] = fit
    owner = {}
    for pid, (far, d, g) in best.items():
        if g not in owner or (far, d) < owner[g][0]: owner[g] = ((far, d), pid)   # one listing belongs to one place
    return {g: pid for g, (_, pid) in owner.items()}

def fetch(state, at_once, *cities):
    listed = [(r["gmap_id"], r["name"], r["longitude"], r["latitude"], r["category"]) for r in map(json.loads, lines("meta-" + state)) if r["name"]]
    owner = {}
    for c in cities:
        found = pair(json.loads((ROOT / f"static/places/{c}.json").read_text())["places"], listed); print(c, len(found), "places paired", flush=True)
        owner |= {g.encode(): (c, pid) for g, pid in found.items()}
    out = {c: open(DATA / f"reviews-{c}.part", "w") for c in cities}; n = 0; t0 = time.time()
    for l in lines("review-" + state, int(at_once)):
        n += 1
        if n % 10_000_000 == 0: print(state, n, "read in", round(time.time() - t0), "s", flush=True)
        if (hit := owner.get(l[l.rfind(b'"gmap_id": "') + 12:l.rfind(b'"')])) and (text := (r := json.loads(l))["text"]) and 20 <= len(text) <= 1500:
            out[hit[0]].write(json.dumps({"p": hit[1], "year": time.gmtime(r["time"] / 1000).tm_year, "text": text}) + "\n")   # nothing about who wrote it is kept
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

def astray(cities):
    """Places whose scored reviews are not among those of the listing they are paired with now. They were somebody else's."""
    texts, scored = collections.defaultdict(set), collections.defaultdict(list)
    for c in cities:
        for r in map(json.loads, open(DATA / f"reviews-{c}.jsonl")): texts[r["p"]].add(r["text"])
    for r in map(json.loads, open(JOBS)): scored[r["id"].split("#")[0]].append(r["text"])
    return {p for p, ts in scored.items() if sum(t in texts[p] for t in ts) < len(ts) / 2}

def write(*cities):
    by, wrong = collections.defaultdict(list), astray(cities)
    for l in open(DONE):
        r = json.loads(l); by[r["id"].split("#")[0]].append([1 / (1 + math.exp(-z)) for z in r["z"]])
    for city in cities:
        here = [p["id"] for p in json.loads((ROOT / f"static/places/{city}.json").read_text())["places"]]
        full = {p: by[p] for p in here if len(by.get(p, ())) >= LEAST and p not in wrong}; everyone = [v for rs in full.values() for v in rs]
        mean = [sum(c) / len(everyone) for c in zip(*everyone)]
        out = {p: [round(100 * (sum(c) + PRIOR * mean[i]) / (len(v) + PRIOR)) for i, c in enumerate(zip(*v))] for p, v in sorted(full.items())}
        f = ROOT / f"static/places/{city}-moods.json"; f.write_text(json.dumps({"keys": KEYS, "places": out}, separators=(",", ":")))
        print(city, len(out), "places,", f.stat().st_size // 1024, "KB, averages", dict(zip(KEYS, (round(m, 2) for m in mean))))

if __name__ == "__main__":
    if sys.argv[1] == "score": score(float((sys.argv[2:] or ["1e9"])[0]))
    else: {"fetch": fetch, "match": match, "write": write}[sys.argv[1]](*sys.argv[2:])
