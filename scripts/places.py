"""Build static/places/CITY.json, CITY-near.json and src/lib/cities.json from OpenStreetMap (ODbL).
Usage: python scripts/places.py [CITY ...]   (raw answers are kept in data/osm and data/near; delete one to fetch it again)"""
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
# These have a sign on the door that says museum or bar, and are still not a place to wander into. A playful suggestion has no place at a memorial.
NOT_BAR = re.compile(r"(?i)\b(gentlem[ae]n'?s?|strip|topless|exotic|hookah|shisha|airport|terminal|nail|brow|blow ?dry|salad|juice|oxygen|v\.?f\.?w|legion|elks|lodge|private|members)\b")
NOT_MUSEUM = re.compile(r"(?i)\b(child(ren)?'?s?|kids?|ice cream|illusions?|selfies?|tussauds|wax|ripley'?s|believe it or not|escape|immersive|sex|cannabis|visitors? cent(er|re)|framing|frames?|tattoo|holocaust|memorial|jewish heritage|tolerance|genocide|slavery|9/11|prison|penitentiary|police|mortuary|funeral|death|ground zero|please touch|vistor center|illadelph)\b")
NOT_MUSIC = re.compile(r"(?i)\b(guitars?|pianos?|violins?|strings?|drums?|percussion|brass|woodwinds?|instruments?|lessons?|school|academy|studios?|rehearsal|repairs?|sheet music|dj|audio|sam ash|library)\b")
NEW = {"bar": NOT_BAR, "museum": NOT_MUSEUM, "gallery": NOT_MUSEUM, "music": NOT_MUSIC}
def earns(t, kind):
    if t.get("access") in ("private", "no", "members", "students", "permit") or t.get("opening_hours") in ("closed", "off") or any(k.startswith(("disused", "abandoned", "was:", "demolished")) for k in t): return False
    # The kinds that came later are only taken with their hours, so that each one can be picked.
    if kind in NEW: return bool(t.get("opening_hours")) and "appointment" not in t["opening_hours"] and not NEW[kind].search(t["name"]) and not (kind == "gallery" and MEMBERS.search(t["name"]))
    if kind == "library": return not MEMBERS.search(" ".join(t.get(k, "") for k in ("name", "operator", "operator:type"))) or "public library" in t.get("operator", "").lower()
    if kind == "book" and MEMBERS.search(t["name"]): return False
    if t.get("indoor_seating") in ("yes", "bar_table"): return True
    if t.get("indoor_seating") == "no" or t.get("takeaway") == "only": return False
    food = t.get("cuisine", "")
    return kind != "cafe" or not (COUNTER.search(t["name"]) or re.search("ice_cream|bubble_tea|juice|yogurt|dessert|bagel|donut|smoothie", food) and "coffee" not in food)

THINGS = json.loads(f.read_text()) if (f := ROOT / "scripts/things.json").exists() else {}   # what people have mentioned at each place, from classifier/things.py
BLOCKED = json.loads(f.read_text()) if (f := ROOT / "scripts/blocked-links.json").exists() else {}   # websites scripts/links.py found taken over or parked

PLACES = '''nwr["shop"="books"](area.a);nwr["amenity"="cafe"](area.a);nwr["amenity"="library"](area.a);nwr["shop"="games"](area.a);
nwr["amenity"~"^(bar|pub|biergarten)$"](area.a);nwr["tourism"~"^(museum|gallery)$"](area.a);nwr["shop"="music"](area.a);nwr["leisure"~"^(picnic_table|pitch|table|chess_table)$"]["sport"~"chess"](area.a);
node["place"~"^(neighbourhood|suburb|quarter)$"]["name"](area.a);'''
SIGHTS = 'nwr["tourism"~"^(artwork|viewpoint)$"](area.a);nwr["amenity"~"^(fountain|clock|public_bookcase)$"](area.a);'
def fetch(slug, ids, what=PLACES, into="osm"):
    f = ROOT / f"data/{into}/{slug}.json"
    if not f.exists():
        area = "(" + "".join(f'area["wikidata"="{i}"]["boundary"="administrative"];' for i in ids) + ")->.a;"
        q = f"[out:json][timeout:90];{area}({what});out center meta;"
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

