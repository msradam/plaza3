"""Build static/places/CITY.json, CITY-near.json and src/lib/cities.json from OpenStreetMap (ODbL).
Usage: python scripts/places.py [CITY ...]   (raw answers are kept in data/osm and data/near; delete one to fetch it again)"""
import collections, json, math, pathlib, re, sys, time, unicodedata, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).parent.parent
CITIES = {  # name, time zone, Wikidata ids of the city limits
    "nyc": ("New York", "America/New_York", ["Q60"]), "la": ("Los Angeles", "America/Los_Angeles", ["Q65"]), "chicago": ("Chicago", "America/Chicago", ["Q1297"]),
    "sf": ("San Francisco", "America/Los_Angeles", ["Q62"]), "seattle": ("Seattle", "America/Los_Angeles", ["Q5083"]), "boston": ("Boston and Cambridge", "America/New_York", ["Q100", "Q49111"]),
    "philly": ("Philadelphia", "America/New_York", ["Q1345"]), "dc": ("Washington, DC", "America/New_York", ["Q61"]), "austin": ("Austin", "America/Chicago", ["Q16559"]),
    "nola": ("New Orleans", "America/Chicago", ["Q34404"])}
CHAIN = re.compile(r"(?i)\b(7-?eleven|gamestop|dunkin|starbucks|mcdonald|krispy|tim hortons|pret a manger|barnes ?& ?noble|gregorys|joe & the juice|paris baguette|le pain quotidien|kung fu tea|gong cha|"
                   r"blue ?stone lane|peet'?s|coffee bean|phil'?z|gregory'?s?(?= coffee|$)|blue bottle|capital one|captial one|intelligentsia|stumptown|la colombe|saxby'?s|argo tea|luckin|foxtrot|nordstrom|caff[eéè] bene|mixue|heytea|molly tea|m[oö]ge tee|yi fang|tropical smoothie|paper source|moleskine|tatte|caribou coffee|half price books|books-?a-?million|boba guys|tully'?s|scooter'?s|dutch bros|einstein bros|blank street)\b")
GAME = re.compile(r"(?i)\buncommons\b|^hex ?&|board ?game|game (lab|cafe|café)|sip ?& ?play|\bchess\b")

# A dot has to be earned: anybody can walk in, sit down and stay, without booking or belonging.
COUNTER = re.compile(r"(?i)\b(ice cream|gelato|juice|juicery|smoothies?|frozen|froyo|yogurt|bubble tea|boba|creamery|a[cç]a[ií]|deli|grocery|bodega|bagels?|donuts?|doughnuts?|pizza|halal|kiosk|cart|truck|catering|express|to go|10 below)\b")
MEMBERS = re.compile(r"(?i)\b(law|medical|health|hospital|school|academy|college|university|seminary|institute|faculty|employee|corporate|court|courthouse|cathedral|church|campus)\b")
# These have a sign on the door that says museum or bar, and are still not a place to wander into. A playful suggestion has no place at a memorial.
NOT_BAR = re.compile(r"(?i)\b(gentlem[ae]n'?s?|strip|topless|exotic|hookah|shisha|airport|terminal|night ?club|nail|brow|blow ?dry|salad|juice|oxygen|v\.?f\.?w|legion|elks|lodge|private|members)\b")
NOT_MUSEUM = re.compile(r"(?i)\b(child(ren)?'?s?|kids?|ice cream|illusions?|selfies?|tussauds|wax|ripley'?s|believe it or not|escape|immersive|sex|cannabis|visitors? cent(er|re)|herbarium|framing|frames?|tattoo|holocaust|memorial|jewish heritage|tolerance|genocide|slavery|9/11|prison|penitentiary|police|mortuary|funeral|death|ground zero|please touch|vistor center|illadelph)\b")
NOT_MUSIC = re.compile(r"(?i)\b(guitars?|pianos?|violins?|strings?|drums?|percussion|brass|woodwinds?|instruments?|lessons?|school|academy|studios?|rehearsal|repairs?|sheet music|dj|audio|sam ash|library)\b")
MEAL = re.compile(r"(?i)\b(pizza|pizzeria|sushi|pok[eé]|burgers?|ramen|noodles?|kebab|shawarma|gyros?|teriyaki|seafood|oyster|soups?|tapas|taqueria|grill|restaurant|trattoria|bento|empanadas?|meat_pie|cannabis|thai cuisine)\b")
NOT_CAFE = re.compile(r"(?i)\b(hookah|shisha|hospital|gym|fitness|pilates|yoga)\b")
# Somebody who edits the map says so in words: gone, shut for now, or only by arrangement.
SHUT = re.compile(r"(?i)\b(temporar\w+ closed|permanently closed|museum closes on|by (appointment|reservation) only|still exist)\b|\(closed\)")
NO_HOURS = re.compile(r"(?i)\b(closed (for|during)|shut down|by (appointment|reservation)|private events|before show)\b|^((Mo-Su|24/7) )?(off|closed)$")
NEW = {"bar": NOT_BAR, "museum": NOT_MUSEUM, "gallery": NOT_MUSEUM, "music": NOT_MUSIC}
def earns(t, kind):
    if t.get("reservation") == "required" or t.get("shop") == "cannabis" or any(SHUT.search(t.get(k, "")) for k in ("name", "opening_hours", "note", "fixme", "description")) or NO_HOURS.search(t.get("opening_hours", "")): return False
    if t.get("smoking") in ("dedicated", "hookah") or t.get("hookah") == "yes" or "hookah" in f"{t.get('cuisine')} {t.get('description')}".lower(): return False   # the smoke is what these are for
    if kind in ("cafe", "bar", "library") and re.search(r"(?i)\b(health|hospitals?|medical)\b", t.get("operator", "")): return False
    # A cafe on the map can be a pizza counter. A meal and no coffee is not a place to stay.
    if kind == "cafe" and MEAL.search(t["name"] + "," + ",".join(w for w in [t.get("cuisine", "")] if ";" not in w)) and not re.search(r"(?i)coffee|caf[eé]|\btea\b|baker", t["name"] + t.get("cuisine", "")): return False
    if t.get("access") in ("private", "no", "members", "students", "permit") or any(k.startswith(("disused", "abandoned", "was:", "demolished")) for k in t): return False
    # The kinds that came later are only taken with their hours, so that each one can be picked.
    if kind in NEW: return bool(t.get("opening_hours")) and "appointment" not in t["opening_hours"] and not NEW[kind].search(t["name"]) and not (kind == "gallery" and MEMBERS.search(t["name"]))
    if kind == "library": return not MEMBERS.search(" ".join(t.get(k, "") for k in ("name", "operator", "operator:type"))) or "public library" in t.get("operator", "").lower()
    if kind == "book" and MEMBERS.search(t["name"]): return False
    if t.get("indoor_seating") in ("yes", "bar_table") and not NOT_CAFE.search(t["name"]): return True
    if t.get("indoor_seating") == "no" or t.get("takeaway") == "only": return False
    food = t.get("cuisine", "")
    if kind == "cafe" and NOT_CAFE.search(t["name"]): return False
    return kind != "cafe" or not (COUNTER.search(t["name"]) or re.search("ice_cream|bubble_tea|juice|yogurt|dessert|bagel|donut|smoothie", food) and "coffee" not in food)

