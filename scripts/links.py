"""Find websites of places that have been taken over or parked, and write their ids to scripts/blocked-links.json.
Usage: python3 -I scripts/links.py [CITY]   (then run scripts/places.py again, which leaves those links out)
A site that does not answer keeps its link. What a page says is only matched against the words below, never acted on."""
import collections, concurrent.futures, html, http.client, ipaddress, json, pathlib, re, socket, ssl, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).parent.parent
SECONDS, AT_ONCE, MOST = 8, 40, 300_000
WORDS = {
    "gambling": re.compile(r"(?i)\b(casinos?|slot ?gacor|slots? online|online slots?|situs|togel|judi|toto ?(slot|macau|4d)|slot ?(88|777|qris|dana)|sportsbook|betting|bookmaker|baccarat|sbobet|pragmatic play|maxwin|rtp live|poker online|sweet bonanza|1xbet|mostbet)\b|казино|娱乐城|博彩|카지노|바카라|คาสิโน|สล็อต|บาคาร่า|nhà cái"),
    "adult": re.compile(r"(?i)\b(porn\w*|xxx|escorts?|sex (cam|video|toy|dating)s?|hentai|onlyfans|camgirls?)\b"),
    "pharmacy": re.compile(r"(?i)\b(viagra|cialis|sildenafil|tadalafil|ivermectin|online pharmacy|buy .{0,20}without (a )?prescription)\b"),
    "for sale or parked": re.compile(r"(?i)domain (name )?(is |may be |might be )?(for sale|available|parked|expired)|buy this domain|this domain|domain parking|parked (free|domain)|hugedomains|sedo\b|dan\.com|afternic|is for sale"),
}
PARKING = re.compile(r"(?i)(^|\.)(hugedomains|sedo|sedoparking|dan|afternic|parkingcrew|bodis|above|undeveloped|domainmarket|buydomains|atom|namecheap|godaddy)\.com$")
# Places often keep a page on one of these, so a redirect there is no sign of a takeover.
HOSTS = re.compile(r"(?i)(^|\.)(facebook|instagram|linktr|square|squareup|toasttab|google|yelp|shopify|myshopify|wixsite|wordpress|bookshop|doordash|ubereats|order|clover|squarespace|resy|opentable|tiktok|bentobox|getbento|nypl|bklynlibrary|queenslibrary|bookmanager)\.(com|org|ee|site|online|app|net)$")
# No path here checks certificates: an old certificate is no takeover, and nothing secret is sent.
LOOSE = ssl.create_default_context(); LOOSE.check_hostname = False; LOOSE.verify_mode = ssl.CERT_NONE

def base(host):
    parts = host.lower().split(".")
    return ".".join(parts[-3:] if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in ("co", "com", "org", "net") else parts[-2:])
def outside(url):
    """Map data is written by anybody, so a link or redirect into this machine's own network is refused."""
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or u.port not in (None, 80, 443): raise ValueError("not a web address")
    for info in socket.getaddrinfo(u.hostname, 443, type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(info[4][0]).is_global: raise ValueError("not a public address")
class Follow(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        outside(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)
OPENER = urllib.request.build_opener(Follow, urllib.request.HTTPSHandler(context=LOOSE))

def about(page):
    """Only the title and the descriptions."""
    found = re.findall(r"(?is)<title[^>]*>(.{0,500}?)</title", page)[:1]
    for tag in re.findall(r"(?is)<meta\b[^>]{0,2000}>", page):
        if re.search(r"""(?i)\b(name|property)\s*=\s*["']?(og:)?(description|title)\b""", tag):
            found += [a or b for a, b in re.findall(r"""(?is)\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')""", tag)]
    return re.sub(r"\s+", " ", html.unescape(" ".join(found)))[:1000]
# Redirects between two different names that a person has looked at and found to be the same owner.
FINE = {"hnt.fm", "oursisterbookshops.com", "romanandwilliams.com"}
PLAIN = re.compile(r"coffee|cafe|books?|shop|nyc|studios?|house|wellness|tea|the")   # words that say nothing about whose site it is
squeeze = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s).lower())
def judge(name, site, end, text):
    a, b = urllib.parse.urlsplit(site).hostname, urllib.parse.urlsplit(end).hostname
    if PARKING.search(b) and base(a) != base(b): return f"redirects to {b}, which sells or parks domains"
    for why, words in WORDS.items():
        if m := words.search(text): return f"{why}: the title or description says {m[0]!r}"
    if base(a) != base(b) and base(b) not in FINE and not HOSTS.search(b):
        # A renamed site or an ordering service still says the place's name somewhere.
        there, own = squeeze(b + text), PLAIN.sub("", squeeze(base(a).rsplit(".", 1)[0]))[:5]
        if squeeze(name) not in there and (len(own) < 4 or own not in there): return f"unrelated: redirects from {a} to {b}"