# What a place is, when the map is more exact than "bar" or "museum".
SORT = {"museum": {"art": "Art museum", "history": "History museum", "local": "Local history museum", "nature": "Nature museum", "science": "Science museum", "technology": "Technology museum", "transport": "Transport museum"},
        "bar": {"irish": "Irish pub", "tiki": "Tiki bar", "pub": "Pub", "biergarten": "Beer garden"}, "cafe": {"cat": "Cat cafe"},
        "book": {"comic": "Comic shop", "comics": "Comic shop", "feminist": "Feminist bookstore", "romance": "Romance bookstore", "children": "Children\u2019s bookstore"}}
FOODS = set("mexican french italian japanese mediterranean vietnamese irish chinese korean indian german thai yemeni spanish turkish greek caribbean georgian colombian argentinian taiwanese ethiopian brazilian cuban guatemalan hawaiian british filipino persian salvadoran peruvian uzbek scandinavian belgian ukrainian russian jamaican haitian senegalese australian lebanese polish portuguese moroccan malaysian indonesian venezuelan".split())
def details(t, kind):
    d = {}
    if kind == "bar" and t.get("lgbtq") == "primary": d["sort"] = "LGBTQ+ bar"
    elif kind == "book" and t.get("second_hand") == "only": d["sort"] = "Used bookstore"
    elif sort := next((SORT[kind][v] for k in ("theme", "museum", "books", "amenity") if (v := t.get(k)) in SORT.get(kind, {})), None): d["sort"] = sort
    if food := [w.strip().capitalize() for w in t.get("cuisine", "").lower().split(";") if w.strip() in FOODS][:2]: d["food"] = food
    if re.fullmatch(r"-?\d+", t.get("level", "")) and int(t["level"]): d["floor"] = 1 if int(t["level"]) > 0 else -1
    if t.get("wheelchair") in ("yes", "limited", "no"): d["chair"] = t["wheelchair"]
    return d
assert details({"amenity": "pub", "theme": "irish", "cuisine": "irish;burger", "level": "0", "wheelchair": "yes"}, "bar") == {"sort": "Irish pub", "food": ["Irish"], "chair": "yes"}
assert details({"amenity": "bar", "level": "47"}, "bar") == {"floor": 1} and details({"amenity": "cafe", "level": "-1"}, "cafe") == {"floor": -1}

# Something to look for outside, near a place. Nothing indoors, behind a gate or a ticket, sprayed on last week, or put up in memory of somebody.
SOLEMN = re.compile(r"(?i)memorial|monument|holocaust|9/11|september 11|victims?|\bwar\b|veterans?|in memory|remembrance|fallen|ghost bike|slave|lynch|massacre|genocide|aids|firefighters?|police|soldiers?|martyr|titanic|cemetery|christ|jesus|virgin|\bour lady|\bsaint\b|\bst\.|confederate|columbus")
PAID = re.compile(r"(?i)^(edge|one world observatory|summit one vanderbilt|top of the rock|top of the mark|cityscape lounge|hamon tower|central observatory|los angeles temple|foster's pavilion|statue of liberty|free public stargazing|view terrace|kiesza.*|cobra kai.*|.*metro entrance)$")
UNNAMED = re.compile(r"(?i)^(untitled.*|unknown.*|mural.*?\d*|statue|sculpture|fountain|clock|artwork|public art|art|(the )?little free library.*|lfl.*|free library.*|book ?box|.*charter.*|view ?point|overlook|[\W\d_]+)$")
ART = {"mural": "mural", "sculpture": "sculpture", "statue": "statue", "mosaic": "mosaic", "installation": "installation", "relief": "relief", "bust": "bust", "stele": None, "graffiti": None}
def sight(t):
    """What it is and what it is called, or None when it is no place to send somebody."""
    if t.get("access") in ("private", "no", "customers", "permit") or t.get("indoor") in ("yes", "room") or t.get("location") in ("indoor", "underground") or t.get("fee") == "yes" or t.get("level", "0") != "0" or t.get("layer", "0").startswith("-"): return None
    if any(k.startswith(("disused", "abandoned", "was:", "demolished", "removed", "razed")) for k in t) or "historic" in t and t["historic"] != "yes" or "memorial" in t or any(SOLEMN.search(t.get(k, "")) for k in ("name", "description", "inscription", "operator", "note")): return None
    kind = ART.get(t.get("artwork_type", "artwork").split(";")[0], "artwork" if "artwork_type" not in t else None) if t.get("tourism") == "artwork" else {"viewpoint": "viewpoint", "fountain": "fountain", "clock": "clock", "public_bookcase": "books"}.get(t.get("tourism") if t.get("tourism") == "viewpoint" else t.get("amenity"))
    name = re.sub("[\"\u201c\u201d]", "", t.get("name:en") or t.get("name", "")).strip()
    if PAID.match(name): return None
    return kind and (kind, "" if UNNAMED.match(name) or not 3 <= len(name) <= 60 else name)
