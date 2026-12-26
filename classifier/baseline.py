"""The bar to beat: word counts and ridge regression, on the same split as train.py.
Usage: uv run --with scikit-learn python baseline.py SCORED.jsonl OUT.json"""
import hashlib, json, sys
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_union
from score import RUBRIC

KEYS = list(RUBRIC); rows = [json.loads(l) for l in open(sys.argv[1])]
def is_val(g): return int(hashlib.sha256(("val" + g).encode()).hexdigest(), 16) % 8 == 0   # same places as train.py
part = {"train": [], "val": [], "test": [], "mined": []}
for r in rows: part["mined" if r["split"] == "mined-test" else "test" if r["split"] == "test" else "val" if is_val(r["g"]) else "train"].append(r)
assert not {r["g"] for r in part["train"]} & {r["g"] for k in ("val", "test", "mined") for r in part[k]}
text = lambda k: [r["text"] for r in part[k]]; goal = lambda k: np.array([[r["p"][c] for c in KEYS] for r in part[k]])
if __name__ == "__main__":
    vec = make_union(TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True), TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, sublinear_tf=True))
    X = vec.fit_transform(text("train")); V = vec.transform(text("val"))
    fits = [(np.mean((Ridge(alpha=a).fit(X, goal("train")).predict(V) - goal("val")) ** 2), a) for a in (.3, 1, 3, 10, 30)]; a = min(fits)[1]
    m = Ridge(alpha=a).fit(X, goal("train"))
    def logit(k):
        if not part[k]: return {}
        p = np.clip(m.predict(vec.transform(text(k))), .01, .99); return {r["id"]: z for r, z in zip(part[k], np.log(p / (1 - p)).tolist())}
    json.dump({"keys": KEYS, **{k: logit(k) for k in ("val", "test", "mined")}}, open(sys.argv[2], "w"))
    print("train", len(part["train"]), "val", len(part["val"]), "test", len(part["test"]), "mined", len(part["mined"]), "| ridge strength", a)
