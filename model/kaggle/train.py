# Kaggle script kernel: fine-tunes SmolLM2-135M to write the steward's decision, then writes its answer for every dev row.
# Input: a dataset holding sft-train.jsonl and sft-dev.jsonl (bun model/data/v1.ts). Output: /kaggle/working/steward, preds.jsonl, log.json.
import glob, json, math, os, random, time

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

BASE = "HuggingFaceTB/SmolLM2-135M"
EPOCHS, LR, WARMUP, TOKENS_PER_BATCH, MAX_LEN, GEN_LEN = 3, 6e-5, 150, 4500, 768, 90
OUT = "/kaggle/working"
random.seed(7); torch.manual_seed(7)


def rows(name):
    path = glob.glob(f"/kaggle/input/**/{name}", recursive=True)[0]
    return [json.loads(l) for l in open(path, encoding="utf-8")]


tok = AutoTokenizer.from_pretrained(BASE)
tok.pad_token = tok.pad_token or tok.eos_token
tok.padding_side = "left"
dev_rows, train_rows = rows("sft-dev.jsonl"), rows("sft-train.jsonl")


def encode(r):
    p = tok(r["prompt"])["input_ids"]
    c = tok(r["completion"])["input_ids"] + [tok.eos_token_id]
    p = p[-(MAX_LEN - len(c)):]  # keep the end of the prompt: the candidates and the marker are what the answer depends on
    return p + c, [-100] * len(p) + c


data = [encode(r) for r in train_rows]
print(f"train {len(data)} rows, mean {sum(len(x[0]) for x in data) / len(data):.0f} tokens, max {max(len(x[0]) for x in data)}")


def batches():
    order = sorted(range(len(data)), key=lambda i: len(data[i][0]) + random.random() * 20)
    out, cur, longest = [], [], 0
    for i in order:
        longest = max(longest, len(data[i][0]))
        if cur and longest * (len(cur) + 1) > TOKENS_PER_BATCH:
            out.append(cur); cur, longest = [], len(data[i][0])
        cur.append(i)
    if cur: out.append(cur)
    random.shuffle(out)
    return out


def pad(ids):
    n = max(len(data[i][0]) for i in ids)
    x = torch.full((len(ids), n), tok.pad_token_id); y = torch.full((len(ids), n), -100); m = torch.zeros((len(ids), n), dtype=torch.long)
    for k, i in enumerate(ids):
        a, b = data[i]
        x[k, :len(a)] = torch.tensor(a); y[k, :len(b)] = torch.tensor(b); m[k, :len(a)] = 1
    return x.cuda(), y.cuda(), m.cuda()


model = AutoModelForCausalLM.from_pretrained(BASE, torch_dtype=torch.float32).cuda()
opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=0.01, betas=(0.9, 0.95))
scaler = torch.amp.GradScaler()
steps = EPOCHS * len(batches())
step, t0, log = 0, time.time(), []
model.train()
for epoch in range(EPOCHS):
    for ids in batches():
        lr = LR * min(1, (step + 1) / WARMUP) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for g in opt.param_groups: g["lr"] = lr
        x, y, m = pad(ids)
        with torch.autocast("cuda", dtype=torch.float16):
            loss = model(input_ids=x, attention_mask=m, labels=y).loss
        scaler.scale(loss).backward()
        scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        scaler.step(opt); scaler.update(); opt.zero_grad(set_to_none=True)
        step += 1
        if step % 50 == 0:
            log.append({"step": step, "loss": loss.item(), "s": round(time.time() - t0)})
            print(log[-1], flush=True)

model.eval(); model.half()
preds, exact = [], 0
dev_rows.sort(key=lambda r: len(r["prompt"]))
for i in range(0, len(dev_rows), 24):
    chunk = dev_rows[i:i + 24]
    enc = tok([r["prompt"] for r in chunk], return_tensors="pt", padding=True, truncation=True, max_length=MAX_LEN).to("cuda")
    with torch.no_grad():
        out = model.generate(**enc, max_new_tokens=GEN_LEN, do_sample=False, pad_token_id=tok.pad_token_id)
    for r, o in zip(chunk, out):
        text = tok.decode(o[enc["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        exact += text == r["completion"]
        preds.append({"id": r["id"], "completion": text})
print(f"dev string-exact {exact}/{len(dev_rows)}")
with open(f"{OUT}/preds.jsonl", "w", encoding="utf-8") as f:
    f.writelines(json.dumps(p, ensure_ascii=False) + "\n" for p in preds)
json.dump({"log": log, "dev_string_exact": exact, "dev": len(dev_rows), "base": BASE}, open(f"{OUT}/log.json", "w"))
model.save_pretrained(f"{OUT}/steward"); tok.save_pretrained(f"{OUT}/steward")