def slip(hours, kind):
    """Whether these hours are a slip of the hand: a library open from midnight, a gallery from ten to six in the morning. A cafe may do either, and no bar opens at three in the morning."""
    if kind == "cafe": return False
    if kind == "bar": return any(int(a) < 5 and 10 < int(b) < 24 for a, b in re.findall(r"(\d{1,2}):\d\d\s*-\s*(\d{1,2}):\d\d", hours))
    return hours == "24/7" or any(a < 6 or 0 < b < a or kind == "library" and b in (0, 24) for a, b in ((int(a), int(b)) for a, b in re.findall(r"(\d{1,2}):\d\d\s*-\s*(\d{1,2}):\d\d", hours)))
assert slip("Mo 10:00-18:00; Th 00:00-20:00", "library") and slip("Mo-Fr 10:00-06:00", "gallery") and slip("Sa 10:00-00:00", "library") and slip("24/7", "book")
assert not slip("Mo-Su 12:00-00:00", "game") and not slip("Sa 13:00-25:00", "gallery") and not slip("Mo-Su 10:00-02:00", "bar") and slip("Mo-Th 03:00-21:00", "bar") and not slip("24/7", "bar") and not slip("Sa 9:00-17:00", "library")

HOLIDAY = r"(PH|Jan 0?1|(Jan|Feb) Mo\[3\]|May Mo\[-1\]|Jun 19|Jul 0?4|Sep Mo\[1\]|Oct Mo\[2\]|Nov 11|Nov Th\[4\]|Dec 24-25|Dec (24|25|31))"
def plain(hours):
    """The same hours without what they say about public holidays. The site calls every holiday unknown, and cannot read a line that names one."""
    rules = [re.sub(r"(?<=[a-z]),\s*PH\b", "", re.sub(r"^PH,\s*", "", r.strip())) for r in hours.split(";")]
    return "; ".join(r for r in rules if r and not re.fullmatch(rf"{HOLIDAY}(\s*(off|closed)?\s*,\s*{HOLIDAY})*\s*(off|closed)", r)) or hours
assert plain("Mo-Th 10:00-19:00; Fr,Sa 10:00-17:00; PH off") == "Mo-Th 10:00-19:00; Fr,Sa 10:00-17:00" and plain("Mo-Fr 07:00-12:00; Sa,Su,PH off") == "Mo-Fr 07:00-12:00; Sa,Su off"
assert plain("Th-Su 11:00-18:00; Jan 1 off, Jun 19 off, Dec 24-25 off") == "Th-Su 11:00-18:00" and plain("PH,Mo-Su 07:00-19:00") == "Mo-Su 07:00-19:00" and plain("Mo-Fr 08:00-15:00; PH 10:00-12:00") == "Mo-Fr 08:00-15:00; PH 10:00-12:00"

def closes(hours):
    """The holidays it says it closes on: 1 for all of them, or their names, such as "Dec 25" and "Nov Th" for the holiday Thursday in November."""
    if re.search(r"\bPH\b[^;]*\b(off|closed)\b", hours): return 1
    named = [d for r in hours.split(";") if re.fullmatch(rf"{HOLIDAY}(\s*(off|closed)?\s*,\s*{HOLIDAY})*\s*(off|closed)", r.strip()) for d in re.findall(HOLIDAY, r.replace("Dec 24-25", "Dec 24, Dec 25"))]
    return sorted({re.sub(r"\[.*", "", d[0]).replace(" 0", " ") for d in named}) or None