assert sight({"tourism": "artwork", "artwork_type": "mural", "name": "Greetings from Sunnyside"}) == ("mural", "Greetings from Sunnyside") and sight({"amenity": "public_bookcase", "name": "Little Free Library #12"}) == ("books", "")
assert not sight({"tourism": "artwork", "artwork_type": "statue", "name": "War Memorial"}) and not sight({"tourism": "artwork", "artwork_type": "graffiti"}) and not sight({"tourism": "artwork", "indoor": "yes"})
def around_here(slug, ids, places, raw):
    """The sights within a short walk of any place. A sculpture beside a museum may need a ticket, so it is left out."""
    museums, out = [(c["lon"], c["lat"]) for e in raw if e["tags"].get("tourism") == "museum" for c in [e.get("center", e)]], []
    for e in fetch(slug, ids, SIGHTS, "near"):
        c = e.get("center", e); at = (c["lon"], c["lat"]); s = sight(e["tags"])
        if s and not any(km(at, middle) < reach for middle, reach in TICKETED) and any(km(at, p["at"]) < .3 for p in places) and not (s[0] not in ("viewpoint", "books") and any(km(at, m) < .1 for m in museums)): out.append([*s, round(at[0], 5), round(at[1], 5)])
    f = ROOT / f"static/places/{slug}-near.json"; f.write_text(json.dumps(sorted(out), ensure_ascii=False, separators=(",", ":")))
    print(f"         {len(out)} sights {dict(collections.Counter(s[0] for s in out).most_common())}, {sum(bool(s[1]) for s in out)} named, {f.stat().st_size // 1024} KB")

# Postcodes say which borough a neighborhood is in. No other city here needs it.
BOROUGH = {"100": "Manhattan", "101": "Manhattan", "102": "Manhattan", "103": "Staten Island", "104": "The Bronx", "112": "Brooklyn", "110": "Queens", "111": "Queens", "113": "Queens", "114": "Queens", "116": "Queens"}
# What people say for these, where the map does not have it.
LOCAL = {"Marina District": "Marina", "Sunset District": "Sunset", "Richmond District": "Richmond", "Bayview District": "Bayview", "Haight-Ashbury": "Haight", "Financial District": "FiDi", "Upper West Side": "UWS", "Upper East Side": "UES", "Jamaica Plain": "JP", "Northern Liberties": "NoLibs"}
def also(t, areas):
    """Other names for a neighborhood, from the map: SoMa, Bed-Stuy, Southie. Not one that belongs to another neighborhood here."""
    some = [x.strip().removeprefix("The ") for k in ("short_name", "alt_name", "loc_name") for x in t.get(k, "").split(";")] + [LOCAL.get(t["name"], "")]
    return sorted({x for x in some if re.fullmatch(r"[A-Za-z' -]{2,24}", x) and "Historic" not in x and x not in areas and x.lower() != t["name"].lower()})

def boroughs(raw, areas):
    seen = collections.defaultdict(collections.Counter)
    for e in raw:
        b = BOROUGH.get(e["tags"].get("addr:postcode", "")[:3]); c = e.get("center", e)
        if b and not e["tags"].get("place"): seen[min(areas, key=lambda a: km((c["lon"], c["lat"]), areas[a]))][b] += 1
    known = {a: n.most_common(1)[0][0] for a, n in seen.items()}
    return {a: known.get(a) or known[min(known, key=lambda k: km(areas[a], areas[k]))] for a in areas}

