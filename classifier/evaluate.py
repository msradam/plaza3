"""Compare a student's probabilities with the labelling model's, on places neither training nor model selection saw.

This measures agreement with the labelling model, not truth: nobody has labelled these reviews by hand.
Usage: python evaluate.py SCORED.jsonl NAME=scores.json [NAME=scores.json ...]   (no arguments: self-check)
"""
import json, math, sys

def ranks(v):
    o = sorted(range(len(v)), key=v.__getitem__); r = [0.0] * len(v); i = 0
    while i < len(o):
        j = i
        while j + 1 < len(o) and v[o[j + 1]] == v[o[i]]: j += 1
        for x in o[i:j + 1]: r[x] = (i + j) / 2
        i = j + 1
    return r
def spearman(a, b):
    a, b = ranks(a), ranks(b); ma, mb = sum(a) / len(a), sum(b) / len(b)
    d = math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / d if d else 0.0
def mae(a, b): return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

def main(scored, *models):
    rows = [json.loads(l) for l in open(scored)]
    for m in models:
        name, path = m.split("=", 1); s = json.load(open(path))
        for part, what in (("test", "random reviews"), ("mined", "reviews picked by wording")):
            rs = [r for r in rows if str(r["id"]) in s.get(part, {})]
            if not rs: continue
            print(f"\n{name}, {len(rs)} {what}\n{'characteristic':26} average  same order  off by  (always guessing the average)"); o = []
            for j, k in enumerate(s["keys"]):
                t = [r["p"][k] for r in rs]; q = [1 / (1 + math.exp(-s[part][str(r["id"])][j])) for r in rs]; avg = sum(t) / len(t)
                o.append(spearman(q, t)); print(f"{k:26} {avg:7.2f}  {o[-1]:10.2f}  {mae(q, t):6.2f}  ({mae([avg] * len(t), t):.2f})")
            print(f"{'mean':26} {'':7}  {sum(o) / len(o):10.2f}")

if __name__ == "__main__":
    assert spearman([1, 2, 3, 3], [10, 20, 30, 30]) == 1 and spearman([1, 2, 3], [3, 2, 1]) == -1 and mae([0, 1], [1, 1]) == .5
    if sys.argv[1:]: main(*sys.argv[1:])
    else: print("self-check passed")