def visit(site):
    try:
        outside(site)
        start = time.monotonic()
        with OPENER.open(urllib.request.Request(site, headers={"User-Agent": "Mozilla/5.0 (compatible; link-check/1.0)", "Accept": "text/html"}), timeout=SECONDS) as r:
            page = b""
            while len(page) < MOST and time.monotonic() - start < SECONDS and b"</head" not in page.lower() and (part := r.read1(32_768)): page += part
            return r.url, about(page.decode(r.headers.get_content_charset() or "utf-8", "replace"))
    except (OSError, ValueError, LookupError, http.client.HTTPException) as e: return None, type(e).__name__

assert judge("A Cafe", "https://a-cafe.com", "https://a-cafe.com/", "Situs slot gacor") and judge("A Cafe", "https://a-cafe.com", "https://www.hugedomains.com/x", "")
assert judge("Tea House", "https://teahouse.com", "https://zq9.net/", "Hello") and not judge("Tea House", "https://teahouse.com", "https://teahousenyc.com/", "Tea and betterment")
assert about('<title>A &amp; B</title><meta name="description" content="It\'s tea">') == "A & B It's tea"
assert not judge("A", "https://a.com", "https://a.com/", "Slot car racing and a poker night")

if __name__ == "__main__":
    city = sys.argv[1] if len(sys.argv) > 1 else "nyc"
    began, old = time.monotonic(), ROOT / "scripts/blocked-links.json"
    # The built file no longer has the links blocked last time, so they are remembered beside their reasons and checked again.
    before = json.loads(old.read_text()) if old.exists() else {}
    places = {p["id"]: (p["name"], p["site"]) for p in json.loads((ROOT / f"static/places/{city}.json").read_text())["places"] if p.get("site")}
    for i, was in before.items(): places.setdefault(i, (was["name"], was["site"]))
    # One request to each site, even when several places share it. Branches of a library share theirs.
    sites = {}
    for i, (_, site) in places.items(): sites.setdefault(urllib.parse.urlsplit(site).hostname, []).append(i)
    with concurrent.futures.ThreadPoolExecutor(AT_ONCE) as pool: answers = dict(zip(sites, pool.map(lambda ids: visit(places[ids[0]][1]), sites.values())))
    flagged = {}
    for host, (end, text) in answers.items():
        if end and (why := judge(*places[sites[host][0]], end, text)):
            for i in sites[host]: flagged[i] = {"name": places[i][0], "site": places[i][1], "why": why}
        # Silence clears nobody: a link blocked before stays blocked until its site answers with something better.
        if not end: flagged |= {i: before[i] for i in sites[host] if i in before}
    old.write_text(json.dumps(dict(sorted(flagged.items())), ensure_ascii=False, indent="\t") + "\n")
    print(f"{len(places)} links on {len(sites)} sites, {sum(e is not None for e, _ in answers.values())} answered, {len(flagged)} flagged, {time.monotonic() - began:.0f} s")
    print("no page from:", dict(collections.Counter(t for e, t in answers.values() if e is None)))
    for i, f in sorted(flagged.items(), key=lambda x: x[1]["why"]): print(i, "|", f["name"], "|", f["site"], "|", ascii(f["why"]))
