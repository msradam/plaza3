"""The small word model the browser runs: which of the eight moods a sentence leans to. It is the word-count bar from baseline.py, cut down to fit a phone.
Usage: uv run --with scikit-learn python words.py SCORED.jsonl OUT.json [WORDS]   writes src/lib/words.json, and OUT.json for evaluate.py
A sentence's score is the average plus the weights of its known words and pairs, over the square root of how many it has. mood.ts does the same sum."""
import json, math, pathlib, sys
import numpy as np
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import Ridge
from sklearn.preprocessing import normalize
from baseline import KEYS, part, text, goal

most = int((sys.argv[3:] or ["3000"])[0]); X = goal("train"); base = X.mean(0)
def fit(vocab=None):
    vec = CountVectorizer(ngram_range=(1, 2), binary=True, min_df=1 if vocab else 5, vocabulary=vocab, strip_accents="unicode")
    A, V = normalize(vec.fit_transform(text("train"))), normalize(vec.transform(text("val")))
    m = min((Ridge(alpha=a, fit_intercept=False).fit(A, X - base) for a in (.3, 1, 3, 10)), key=lambda m: np.mean((m.predict(V) + base - goal("val")) ** 2))
    return vec, m
vec, m = fit()
names = vec.get_feature_names_out(); use = np.abs(m.coef_).max(0) * np.sqrt(np.asarray(vec.transform(text("train")).sum(0)).ravel())   # strong and common enough to matter
vec, m = fit(sorted(names[np.argsort(-use)[:most]])); names = vec.get_feature_names_out()
W = np.rint(m.coef_.T * 100).astype(int)
def logit(k):
    p = np.clip(normalize(vec.transform(text(k))) @ (W / 100) + base, .01, .99); return {r["id"]: z for r, z in zip(part[k], np.log(p / (1 - p)).tolist())}
json.dump({"keys": KEYS, **{k: logit(k) for k in ("val", "test", "mined")}}, open(sys.argv[2], "w"))
out = pathlib.Path(__file__).parent.parent / "src/lib/words.json"
out.write_text(json.dumps({"keys": KEYS, "spread": [round(s, 3) for s in X.std(0).tolist()], "words": {n: w for n, w in zip(names, W.tolist()) if any(w)}}, ensure_ascii=False, separators=(",", ":")))
print(len(names), "words and pairs,", out.stat().st_size // 1024, "KB")
