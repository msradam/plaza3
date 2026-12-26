"""Train or score one student. Usage: python train.py {intern|deberta} SCORED.jsonl OUTDIR EPOCHS [SEED]   (EPOCHS=0 scores the untrained model)"""
import hashlib, json, math, os, pathlib, random, sys, time
import torch, torch.nn.functional as F
from score import RUBRIC

KEYS = list(RUBRIC)
KIND, SRC, OUT, EPOCHS, SEED = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]), int(sys.argv[4]), int((sys.argv[5:] or ["1"])[0])
random.seed(SEED); torch.manual_seed(SEED); OUT.mkdir(parents=True, exist_ok=True)
rows = [json.loads(l) for l in open(SRC)]
def is_val(g): return int(hashlib.sha256(("val" + g).encode()).hexdigest(), 16) % 8 == 0   # whole places again
train = [r for r in rows if r["split"] == "train" and not is_val(r["g"])]
val = [r for r in rows if r["split"] == "train" and is_val(r["g"])]
test = [r for r in rows if r["split"] == "test"]
mined = [r for r in rows if r["split"] == "mined-test"]
assert not {r["g"] for r in train} & {r["g"] for r in val + test + mined}

if KIND == "intern":
    from huggingface_hub import snapshot_download
    path = snapshot_download(os.environ.get("BASE", "internlm/Intern-Decision-0.8B")); sys.path.insert(0, path)
    import inference as I
    be = I.DecisionEngine(path, dtype="float32").backend; net, tok = be.model, be.tokenizer
    AB = [tok.encode(s, add_special_tokens=False)[0] for s in "AB"]                         # A = no, B = yes
    Q = {k: {"type": "noul", "instructions": v["question"]} for k, v in RUBRIC.items()}
    def encode(texts):
        ex = [be.encode({"state": {"review": t}, "questions": Q}) for t in texts]
        ids = [e[1]["input_ids"][0] for e in ex]; n = max(map(len, ids))
        x = torch.stack([F.pad(i, (0, n - len(i)), value=tok.pad_token_id or 0) for i in ids]).cuda()
        m = torch.stack([F.pad(torch.ones(len(i), dtype=torch.long), (0, n - len(i))) for i in ids]).cuda()
        return x, m, torch.stack([e[2] for e in ex]).cuda()
    def logits(texts):                                                                      # one yes-minus-no logit per question
        x, m, pos = encode(texts); h = net.model(input_ids=x, attention_mask=m, use_cache=False).last_hidden_state
        z = net.lm_head(h[torch.arange(len(texts), device=h.device)[:, None], pos])[..., AB].float()
        return z[..., 1] - z[..., 0]
    for n, p in net.named_parameters(): p.requires_grad = "visual" not in n
    net.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})   # slower, but long reviews fit
    LR, BS = 1e-5, 8
else:
    from transformers import AutoModelForSequenceClassification, AutoTokenizer
    name = "microsoft/deberta-v3-base"; tok = AutoTokenizer.from_pretrained(name)
    net = AutoModelForSequenceClassification.from_pretrained(name, num_labels=len(KEYS), dtype=torch.float32).cuda()
    def logits(texts): return net(**tok(texts, padding=True, truncation=True, max_length=384, return_tensors="pt").to("cuda")).logits.float()
    LR, BS = 2e-5, 16

def score(rs):
    net.eval(); out = []
    with torch.no_grad(), torch.autocast("cuda", torch.bfloat16):
        for i in range(0, len(rs), 32): out += logits([r["text"] for r in rs[i:i + 32]]).cpu().tolist()
    return out
def loss_of(z, batch):   # targets are the labelling model's probabilities, so doubt is learned as doubt
    return F.binary_cross_entropy_with_logits(z, torch.tensor([[r["p"][k] for k in KEYS] for r in batch], device=z.device))
def val_loss(): return loss_of(torch.tensor(score(val)), val).item()

best = val_loss(); print(f"{KIND} train {len(train)} val {len(val)} test {len(test)} | untrained val loss {best:.4f}", flush=True)
if EPOCHS:
    ps = [p for p in net.parameters() if p.requires_grad]; opt = torch.optim.AdamW(ps, lr=LR, weight_decay=0.01)
    total = EPOCHS * math.ceil(len(train) / BS); sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / (0.1 * total)) * max(0.0, 1 - s / total))
    best, keep, t0 = math.inf, None, time.time()
    for ep in range(EPOCHS):
        net.train(); random.shuffle(train); tot = 0
        for i in range(0, len(train), BS):
            b = train[i:i + BS]
            for m in (b[j:j + 2] for j in range(0, len(b), 2)):   # two at a time, gradients added up, so a 24 GB card is enough
                with torch.autocast("cuda", torch.bfloat16): z = logits([r["text"] for r in m])
                l = loss_of(z, m) * len(m) / len(b); l.backward(); tot += l.item() * len(b)
            torch.nn.utils.clip_grad_norm_(ps, 1.0); opt.step(); sched.step(); opt.zero_grad()
        v = val_loss(); print(f"epoch {ep + 1} train {tot / len(train):.4f} val {v:.4f} {time.time() - t0:.0f}s", flush=True)
        if v < best: best, keep = v, {k: t.detach().cpu().clone() for k, t in net.state_dict().items()}
    net.load_state_dict(keep); net.save_pretrained(OUT); tok.save_pretrained(OUT)
(OUT / "scores.json").write_text(json.dumps({"keys": KEYS, "val": {r["id"]: z for r, z in zip(val, score(val))}, "test": {r["id"]: z for r, z in zip(test, score(test))},
    "mined": {r["id"]: z for r, z in zip(mined, score(mined))}}))
print("saved", OUT, f"peak memory {torch.cuda.max_memory_allocated() / 2**30:.1f} GB")
