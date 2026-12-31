"""Words the word model never learned, each read as the nearest word it did learn. Writes src/lib/neighbors.json: {"near": {"serene": "peaceful", ...}}.
Usage: uv run --offline --with scikit-learn python neighbors.py SCORED.jsonl REVIEWS.jsonl [REVIEWS.jsonl ...]
REVIEWS are nyc_reviews.jsonl and the reviews-CITY.jsonl of the other cities. Leave out reviews-nyc.jsonl: its places cannot be told from the ones held out for testing.

What it measures. Two words are near when the same words stand within two words of them in the reviews. Each word gets one number for each of the 5,000
commonest words: how much more often that word stands beside it than chance would have it (positive pointwise mutual information). Nearness is the cosine
of two such rows. That is "used in the same spots of a sentence", which is close to "means the same" and is not it: opposites are used alike. So nothing
is kept on nearness alone.

The rule, with no word chosen by hand:
1. A word is a candidate when it is in at least 30 reviews, is not in the list, and is not one of read.ts's filler words or names for a kind of place.
   Names are left out on both sides ("Maria" would be read as "James"): a name is a word that reviews write with a capital more often than not when
   it does not start a sentence.
2. A common word looks nearer to everything than a rare one, only because it was counted more. So a word's row is made from at most N of its
   occurrences, picked at random, where N is the count of the middle candidate.
3. The threshold is found on words whose answer is known. Every listed word is thinned the same way and given its nearest other listed word. They
   "agree" when their weights for the eight moods point the same way (cosine above 0). The bar is how often a word agrees with itself when the model is
   trained on two halves of the places: no neighbor can be asked to do better than that. The threshold is the lowest nearness at which the listed words
   that near to their neighbor meet the bar.
4. The bigger model in words.py (every word in five training reviews or more, before the cut to 3,000) has weights for some candidates. They are weak,
   which is why those words were cut, but when they point away from the neighbor's the pair is dropped.
Words with no neighbor that near are left out. No review text is written, only single words that are each in 30 reviews or more."""
import collections, gzip, json, pathlib, re, sys, unicodedata
import numpy as np, scipy.sparse as sp
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import Ridge
from sklearn.preprocessing import normalize
from baseline import KEYS, part, text, goal
from evaluate import spearman

LIB = pathlib.Path(__file__).parent.parent / "src/lib"; src = (LIB / "read.ts").read_text()
FILLER = set(re.search(r"FILLER = new Set\(\('([^']+)'\)", src).group(1).split()); WHERE = re.compile(re.search(r"const WHERE = /(.+)/;", src).group(1))
MOST = json.loads((LIB / "words.json").read_text()); spread = np.array(MOST["spread"]); assert MOST["keys"] == KEYS
REVIEWS, NEAR, COMMON, SEEDS, STEP, PAIRS = 30, 2, 5000, 5, .01, 100

# The reviews, without the places the model is tested on, as lists of words.
held = {r["g"] for k in ("val", "test", "mined") for r in part[k]}; seen, docs, mid, capital = set(), [], collections.Counter(), collections.Counter()
for f in sys.argv[2:]:
    for l in open(f):
        r = json.loads(l); t = unicodedata.normalize("NFKD", r["text"]).replace("’", "'"); where = r.get("g") or r["p"]
        if where in held or len(t) < 40 or "Translated by Google" in t or hash((where, t)) in seen: continue
        seen.add(hash((where, t))); docs.append(re.findall(r"[a-z]+(?:'[a-z]+)?", t.lower()))
        for m in re.finditer(r"(?<=[a-z,] )([A-Z])?[A-Za-z]+", t): mid[m[0].lower()] += 1; capital[m[0].lower()] += bool(m[1])
inside = collections.Counter(w for d in docs for w in set(d))
vocab = sorted(w for w, c in inside.items() if c >= REVIEWS and re.fullmatch("[a-z]{3,}", w)); at = {w: i for i, w in enumerate(vocab)}
beside = {w: i for i, w in enumerate(sorted(inside, key=lambda w: (-inside[w], w))[:COMMON])}
feels = lambda w: w not in FILLER and not WHERE.match(w) and capital[w] <= mid[w] / 2
listed = [w for w in vocab if w in MOST["words"] and feels(w)]; fresh = [w for w in vocab if w not in MOST["words"] and feels(w)]
L, C = np.array([at[w] for w in listed]), np.array([at[w] for w in fresh])
# Every word of every review in one row, with a gap after each review so that no pair crosses from one to the next.
a = np.array([i for d in docs for i in [at.get(w, -1) for w in d] + [-1] * NEAR], dtype=np.int32)
b = np.array([i for d in docs for i in [beside.get(w, -1) for w in d] + [-1] * NEAR], dtype=np.int32)
times = np.bincount(a[a >= 0], minlength=len(vocab)); N = int(np.median(times[C]))
def counts(keep):
    rows, cols = [], []
    for o in range(1, NEAR + 1):
        for x, y, k in ((a[:-o], b[o:], keep[:-o]), (a[o:], b[:-o], keep[o:])): m = (x >= 0) & (y >= 0) & k; rows.append(x[m]); cols.append(y[m])
    r, c = np.concatenate(rows), np.concatenate(cols); return sp.coo_matrix((np.ones(len(r)), (r, c)), shape=(len(vocab), COMMON)).tocsr()
