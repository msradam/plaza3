"""Build static/places/CITY.json and src/lib/cities.json from OpenStreetMap (ODbL).
Usage: python scripts/places.py [CITY ...]   (raw answers are kept in data/osm; delete one to fetch it again)"""
import collections, json, math, pathlib, re, sys, time, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).parent.parent
CITIES = {  # name, time zone, Wikidata ids of the city limits
    "nyc": ("New York", "America/New_York", ["Q60"]), "la": ("Los Angeles", "America/Los_Angeles", ["Q65"]), "chicago": ("Chicago", "America/Chicago", ["Q1297"]),
    "sf": ("San Francisco", "America/Los_Angeles", ["Q62"]), "seattle": ("Seattle", "America/Los_Angeles", ["Q5083"]), "boston": ("Boston and Cambridge", "America/New_York", ["Q100", "Q49111"]),
    "philly": ("Philadelphia", "America/New_York", ["Q1345"]), "dc": ("Washington, DC", "America/New_York", ["Q61"]), "austin": ("Austin", "America/Chicago", ["Q16559"]),
    "nola": ("New Orleans", "America/Chicago", ["Q34404"])}
CHAIN = re.compile(r"(?i)\b(7-?eleven|gamestop|dunkin|starbucks|mcdonald|krispy|tim hortons|pret a manger|barnes ?& ?noble|gregorys|joe & the juice|paris baguette|le pain quotidien|kung fu tea|gong cha|"
                   r"bluestone lane|peet'?s|the coffee bean|philz|tatte|caribou coffee|half price books|books-?a-?million|boba guys|tully'?s|scooter'?s|dutch bros|einstein bros|blank street)\b")
GAME = re.compile(r"(?i)\buncommons\b|^hex ?&|board ?game|game (lab|cafe|café)|sip ?& ?play|\bchess\b")

# A dot has to be earned: anybody can walk in, sit down and stay, without booking or belonging.
COUNTER = re.compile(r"(?i)\b(ice cream|gelato|juice|juicery|smoothies?|frozen|froyo|yogurt|bubble tea|boba|creamery|a[cç]a[ií]|deli|grocery|bodega|bagels?|donuts?|doughnuts?|pizza|halal|kiosk|cart|truck|catering|express|to go|10 below)\b")
MEMBERS = re.compile(r"(?i)\b(law|medical|health|hospital|school|academy|college|university|seminary|institute|faculty|employee|corporate|court|courthouse|cathedral|church|campus)\b")
def earns(t, kind):
    if t.get("access") in ("private", "no", "members", "students", "permit") or t.get("opening_hours") in ("closed", "off") or any(k.startswith(("disused", "abandoned", "was:", "demolished")) for k in t): return False
    if kind == "library": return not MEMBERS.search(" ".join(t.get(k, "") for k in ("name", "operator", "operator:type"))) or "public library" in t.get("operator", "").lower()
    if kind == "book" and MEMBERS.search(t["name"]): return False
    if t.get("indoor_seating") in ("yes", "bar_table"): return True
    if t.get("indoor_seating") == "no" or t.get("takeaway") == "only": return False
    food = t.get("cuisine", "")
    return kind != "cafe" or not (COUNTER.search(t["name"]) or re.search("ice_cream|bubble_tea|juice|yogurt|dessert|bagel|donut|smoothie", food) and "coffee" not in food)

BLOCKED = json.loads(f.read_text()) if (f := ROOT / "scripts/blocked-links.json").exists() else {}   # websites scripts/links.py found taken over or parked

