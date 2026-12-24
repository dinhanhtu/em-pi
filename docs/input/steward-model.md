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

## Open decisions (defaults chosen)

- Where the model code lives: `model/` in em-pi, with the trained file kept out of git. Default.
- Whether the phone runs it on-device or calls the PC. Default: calls the PC, on-device later.
- Whether it also routes the `em` CLI (100 commands) from the start. Default: em-pi first, em in phase 2 of the catalog.