assert closes("Mo-Fr 07:00-12:00; Sa,Su,PH off") == 1 and closes("Mo-Fr 08:00-15:00; PH 10:00-12:00") is None and closes("Su off") is None
assert closes("Th-Su 11:00-18:00; Jan 01 off, Dec 24-25 off; Nov Th[4] off") == ["Dec 24", "Dec 25", "Jan 1", "Nov Th"]

THINGS = json.loads(f.read_text()) if (f := ROOT / "scripts/things.json").exists() else {}   # what people have mentioned at each place, from classifier/things.py
LEFT_OUT = {i for some in json.loads((ROOT / "scripts/left-out.json").read_text()).values() for i in some}   # looked at one by one: no rule here finds them, and they are no place to wander into
WRONG_HOURS = {"n8047166470", "n5457035870", "w439036343", "n13563215324", "n6925129153", "w1106481263", "n9439993879", "n13088669685", "n5567714035", "n1949982645", "n6030861392", "n4843833623", "n3985401493", "n2547241713", "n12047551069", "n2396891149", "w87325391", "n6680708848", "n4161865223", "n11918740847",
               "n3864057558", "n2351282630", "n6125305150", "n5364834478", "n5758465202", "n6709932501", "n2568566978", "n7366099843", "n8889129293", "n11378679120", "n10968324908", "n12520976005", "n2567557167", "n6240316485", "n9807449448", "n6316968107", "n4923194675", "n2568783161", "n4847529522", "n9106019889", "n2131716660", "n1539275003", "w115681579", "w283132887"}   # hours nobody could mean, such as a bar that shuts at four in the afternoon and not at four in the morning, a bakery open until three in the morning, a bar that never closes where the law says it must, a gallery open every day of the week, or a summer museum in winter
MARKS = json.loads((ROOT / "scripts/landmarks.json").read_text())   # parks, stations and sights people steer by: name, where it is, and what else it is called. Positions from Wikipedia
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

SKIP = {"Old Place", "The Hole", "Washington Square Village", "University Village", "Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island",
        "Philip Murray Homes", "Winchester-Hood Garden Homes", "Potrero Terrace", "San Fernando Gardens",
        "Gravers", "Allen Lane", "Carpenter", "Saint Martins", "Pencoyd", "Sentous", "Raymer", "Hewitt", "Garnsey", "Alla", "Ironsides", "Pacific Junction",
        "Avon Hill", "Church Green", "Landsdown", "Pulaski Park", "South Branch Addition", "West Bucktown", "Smith Park", "Jackowo", "Polish Village", "Wac\u0142awowo", "Ranch Triangle", "Martin Luther", "Arcade Row", "Jewelers Row", "Whiskey Point", "West Edge", "Van Asselt"}   # housing blocks, train stops, old parishes and boroughs, not what people call the area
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
    elif kind == "bar" and re.search(r"(?i)\bkava\b", t.get("name", "")): d["sort"] = "Kava bar"
    elif kind == "book" and t.get("second_hand") == "only": d["sort"] = "Used bookstore"
    elif kind == "book" and re.search(r"(?i)\bcomics?\b", t.get("name", "")) and "ooks" not in t["name"]: d["sort"] = "Comic shop"
    elif sort := next((SORT[kind][v] for k in ("theme", "museum", "books", "amenity") if (v := t.get(k)) in SORT.get(kind, {})), None): d["sort"] = sort
    if food := [w.strip().capitalize() for w in t.get("cuisine", "").lower().split(";") if w.strip() in FOODS][:2]: d["food"] = food
    if re.fullmatch(r"-?\d+", t.get("level", "")) and int(t["level"]): d["floor"] = 1 if int(t["level"]) > 0 else -1
    if t.get("wheelchair") in ("yes", "limited", "no"): d["chair"] = t["wheelchair"]
    return d
assert details({"amenity": "pub", "theme": "irish", "cuisine": "irish;burger", "level": "0", "wheelchair": "yes"}, "bar") == {"sort": "Irish pub", "food": ["Irish"], "chair": "yes"}
assert details({"amenity": "bar", "level": "47"}, "bar") == {"floor": 1} and details({"amenity": "cafe", "level": "-1"}, "cafe") == {"floor": -1}
def told(t, p):
    """What the map says in so many words, for a line that needs no guess: the youngest it lets in, the year it opened, its happy hours. Anything written another way is left out.
    A building's year is when it was built, so an entry that is also a building gives none. The site reads the happy hours as it reads opening hours, and only says them beside hours it can read."""
    d = {}
    if t.get("min_age") in ("18", "21"): d["age"] = int(t["min_age"])
    if (y := re.fullmatch(r"(1[6-9]\d\d|20\d\d)(-\d\d){0,2}", t.get("start_date", ""))) and y[1] <= TODAY[:4] and "building" not in t: d["since"] = int(y[1])
    if "hours" in p and re.fullmatch(r"[A-Za-z0-9:,; -]*\d:\d\d[A-Za-z0-9:,; -]*", h := t.get("happy_hours", "").strip()): d["happy"] = h
    return d