def fetch(slug, ids):
    f = ROOT / f"data/osm/{slug}.json"
    if not f.exists():
        area = "(" + "".join(f'area["wikidata"="{i}"]["boundary"="administrative"];' for i in ids) + ")->.a;"
        q = f'''[out:json][timeout:90];{area}(nwr["shop"="books"](area.a);nwr["amenity"="cafe"](area.a);nwr["amenity"="library"](area.a);nwr["shop"="games"](area.a);
node["place"~"^(neighbourhood|suburb|quarter)$"]["name"](area.a););out center meta;'''
        for host in ("overpass-api.de", "overpass.private.coffee", "overpass-api.de"):
            try:
                r = urllib.request.Request(f"https://{host}/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "place-build/1.0"})
                d = json.load(urllib.request.urlopen(r, timeout=100))
                if d["elements"] and "remark" not in d: break
            except OSError as e: print(slug, host, e); time.sleep(15)
        else: raise SystemExit(f"{slug}: no answer")
        f.parent.mkdir(parents=True, exist_ok=True); f.write_text(json.dumps(d)); time.sleep(3)
    return json.loads(f.read_text())["elements"]

SKIP = {"Washington Square Village", "University Village", "Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island"}   # housing blocks and boroughs, not what people call the area
def km(a, b): return math.hypot((a[0] - b[0]) * 111.3 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110.6)

TODAY = time.strftime("%Y-%m-%d")
def age(e):
    """The latest thing known about how old an entry is. Somebody checking the hours says more than any edit, so the two are kept apart."""
    said = e["tags"].get("check_date:opening_hours", "")
    checked = said if re.fullmatch(r"20\d\d-\d\d(-\d\d)?", said) and said <= TODAY else ""
    return {"checked": checked[:7]} if checked[:7] >= e["timestamp"][:7] else {"edited": e["timestamp"][:7]}
assert age({"tags": {"check_date:opening_hours": "2024-05-01"}, "timestamp": "2023-01-02T00:00:00Z"}) == {"checked": "2024-05"}
assert age({"tags": {"check_date:opening_hours": "soon"}, "timestamp": "2023-01-02T00:00:00Z"}) == {"edited": "2023-01"}

# Postcodes say which borough a neighborhood is in. No other city here needs it.
BOROUGH = {"100": "Manhattan", "101": "Manhattan", "102": "Manhattan", "103": "Staten Island", "104": "The Bronx", "112": "Brooklyn", "110": "Queens", "111": "Queens", "113": "Queens", "114": "Queens", "116": "Queens"}
def boroughs(raw, areas):
    seen = collections.defaultdict(collections.Counter)
    for e in raw:
        b = BOROUGH.get(e["tags"].get("addr:postcode", "")[:3]); c = e.get("center", e)
        if b and not e["tags"].get("place"): seen[min(areas, key=lambda a: km((c["lon"], c["lat"]), areas[a]))][b] += 1
    known = {a: n.most_common(1)[0][0] for a, n in seen.items()}
    return {a: known.get(a) or known[min(known, key=lambda k: km(areas[a], areas[k]))] for a in areas}

def build(slug, name, zone, ids):
    out, seen, areas = [], set(), {}
    raw = fetch(slug, ids)
    for e in raw:
        t = e["tags"]
        if t.get("place") and t["name"] not in areas and t["name"] not in SKIP: areas[t["name"]] = [round(e["lon"], 4), round(e["lat"], 4)]
    for e in raw:
        t = e["tags"]; label = t.get("name"); c = e.get("center", e)
        if t.get("place") or not label or CHAIN.search(label) or "brand:wikidata" in t: continue
        kind = "game" if GAME.search(label) else {"books": "book", "games": None}.get(t.get("shop"), t.get("amenity"))
        key = (label.lower(), round(c["lat"], 3), round(c["lon"], 3))
        if kind not in ("book", "cafe", "library", "game") or key in seen or not earns(t, kind): continue
        seen.add(key)
        p = {"id": e["type"][0] + str(e["id"]), "name": label, "kind": kind, "at": [round(c["lon"], 5), round(c["lat"], 5)]}
        site = t.get("website") or t.get("contact:website") or ""
        if re.match(r"https?://", site) and p["id"] not in BLOCKED: p["site"] = site
        if t.get("opening_hours"): p |= {"hours": t["opening_hours"], **age(e)}
        if street := " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x): p["street"] = street
        near = min(areas, key=lambda a: km(p["at"], areas[a]), default=None)   # the closest name on the map, not a boundary
        if near and km(p["at"], areas[near]) < 1.5: p["area"] = near
        out.append(p)
    assert len(out) > 100 and len({p["id"] for p in out}) == len(out), (slug, len(out))
    f = ROOT / f"static/places/{slug}.json"; f.parent.mkdir(exist_ok=True)
    was = len(json.loads(f.read_text())["places"]) if f.exists() else len(out)
    if abs(len(out) - was) > was * .05: raise SystemExit(f"{slug}: {was} places became {len(out)}. Look at why, then delete {f} to go on.")
    where = boroughs(raw, areas) if slug == "nyc" else {}
    f.write_text(json.dumps({"areas": [[n, *a, *([where[n]] if where else [])] for n, a in sorted(areas.items())], "places": sorted(out, key=lambda p: p["name"].lower())}, ensure_ascii=False, separators=(",", ":")))
    xs, ys = sorted(p["at"][0] for p in out), sorted(p["at"][1] for p in out); k = len(out) // 100   # the frame ignores the farthest 1% on each side
    n = collections.Counter(p["kind"] for p in out)
    print(f"{slug:8} {len(out):5} places {dict(n)} | {len(areas)} areas, {sum('area' in p for p in out) / len(out):.0%} placed | hours {sum('hours' in p for p in out) / len(out):.0%} | {f.stat().st_size // 1024} KB")
    return {"slug": slug, "name": name, "zone": zone, "frame": [[xs[k], ys[k]], [xs[-1 - k], ys[-1 - k]]], "places": len(out)}

assert earns({"name": "Head Hi"}, "cafe") and earns({"name": "Poets House"}, "library") and earns({"name": "Bagel Pub", "indoor_seating": "yes"}, "cafe")
assert not earns({"name": "10 Below Ice Cream"}, "cafe") and not earns({"name": "Law Library"}, "library") and not earns({"name": "Tea Makers", "takeaway": "only"}, "cafe")
cities = [build(s, *CITIES[s]) for s in (sys.argv[1:] or CITIES)]
(ROOT / "src/lib/cities.json").write_text(json.dumps(cities, ensure_ascii=False, indent="\t") + "\n")
