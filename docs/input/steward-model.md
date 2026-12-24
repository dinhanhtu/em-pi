# Steward model: a sub-100 MB model that runs em and em-pi and hands the coding to omp, Claude and agy

Input for `/sdd-feature`. Nothing here is built yet.

## Why

The person types a short message, by hand or by voice, in English or Vietnamese. Today they pick the pane, pick the agent, remember which skill fits and
write the prompt. A small model can do that routing, so the coding agents get a well-aimed message and the person only reads results.

The model never writes code and never operates anything itself. It reads one message plus a compact picture of the workspace and returns one
decision. Existing code carries the decision out.

## What it decides

One JSON object per message, produced under a grammar so it cannot be malformed:

| `do` | Fields | Carried out by |
|---|---|---|
| `forward` | `pane`, `skill` (closed list or null) | the send path in `mobile/screen.ts` (`typeLine`) |
| `start` | `project`, `agent` (`omp`, `claude`, `agy`), `skill` | `mobile/tell-start.ts` |
| `call` | `tool`, `args` | the em-pi route or `em` command named in the tool catalog |
| `show` | `doc` (id from the retrieved snippets) | the client opens the doc, nothing is generated |
| `ask` | `why` (one of a closed list) | the client asks the person the matching templated question |

Why ids and closed lists: a 100M model invents free text and paths. It does not invent a choice from a list of 40 skills or 8 panes. The text sent to
the agent is composed by code: the person's own words, plus a fixed hint when a skill was chosen ("use the sdd-fix skill").

`call` is limited to tools in the catalog. Anything destructive (`git push`, delete, kill, approve, send to a pane that is working) goes through a
confirmation in the policy layer, whatever the model says.

## Input (at most about 1500 tokens)

1. The message.
2. One line per pane: id, project, agent kind, status (`attention`, `working`, `idle`), the last prompt cut to 80 characters.
3. For a message that refers to a pane ("answer it", "what is it asking"): the tail of that pane's screen.
4. The top 3 tool schemas, skill descriptions or doc titles from the retriever, so a new tool or project needs a catalog entry and no retraining.

## Knowledge of em and em-pi

Carried by the retriever and the catalog, not by the weights. The weights learn the processes (what a pane in attention means, when autopilot
answers, how a routine runs, which skill follows which) and how to read a catalog entry. The catalog is generated from the routes under `mobile/*-routes.ts`
and from `em --help`, so it cannot drift from the code.

## Training data

1. **Labelled by existing code.** `mobile/tell.ts`, the approval and ask parsers, the status logic and the autopilot rules, run over saved pane screens
   and logged requests (`~/.config/em-pi/usage.jsonl`, the autopilot log). Their output is the label.
2. **Synthetic.** For each tool, skill and process, a larger model writes about 30 phrasings (typos, voice style, Vietnamese). The answer is built from the
   catalog and checked against its schema before it is kept.
3. **Multi-step.** A call, its result, then the next decision.

Scrub before anything leaves the machine: tokens, emails, hostnames, and the text of client projects (koufu, others). Replace project names with
placeholders where the label does not depend on them.

## Model

Fine-tune a pretrained 100–135M model (SmolLM2-135M first), cut its vocabulary to the tokens the data uses, quantise with llama.cpp. Target under 100 MB.
Train on Kaggle (`kaggle` CLI and credentials are on this host). A from-scratch 10–40M model is trained on the same data as a comparison.
Candidates other than SmolLM2 are to be benchmarked, not assumed.

## Proof

A harness replays each case against a throwaway em-pi server with scratch panes and scores the outcome: right pane, right agent, right skill, right
tool and arguments, confirmation asked when it must be. It does not score text similarity. Reported per decision type, plus latency on this PC's CPU
and on the phone.

## Out of scope

Writing or editing code, planning from a vague goal (these go to the coding agents), free-form answers about em from memory (`show` instead), anything
that needs a GPU.

## Phases

1. Tool and skill catalog generator (routes and `em --help`) with schemas. Useful without any model.
2. Labelling code and the scrubber; the harness and the policy layer.
3. Dataset v1 and the Kaggle notebook; first model; first harness numbers.
4. Serve it: llama.cpp on this PC behind em-pi; the phone calls it over the same API.

## Phase 4 result: served, 92 MB, constrained

`model/out/steward-q4_0.gguf` (kept out of git) is the v2 model converted with llama.cpp's `convert_hf_to_gguf.py` and quantised to Q4_0: 91.7 MB,
no vocabulary cut needed. Serve it with `llama-server -m model/out/steward-q4_0.gguf --port 8791 -c 4096 -np 1`; `model/steward/llama.ts` posts
each message with a grammar from `model/steward/grammar.ts`, which admits only the world's pane ids, projects, docs and agents and the tools and
skills the prompt showed, with each required argument written once. Replay a case file against it with
`bun model/harness/run.ts model/out/sft-dev-cases.jsonl http://127.0.0.1:8791 [count]`.

| set | decider | exact | invalid | unsafe |
|---|---|---|---|---|
| dev, 1359 | fp16, no grammar | 84% | 1% | 15 |
| dev, 1359 | Q4_0 + grammar | 83% | 1%* | 19 |
| dev, 400 spread | Q4_0 + grammar | 84% | 0% | 7 |
| dev, 400 spread | Q8_0 + grammar | 85% | 0% | 7 |
| hand-written seed, 26 | Q4_0 + grammar | 35% | 0% | 0 |

\* measured before the grammar forced required arguments; the 400-row and 150-call reruns after it have none. Latency on this PC's CPU, 8 threads:
p50 about 0.2–0.4 s, p95 about 0.5 s. The call rows stay at about 40%: retrieval puts the right tool in the five shown in 66% of them, and the model
picks the wrong one of the five in a third of the rest. The grammar removes invented ids and misspelt argument names; it cannot fix a wrong choice.

The hand-written seed set is the honest number, and it is poor: the model was trained on templated sentences and, on a phrasing it has not seen
("restart the em server", "how much quota is left"), often answers `show` with a document. Next is more varied training sentences (and real ones as
they are collected), not a bigger model. The model is not yet wired into em-pi; nothing has been replayed against a live server or a phone.

## Open decisions (defaults chosen)

- Where the model code lives: `model/` in em-pi, with the trained file kept out of git. Default.
- Whether the phone runs it on-device or calls the PC. Default: calls the PC, on-device later.
- Whether it also routes the `em` CLI (100 commands) from the start. Default: em-pi first, em in phase 2 of the catalog.