assert told({"min_age": "21", "start_date": "1987", "happy_hours": "Mo-Fr 16:00-19:00"}, {"hours": "Mo-Su 12:00-02:00"}) == {"age": 21, "since": 1987, "happy": "Mo-Fr 16:00-19:00"} and told({"start_date": "2018-10-18", "min_age": "18"}, {}) == {"age": 18, "since": 2018}
assert not any(told({"start_date": y}, {}) for y in ("~1950", "1887..1889", "March 2019", "05/2018", "C19", "2999", "87")) and not told({"start_date": "1938", "building": "retail"}, {}) and not any(told({"min_age": a}, {}) for a in ("0", "none", "16", "21+"))
assert not told({"happy_hours": "Mo-Fr 16:00-19:00"}, {}) and not any(told({"happy_hours": h}, {"hours": "24/7"}) for h in ("yes", "after 5", "Mo-Fr 16:00-19:00 \"drafts only\""))

# Something to look for outside, near a place. Nothing indoors, behind a gate or a ticket, sprayed on last week, or put up in memory of somebody.
SOLEMN = re.compile(r"(?i)\bguns?\b|\bdeath\b|memorial|monument|holocaust|9/11|september 11|victims?|\bwar\b|veterans?|in memory|remembrance|fallen|ghost bike|slave|lynch|massacre|genocide|aids|firefighters?|police|soldiers?|martyr|titanic|cemetery|christ|jesus|virgin|\bour lady|\bsaint\b|\bst\.|confederate|columbus")
PAID = re.compile(r"(?i)^(edge|one world observatory|summit one vanderbilt|top of the rock|top of the mark|cityscape lounge|hamon tower|central observatory|los angeles temple|foster's pavilion|statue of liberty|dolby family terrace|.*\blobby|free public stargazing|view terrace|kiesza.*|civic fame|new york earth room|the town-ho's story|the comcast experience|conrad hilton|ludwig mies van der rohe|zerospace|art share la|cobra kai.*|.*metro entrance)$")
UNNAMED = re.compile(r"(?i)^(untitled.*|unknown.*|mural.*?\d*|statue|sculpture|fountain|clock|artwork|public art|art|(the )?little free library.*|lfl.*|free library.*|book ?box|.*charter.*|view ?point|overlook|[\W\d_]+)$")
ART = {"mural": "mural", "sculpture": "sculpture", "statue": "statue", "mosaic": "mosaic", "installation": "installation", "relief": "relief", "bust": "bust", "stele": None, "graffiti": None}
# Seattle's list says where each piece is, in words. Most are inside a building unless it says otherwise.
INSIDE = re.compile(r"(?i)indoor|inside|interior|lobby|floor|stair|hallway|atrium|escalator|level|courtyard|reception|conference|room|librar|clinic|precinct|city hall|justice|museum|\bpool\b|zoo|children'?s center")
OUTSIDE = re.compile(r"(?i)outdoor|outside|exterior|sidewalk|plaza|\bpark\b(?! 90)|near|entrance|entry|entries")
def sight(t):
    """What it is and what it is called, or None when it is no place to send somebody."""
    if t.get("access") in ("private", "no", "customers", "permit") or t.get("indoor") in ("yes", "room") or t.get("location") == "underground" or INSIDE.search(t.get("location", "")) and not (OUTSIDE.search(t["location"]) and not re.search(r"(?i)indoor|lobby|\bzoo\b", t["location"])) or t.get("fee") == "yes" or t.get("level", "0") != "0" or "level:ref" in t or t.get("monitoring:bicycle") == "yes" or t.get("opening_hours", "24/7") != "24/7" or t.get("end_date", "9") < TODAY or t.get("layer", "0").startswith("-"): return None
    if any(k.startswith(("disused", "abandoned", "was:", "demolished", "removed", "razed")) for k in t) or "historic" in t and t["historic"] != "yes" or "memorial" in t or any(SOLEMN.search(t.get(k, "")) for k in ("name", "description", "inscription", "operator", "note")): return None
    kind = ART.get(t.get("artwork_type", "artwork").split(";")[0], "artwork" if "artwork_type" not in t else None) if t.get("tourism") == "artwork" else {"viewpoint": "viewpoint", "fountain": "fountain", "clock": "clock", "public_bookcase": "books"}.get(t.get("tourism") if t.get("tourism") == "viewpoint" else t.get("amenity"))
    name = re.sub("[\"\u201c\u201d]", "", t.get("name:en") or t.get("name", "")).strip()
    if re.search(r"(?i)\b(spray|splash|wading|drinking fountain|shit)\b", name): return None   # for children in summer, or not for a card
    if PAID.match(name) or kind == "books" and re.search(r"(?i)pantry|fridge", name): return None
    return kind and (kind, "" if UNNAMED.match(name) or not 3 <= len(name) <= 60 else name)