def kind_of(t):
    if "chess" in t.get("sport", "") and t.get("leisure") in ("picnic_table", "pitch", "table", "chess_table"): return "chess"
    if GAME.search(t.get("name", "")) and t.get("tourism") != "museum": return "game"   # Chess Records had a studio, which is a museum now
    first = {"books": "book", "games": None}.get(t.get("shop"), t.get("amenity"))
    if first in ("book", "cafe", "library"): return first
    return "bar" if first in ("bar", "pub", "biergarten") else "music" if t.get("shop") == "music" else t.get("tourism") if t.get("tourism") in ("museum", "gallery") else None
def chess(raw):
    """Outdoor chess tables, with the ones beside each other as one place. Few have a name, so they get a plain one."""
    groups = []
    for e in sorted((e for e in raw if kind_of(e["tags"]) == "chess" and e["tags"].get("access") not in ("private", "no")), key=lambda e: (e["type"], e["id"])):
        c = e.get("center", e); at = (c["lon"], c["lat"])
        group = next((g for g in groups if km(g[0][0], at) < .12), None)
        if group: group.append((at, e))
        else: groups.append([(at, e)])
    return [{"id": g[0][1]["type"][0] + str(g[0][1]["id"]), "name": next((e["tags"]["name"] for _, e in g if e["tags"].get("name")), "Outdoor chess tables" if len(g) > 1 or g[0][1]["tags"]["leisure"] == "pitch" else "Outdoor chess table"),
             "kind": "chess", "at": [round(g[0][0][0], 5), round(g[0][0][1], 5)]} for g in groups]

# The middle of each airport's terminals inside these city limits, and how far they reach in km. Nobody walks in past security.
AIRPORTS = [((-73.7825, 40.6440), 1.1), ((-73.8726, 40.7740), 1.05), ((-87.9060, 41.9780), 1.4), ((-87.7405, 41.7868), .6), ((-118.4040, 33.9430), 1.0), ((-71.0180, 42.3660), .9), ((-75.2430, 39.8760), 1.1)]
# Zoos, islands and studios where the art is behind a ticket, a boat or a guard.
TICKETED = [((-122.5030, 37.7332), .4), ((-73.9718, 40.7678), .12), ((-74.0445, 40.6892), .3), ((-74.0170, 40.6890), .6), ((-118.3190, 34.0840), .2), ((-122.3520, 47.6685), .42), ((-73.9750, 40.5740), .2), ((-118.5650, 34.0455), .3), ((-118.3550, 34.1380), .6), ((-73.9630, 40.6685), .3)]
# What is inside three zoos and an aquarium. Checked against each outline on the map, and small enough to keep the ones across the street.
ZOOS = [((-122.5017, 37.7333), .19), ((-122.3515, 47.6680), .25), ((-73.9721, 40.7672), .05), ((-73.9759, 40.5742), .1)]
# Downstairs at the United Nations, past its security check.
GUARDED = [((-73.9676, 40.7503), .04)]
def gated(at): return any(km(at, middle) < reach for middle, reach in AIRPORTS + ZOOS + GUARDED)