full = counts(np.ones(len(a), bool)); total, common = full.sum(), np.asarray(full.sum(0)).ravel()
def rows_of(n):
    r = np.asarray(n.sum(1)).ravel(); n = n.tocoo(); v = np.log(n.data * total / (r[n.row] * common[n.col])); m = v > 0
    return normalize(sp.csr_matrix((v[m], (n.row[m], n.col[m])), shape=n.shape))
def thinned(seed):
    keep = np.zeros(len(a), bool); m = a >= 0; keep[m] = np.random.default_rng(seed).random(m.sum()) < N / times[a[m]]; return rows_of(counts(keep))
whole = rows_of(full)[L]

# The bigger model, as words.py fits it before the cut, and the same on each half of the training places.
X = goal("train"); base = X.mean(0)
def fit(rows):
    vec = CountVectorizer(ngram_range=(1, 2), binary=True, min_df=5, strip_accents="unicode")
    A, V = normalize(vec.fit_transform([text("train")[i] for i in rows])), normalize(vec.transform(text("val")))
    m = min((Ridge(alpha=s, fit_intercept=False).fit(A, X[rows] - base) for s in (.3, 1, 3, 10)), key=lambda m: np.mean((m.predict(V) + base - goal("val")) ** 2))
    return dict(zip(vec.get_feature_names_out(), m.coef_.T / spread))
big = fit(list(range(len(X)))); side = {g: i % 2 for i, g in enumerate(sorted({r["g"] for r in part["train"]}))}
one, two = (fit([i for i, r in enumerate(part["train"]) if side[r["g"]] == s]) for s in (0, 1))
twice = [w for w in listed if w in one and w in two]; bar = float(np.mean([one[w] @ two[w] > 0 for w in twice]))

W = np.array([MOST["words"][w] for w in listed]) / spread; sims, same = [], []
for seed in range(SEEDS):
    S = (thinned(seed)[L] @ whole.T).toarray(); np.fill_diagonal(S, -1); nn = S.argmax(1); sims += S.max(1).tolist(); same += ((W * W[nn]).sum(1) > 0).tolist()
sims, same = np.array(sims), np.array(same)
T = next(t for t in np.arange(0, 1, STEP) if (sims >= t).sum() >= PAIRS * SEEDS and same[sims >= t].mean() >= bar)
print(f"{len(docs)} reviews, {len(fresh)} candidates, each row from at most {N} occurrences")
print(f"the bar: {len(twice)} listed words agree with themselves across two halves {bar:.0%} of the time. Any nearest neighbor agrees {same.mean():.0%}, a random listed word about half")
print(f"threshold {T:.2f}: {(sims >= T).sum() // SEEDS} of {len(listed)} thinned listed words are that near to another, and {same[sims >= T].mean():.0%} of those agree")

S = (thinned(0)[C] @ whole.T).toarray(); nn, near = S.argmax(1), S.max(1)
close = [(w, listed[nn[i]], W[nn[i]]) for i, w in enumerate(fresh) if near[i] >= T]
table = {w: n for w, n, v in close if w not in big or big[w] @ v >= 0}
print(f"{len(close)} candidates are that near to a listed word. The bigger model has weights for {sum(w in big for w, _, _ in close)} of them and drops {len(close) - len(table)}")

# What the table does to the browser's sum on reviews no step above saw: the same sum as words.py, with each table word counted as its neighbor.
names = sorted(MOST["words"]); col = {n: i for i, n in enumerate(names)}; M = np.array([MOST["words"][n] for n in names]) / 100
vec = CountVectorizer(ngram_range=(1, 2), binary=True, vocabulary=names, strip_accents="unicode"); words_of = vec.build_analyzer()
def order(k, table):
    B = vec.transform(text(k)).tolil()
    for i, t in enumerate(text(k)):
        for w in set(words_of(t)) & table.keys(): B[i, col[table[w]]] = 1
    p = normalize(B.tocsr()) @ M + base; return np.mean([spearman(p[:, j].tolist(), goal(k)[:, j].tolist()) for j in range(len(KEYS))])
for k in ("val", "test"): print(f"{k}: same order as the labels {order(k, {}):.3f} without the table, {order(k, table):.3f} with it, {sum(bool(set(words_of(t)) & table.keys()) for t in text(k))} of {len(part[k])} reviews have a table word")

out = LIB / "neighbors.json"; out.write_text(json.dumps({"near": dict(sorted(table.items()))}, separators=(",", ":")))   # under one name, or the bundler makes a variable of every word
print(f"{len(table)} words, {out.stat().st_size} bytes, {len(gzip.compress(out.read_bytes(), 9))} compressed. Every {len(table) // 20}th pair:")
print("  " + ", ".join(f"{w} > {n}" for w, n in list(sorted(table.items()))[len(table) // 40::len(table) // 20][:20]))