assert sight({"tourism": "artwork", "artwork_type": "mural", "name": "Greetings from Sunnyside"}) == ("mural", "Greetings from Sunnyside") and sight({"amenity": "public_bookcase", "name": "Little Free Library #12"}) == ("books", "")
assert not any(sight({"tourism": "artwork", "name": "Neighbors", "location": x}) for x in ("indoor", "SPD East Precinct, lobby", "Municipal Court, 12th floor", "in enclosed courtyard.")) and all(sight({"tourism": "artwork", "name": "Neighbors", "location": x}) for x in ("outdoor", "roof", "Pioneer Square", "Central Library, Spring St Plaza"))
assert not sight({"tourism": "artwork", "name": "Akua", "end_date": "2026-03-08"}) and not sight({"amenity": "clock", "name": "Counter", "monitoring:bicycle": "yes"})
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
LOCAL = {"Center City": "Downtown", "Central Business District": "Downtown", "The Loop": "Downtown;Loop", "Marina District": "Marina", "Sunset District": "Sunset", "Richmond District": "Richmond", "Bayview District": "Bayview", "Haight-Ashbury": "Haight", "Financial District": "FiDi", "Upper West Side": "UWS", "Upper East Side": "UES", "Jamaica Plain": "JP", "Northern Liberties": "NoLibs", "Capitol Hill": "Cap Hill", "University City": "U City", "Silver Lake": "Silverlake", "Fenway-Kenmore": "Fenway;Kenmore", "Lake View": "Lakeview",
         "Flatiron District": "Flatiron", "Meatpacking District": "Meatpacking", "Koreatown": "K-Town", "Bedford-Stuyvesant": "Bedstuy", "East Harlem": "Spanish Harlem", "NoPa": "North of Panhandle", "Noe Valley": "Noe", "Bernal Heights": "Bernal", "Pacific Heights": "Pac Heights", "Hayes Valley": "Hayes",
         "Fulton Market District": "Fulton Market", "Atwater Village": "Atwater", "Chinatown-International District": "International District", "Green Lake": "Greenlake", "Phinney Ridge": "Phinney", "Inman Square": "Inman", "West Mount Airy": "Mount Airy", "Passyunk Square": "Passyunk", "Washington Square West": "Wash West", "Graduate Hospital": "Grad Hospital"}
# Better known by its short name.
RENAME = {"North of Panhandle": "NoPa", "Central Business District": "Downtown"}
# The map puts the name of a long neighborhood at one end. This is where its other end is.
ALSO_AT = {"nyc": [("Greenpoint", [-73.9545, 40.7352]), ("Greenpoint", [-73.9420, 40.7279]), ("Long Island City", [-73.9505, 40.7515]), ("Morningside Heights", [-73.9640, 40.8035]), ("Roosevelt Island", [-73.9560, 40.7555]), ("Bushwick", [-73.9235, 40.7055]), ("Astoria", [-73.9250, 40.7570]), ("Tribeca", [-74.0040, 40.7185]), ("Chelsea", [-73.9965, 40.7455]), ("Battery Park City", [-74.0178, 40.7065]), ("Sunset Park", [-74.0060, 40.6560]), ("Chinatown", [-73.9990, 40.7155]), ("Lower East Side", [-73.9885, 40.7200]), ("East Village", [-73.9875, 40.7245]), ("SoHo", [-74.0025, 40.7225])], "sf": [("Mission", [-122.4219, 37.7695]), ("Mission", [-122.4100, 37.7510]), ("Mission", [-122.4190, 37.7505]), ("Bernal Heights", [-122.4105, 37.7455]), ("Bernal Heights", [-122.4180, 37.7450]), ("Noe Valley", [-122.4290, 37.7435]), ("North Beach", [-122.4068, 37.7980])],
           "boston": [("Fenway-Kenmore", [-71.0985, 42.3385]), ("Charlestown", [-71.0550, 42.3735]), ("Jamaica Plain", [-71.1085, 42.3225]), ("South End", [-71.0660, 42.3430]), ("South Boston", [-71.0555, 42.3425])], "philly": [("Spruce Hill", [-75.2085, 39.9495])], "seattle": [("Wallingford", [-122.3335, 47.6480]), ("Georgetown", [-122.3215, 47.5475]), ("Georgetown", [-122.3185, 47.5480]), ("SoDo", [-122.3340, 47.5900]), ("Downtown", [-122.3355, 47.6055]), ("Capitol Hill", [-122.3212, 47.6148]), ("Capitol Hill", [-122.3165, 47.6142]), ("Capitol Hill", [-122.3240, 47.6190])]}
# The other city on the Boston page, as its neighborhoods.
CAMBRIDGE = {"Baldwin", "Cambridge Highlands", "Cambridgeport", "Central Square", "Coolidge Hill", "East Cambridge", "Harlow Square", "Harvard Square", "Huron Village", "Inman Square", "Larchwood", "MIT", "Mid-Cambridge", "Neighborhood Nine", "North Cambridge", "Old Cambridge", "Porter Square", "Riverside", "Strawberry Hill", "The Port", "Wellington-Harrington", "West Cambridge"}
# Names everybody uses that the map does not have as a neighborhood.
MORE = {"nyc": {"Downtown Brooklyn": [-73.9855, 40.6925], "Nolita": [-73.9952, 40.7225], "Broad Channel": [-73.8193, 40.6086]}, "sf": {"Presidio": [-122.4620, 37.7990]}, "philly": {"Italian Market": [-75.1582, 39.9385]}, "boston": {"Harvard Square": [-71.1190, 42.3734], "Porter Square": [-71.1190, 42.3884]}, "seattle": {"Pioneer Square": [-122.3340, 47.6015], "SoDo": [-122.3340, 47.5810]}}
def also(t, areas):
    """Other names for a neighborhood, from the map: SoMa, Bed-Stuy, Southie. Not one that belongs to another neighborhood here."""
    some = [x.strip().removeprefix("The ") for k in ("short_name", "alt_name", "loc_name") for x in t.get(k, "").split(";")] + LOCAL.get(t["name"], "").split(";")
    return sorted({x for x in some if re.fullmatch(r"[A-Za-z' -]{2,24}", x) and "Historic" not in x and x not in areas and x.lower() != t["name"].lower()})