def build(slug, name, zone, ids):
    out, seen, areas, calls = [], set(), {}, {}
    raw = fetch(slug, ids)
    spots = [(c["lon"], c["lat"]) for e in raw if not e["tags"].get("place") for c in [e.get("center", e)]]
    # New York has two Chelseas. The one with more around it is the one people mean.
    around = lambda at: sum(km(at, s) < 1.5 for s in spots)
    for e in raw:
        t = e["tags"]
        if not t.get("place") or t["name"] in SKIP: continue
        at = [round(e["lon"], 4), round(e["lat"], 4)]
        if t["name"] not in areas or around(at) > around(areas[t["name"]]): areas[t["name"]] = at; calls[t["name"]] = t
    calls = {n: also(t, areas) for n, t in calls.items()}
    for e in raw:
        t = e["tags"]; label = t.get("name"); c = e.get("center", e)
        if t.get("place") or not label or CHAIN.search(label) or "brand:wikidata" in t: continue
        kind = kind_of(t)
        key = (label.lower(), round(c["lat"], 3), round(c["lon"], 3))
        if kind in (None, "chess") or key in seen or not earns(t, kind) or gated((c["lon"], c["lat"])): continue
        seen.add(key)
        p = {"id": e["type"][0] + str(e["id"]), "name": label, "kind": kind, "at": [round(c["lon"], 5), round(c["lat"], 5)]}
        site = t.get("website") or t.get("contact:website") or ""
        if re.match(r"https?://", site) and p["id"] not in BLOCKED: p["site"] = site
        # A cafe or a bar may never close. A library or a gallery that says so is a mistake on the map, or means its window.
        if t.get("opening_hours") and not (t["opening_hours"] == "24/7" and kind not in ("cafe", "bar")): p |= {"hours": t["opening_hours"], **age(e)}
        if street := " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x): p["street"] = street
        if kind in ("museum", "gallery") and t.get("fee") in ("yes", "no"): p["fee"] = t["fee"]
        if t.get("outdoor_seating", "no") != "no": p["out"] = 1
        if t.get("internet_access") in ("wlan", "yes", "wifi"): p["wifi"] = 1
        p |= details(t, kind)
        if p["id"] in THINGS: p["has"] = THINGS[p["id"]][:8]
        out.append(p)
    out += chess(raw)
    for p in out:
        near = min(areas, key=lambda a: km(p["at"], areas[a]), default=None)   # the closest name on the map, not a boundary
        if near and km(p["at"], areas[near]) < 1.5: p["area"] = near
    assert len(out) > 100 and len({p["id"] for p in out}) == len(out), (slug, len(out))
    f = ROOT / f"static/places/{slug}.json"; f.parent.mkdir(exist_ok=True)
    n, was = collections.Counter(p["kind"] for p in out), collections.Counter(p["kind"] for p in json.loads(f.read_text())["places"]) if f.exists() else {}
    for k, before in was.items():
        if abs(n[k] - before) > max(3, before * .05): raise SystemExit(f"{slug}: {before} of {k} became {n[k]}. Look at why, then delete {f} to go on.")
    where = boroughs(raw, areas) if slug == "nyc" else {}
    f.write_text(json.dumps({"areas": [[n, *a, *([where.get(n, "")] if where or calls[n] else []), *([calls[n]] if calls[n] else [])] for n, a in sorted(areas.items())], "places": sorted(out, key=lambda p: p["name"].lower())}, ensure_ascii=False, separators=(",", ":")))
    around_here(slug, ids, out, raw)
    xs, ys = sorted(p["at"][0] for p in out), sorted(p["at"][1] for p in out); k = len(out) // 100   # the frame ignores the farthest 1% on each side
    print(f"{slug:8} {len(out):5} places {dict(n)} | {len(areas)} areas, {sum('area' in p for p in out) / len(out):.0%} placed | hours {sum('hours' in p for p in out) / len(out):.0%} | {f.stat().st_size // 1024} KB")
    return {"slug": slug, "name": name, "zone": zone, "frame": [[xs[k], ys[k]], [xs[-1 - k], ys[-1 - k]]], "places": len(out)}

assert earns({"name": "Head Hi"}, "cafe") and earns({"name": "Poets House"}, "library") and earns({"name": "Bagel Pub", "indoor_seating": "yes"}, "cafe")
assert earns({"name": "Rudy's", "opening_hours": "10:00-04:00"}, "bar") and not earns({"name": "Rudy's"}, "bar") and not earns({"name": "Guitar Center", "opening_hours": "10:00-20:00"}, "music") and not earns({"name": "Brooklyn Children's Museum", "opening_hours": "10:00-17:00"}, "museum")
assert gated((-73.7815, 40.6445)) and not gated((-73.9235, 40.7157))
assert gated((-73.97587, 40.57425)) and not gated((-73.97268, 40.57581)) and gated((-122.49991, 37.73314)) and gated((-122.34961, 47.66929)) and not gated((-122.50294, 37.73569)) and not gated((-122.35219, 47.66487))
assert not earns({"name": "10 Below Ice Cream"}, "cafe") and not earns({"name": "Law Library"}, "library") and not earns({"name": "Tea Makers", "takeaway": "only"}, "cafe")
cities = [build(s, *CITIES[s]) for s in (sys.argv[1:] or CITIES)]
(ROOT / "src/lib/cities.json").write_text(json.dumps(cities, ensure_ascii=False, indent="\t") + "\n")