def nearest(slug, at, areas): return min((km(at, a), n) for n, a in [*areas.items(), *ALSO_AT.get(slug, [])])   # the closest name on the map, not a boundary
def boroughs(slug, raw, areas):
    seen = collections.defaultdict(collections.Counter)
    for e in raw:
        b = BOROUGH.get(e["tags"].get("addr:postcode", "")[:3]); c = e.get("center", e)
        if b and not e["tags"].get("place"): seen[nearest(slug, (c["lon"], c["lat"]), areas)[1]][b] += 1
    known = {a: n.most_common(1)[0][0] for a, n in seen.items()}
    return {a: known.get(a) or known[min(known, key=lambda k: km(areas[a], areas[k]))] for a in areas} | {"Morris Heights": "The Bronx"}   # Manhattan is just over the river

# Tagged as a cafe or a bar, and known as the other.
REALLY = {"n2268954771": "bar", "n2159323127": "bar", "n12790135024": "bar", "n679520105": "bar", "n4181508248": "bar", "n4843833623": "cafe", "n6197156486": "gallery", "n10682285034": "game", "n7185921676": "game", "n14197467302": "game", "w412864377": "cafe", "n5908598837": "museum"}
# Slips on the map: a name misspelled, a free museum with a price, a film museum filed under art.
SPELL = {"The Seattle Public Library - International District / Chinatown Branch Branch": "The Seattle Public Library - International District / Chinatown Branch", "Anat Egbi": "Anat Ebgi", "McnNally Jackson": "McNally Jackson", "Michael Rosenfield Art": "Michael Rosenfeld Art", "Reena Spauldings Fine Art": "Reena Spaulings Fine Art", "Luz De Jesus": "La Luz de Jesus", "Tashcen": "Taschen", "Old South Meeting Place": "Old South Meeting House", "Lowrider Brewing": "Lowlander Brewing", "Taleo Beer Co.": "Talea Beer Co.", "Botantica Bar": "Botanica Bar", "Arvaci Ciffee": "Arvaci Coffee", "Mamman": "Maman", "Kolkota Chai Company": "Kolkata Chai Company", "Marlton Esprsso Bar": "Marlton Espresso Bar", "Sahola Cofee Shop": "Sahola Coffee Shop", "Backyard Bar & Billards": "Backyard Bar & Billiards", "Compton's Coffe House": "Compton's Coffee House", "Kaufer's Cathloc Books": "Kaufer's Catholic Books", "The Dial Boomshop": "The Dial Bookshop"}
ODD = {("book", "games"), ("museum", "games"), ("music", "used")}   # games and used things there are for sale, or behind glass
FIX = {"n13885723401": {"sort": "Cat cafe"}, "w422130705": {"fee": "no"}, "w407373012": {"fee": "no"}, "w905248737": {"fee": "no"}, "w427817500": {"fee": "no"}, "w430894601": {"fee": "no"}, "w913293590": {"sort": None}, "n12188861257": {"sort": None}, "w265357846": {"street": "Pier 86"}}
def kind_of(t):
    if "chess" in t.get("sport", "") and t.get("leisure") in ("picnic_table", "pitch", "table", "chess_table"): return "chess"
    if t.get("cafe") == "board_game" or GAME.search(t.get("name", "")) and t.get("tourism") != "museum": return "game"   # Chess Records had a studio, which is a museum now
    if t.get("amenity") == "cafe" and t.get("craft") == "brewery": return "bar"
    first = {"books": "book", "games": None}.get(t.get("shop"), t.get("amenity"))
    if first in ("book", "cafe", "library"): return first
    return "bar" if first in ("bar", "pub", "biergarten") else "music" if t.get("shop") == "music" else t.get("tourism") if t.get("tourism") in ("museum", "gallery") else None
def chess(raw):
    """Outdoor chess tables, with the ones beside each other as one place. Few have a name, so they get a plain one."""
    groups = []
    for e in sorted((e for e in raw if kind_of(e["tags"]) == "chess" and e["type"][0] + str(e["id"]) not in LEFT_OUT and e["tags"].get("access") not in ("private", "no")), key=lambda e: (e["type"], e["id"])):
        c = e.get("center", e); at = (c["lon"], c["lat"])
        group = next((g for g in groups if km(g[0][0], at) < .12), None)
        if group: group.append((at, e))
        else: groups.append([(at, e)])
    return [{"id": g[0][1]["type"][0] + str(g[0][1]["id"]), "name": next((e["tags"]["name"] for _, e in g if e["tags"].get("name")), "Outdoor chess tables" if len(g) > 1 or g[0][1]["tags"]["leisure"] == "pitch" else "Outdoor chess table"),
             "kind": "chess", "at": [round(g[0][0][0], 5), round(g[0][0][1], 5)]} for g in groups]

# The middle of each airport's terminals inside these city limits, and how far they reach in km. Nobody walks in past security.
AIRPORTS = [((-73.7825, 40.6440), 1.1), ((-73.8726, 40.7740), 1.05), ((-87.9060, 41.9780), 1.4), ((-87.7405, 41.7868), .6), ((-118.4040, 33.9430), 1.0), ((-71.0180, 42.3660), .9), ((-75.2430, 39.8760), 1.1)]
# Zoos, islands, studios and towers where the art or the view is behind a ticket, a boat or a guard.
TICKETED = [((-122.5030, 37.7332), .4), ((-73.9718, 40.7678), .12), ((-74.0445, 40.6892), .3), ((-74.0170, 40.6890), .6), ((-118.3190, 34.0840), .2), ((-122.3520, 47.6685), .42), ((-73.9750, 40.5740), .2), ((-118.5650, 34.0455), .3), ((-118.3550, 34.1380), .6), ((-73.9630, 40.6685), .3), ((-73.9857, 40.7484), .05), ((-118.2545, 34.0512), .05)]
# What is inside three zoos and an aquarium. Checked against each outline on the map, and small enough to keep the ones across the street.
ZOOS = [((-122.5017, 37.7333), .19), ((-122.3515, 47.6680), .25), ((-73.9721, 40.7672), .05), ((-73.9759, 40.5742), .1)]
# Downstairs at the United Nations, past its security check.
GUARDED = [((-73.9676, 40.7503), .04)]
def gated(at): return any(km(at, middle) < reach for middle, reach in AIRPORTS + ZOOS + GUARDED)

def core(name):
    """What is left of a name without its accents, marks and words such as cafe, so that two ways of writing it are one."""
    letters = "".join(c for c in unicodedata.normalize("NFKD", name.lower()) if not unicodedata.combining(c))
    return " ".join(w for w in re.sub(r"[^a-z0-9 ]", "", letters).split() if w not in ("the", "coffee", "cafe", "co", "company", "roasters", "irish", "pub", "bar")) or letters
def once(places):
    """One entry for a place that is on the map twice: the one that says more."""
    kept = collections.defaultdict(list)
    for p in sorted(places, key=lambda p: ("hours" not in p, -len(p), p["id"])):
        same = kept[core(p["name"])]
        if not any(km(p["at"], q["at"]) < .08 and (p["kind"] == q["kind"] or p.get("hours") == q.get("hours")) for q in same): same.append(p)
    return [p for some in kept.values() for p in some]
assert core("Caf\u00e9 Patoro") == core("Cafe Patoro") and core("Books N\u2019 Cup Cafe") == core("Books n' cup") and core("The Bar") != core("Cafe")

def build(slug, name, zone, ids):
    out, areas, calls, said = [], {}, {}, {}
    raw = fetch(slug, ids)
    spots = [(c["lon"], c["lat"]) for e in raw if not e["tags"].get("place") for c in [e.get("center", e)]]
    # New York has two Chelseas. The one with more around it is the one people mean.
    around = lambda at: sum(km(at, s) < 1.5 for s in spots)
    for e in raw:
        t = e["tags"]
        if not t.get("place") or t["name"] in SKIP or "Historic District" in t["name"]: continue
        t = t | {"name": RENAME.get(t["name"], t["name"])}
        at = [round(e["lon"], 4), round(e["lat"], 4)]
        if t["name"] not in areas or around(at) > around(areas[t["name"]]): areas[t["name"]] = at; calls[t["name"]] = t
    for n, at in MORE.get(slug, {}).items(): areas[n] = at; calls[n] = {"name": n}
    calls = {n: also(t, areas) for n, t in calls.items()}
    if slug == "seattle": calls["Uptown"].append("Lower Queen Anne")
    for e in raw:
        t = e["tags"]; label = t.get("name"); c = e.get("center", e); pid = e["type"][0] + str(e["id"])
        if t.get("place") or not label or CHAIN.search(f"{label}\n{t.get('brand', '')}".replace("\u2019", "'")) or "brand:wikidata" in t or pid in LEFT_OUT: continue
        kind = REALLY.get(pid) or kind_of(t)
        if kind in (None, "chess") or not earns(t, kind) or gated((c["lon"], c["lat"])): continue
        said[pid] = t
        p = {"id": pid, "name": SPELL.get(label, label), "kind": kind, "at": [round(c["lon"], 5), round(c["lat"], 5)]}
        site = (t.get("website") or t.get("contact:website") or "").split(";")[0].strip()
        if re.match(r"https?://", site) and p["id"] not in BLOCKED: p["site"] = site
        if kind == "cafe" and t.get("opening_hours:cafe"): t = t | {"opening_hours": t["opening_hours:cafe"]}   # the rest is a laundry's
        if t.get("opening_hours") and not slip(t["opening_hours"], kind) and pid not in WRONG_HOURS: p |= {"hours": plain(t["opening_hours"]), **age(e)}
        if "hours" in p and (off := closes(t["opening_hours"])): p["off"] = off
        if street := " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x and ";" not in x) if t.get("addr:street") else "": p["street"] = street
        if kind in ("museum", "gallery") and t.get("fee") in ("yes", "no"): p["fee"] = t["fee"]
        if t.get("outdoor_seating", "no") != "no": p["out"] = 1
        if t.get("internet_access") in ("wlan", "yes", "wifi"): p["wifi"] = 1
        p |= details(t, kind)
        p = {k: v for k, v in (p | FIX.get(pid, {})).items() if v is not None}
        if has := [x for x in THINGS.get(p["id"], []) if (p["kind"], x) not in ODD][:8]: p["has"] = has
        out.append(p)
    out = once(out) + chess(raw)
    for p in out: p |= told(said.get(p["id"], {}), p)   # after one of two entries for a place is chosen, so that these change no choice
    post = {e["type"][0] + str(e["id"]): e["tags"].get("addr:postcode") for e in raw} if slug == "nyc" else {}
    for p in out:
        far, near = nearest(slug, p["at"], areas)
        if near in ("Ridgewood", "Bushwick"): near = {"11385": "Ridgewood", "11237": "Bushwick"}.get(post.get(p["id"]), near)   # the line between them is also the one between Queens and Brooklyn
        if far < (3 if slug == "la" else 1.6): p["area"] = near   # Los Angeles has fewer names on the map, farther apart
        # A library is named after its neighborhood more often than after anybody.
        if p["kind"] == "library" and (own := [a for a in areas if a not in MORE.get(slug, {}) and re.search(rf"\b{re.escape(a)}\b", p["name"]) and km(p["at"], areas[a]) < 2.5]) and not any(p.get("area", "").startswith(a) for a in own): p["area"] = max(own, key=len)
    assert len(out) > 100 and len({p["id"] for p in out}) == len(out), (slug, len(out))
    f = ROOT / f"static/places/{slug}.json"; f.parent.mkdir(exist_ok=True)
    n, was = collections.Counter(p["kind"] for p in out), collections.Counter(p["kind"] for p in json.loads(f.read_text())["places"]) if f.exists() else {}
    for k, before in was.items():
        if abs(n[k] - before) > max(3, before * .05): raise SystemExit(f"{slug}: {before} of {k} became {n[k]}. Look at why, then delete {f} to go on.")
    where = boroughs(slug, raw, areas) if slug == "nyc" else {a: "Cambridge" for a in CAMBRIDGE & set(areas)} if slug == "boston" else {}
    taken = {x.lower() for n in areas for x in (n, *calls[n])}   # a neighborhood of the same name comes first
    marks = [[n, x, y, "", [a for a in others if a.lower() not in taken], nearest(slug, (x, y), areas)[1]] for n, x, y, others in MARKS.get(slug, []) if n.lower() not in taken]
    f.write_text(json.dumps({"areas": [[n, *a, *([where.get(n, "")] if where or calls[n] else []), *([calls[n]] if calls[n] else [])] for n, a in sorted(areas.items())], "marks": marks, "places": sorted(out, key=lambda p: p["name"].lower())}, ensure_ascii=False, separators=(",", ":")))
    around_here(slug, ids, out, raw)
    xs, ys = sorted(p["at"][0] for p in out), sorted(p["at"][1] for p in out); k = len(out) // 100   # the frame ignores the farthest 1% on each side
    print(f"{slug:8} {len(out):5} places {dict(n)} | {len(areas)} areas, {sum('area' in p for p in out) / len(out):.0%} placed | hours {sum('hours' in p for p in out) / len(out):.0%} | {f.stat().st_size // 1024} KB")
    asof = json.loads((ROOT / f"data/osm/{slug}.json").read_text())["osm3s"]["timestamp_osm_base"][:10]   # the day the map answered, as the answer itself says, so that the site can say how old its copy is
    return {"slug": slug, "name": name, "zone": zone, "frame": [[xs[k], ys[k]], [xs[-1 - k], ys[-1 - k]]], "places": len(out), "asof": asof}

assert earns({"name": "Head Hi"}, "cafe") and earns({"name": "Poets House"}, "library") and earns({"name": "Bagel Pub", "indoor_seating": "yes"}, "cafe")
assert earns({"name": "Rudy's", "opening_hours": "10:00-04:00"}, "bar") and not earns({"name": "Rudy's"}, "bar") and not earns({"name": "Guitar Center", "opening_hours": "10:00-20:00"}, "music") and not earns({"name": "Brooklyn Children's Museum", "opening_hours": "10:00-17:00"}, "museum")
assert gated((-73.7815, 40.6445)) and not gated((-73.9235, 40.7157))
assert gated((-73.97587, 40.57425)) and not gated((-73.97268, 40.57581)) and gated((-122.49991, 37.73314)) and gated((-122.34961, 47.66929)) and not gated((-122.50294, 37.73569)) and not gated((-122.35219, 47.66487))
assert not earns({"name": "10 Below Ice Cream"}, "cafe") and not earns({"name": "Law Library"}, "library") and not earns({"name": "Tea Makers", "takeaway": "only"}, "cafe")
cities = [build(s, *CITIES[s]) for s in (sys.argv[1:] or CITIES)]
# Building one city leaves the others as they are.
listed = ROOT / "src/lib/cities.json"; known = {c["slug"]: c for c in [*json.loads(listed.read_text()), *cities]}
cities = [known[s] for s in CITIES if s in known]
listed.write_text(json.dumps(cities, ensure_ascii=False, indent="\t") + "\n")
