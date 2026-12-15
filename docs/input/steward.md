# A steward above the transcript

Backlog row MH in `mobile-next-features.md`.

## Need

Reading a pane meant scrolling for the status, the newest suggestion, the context fill and the model.
The person also wanted to type or speak what to check, hear the report, and pick the model for the role.

## Options weighed

| Option | For | Against |
| --- | --- | --- |
| Model-free band only | Instant, free, always right | Cannot summarise what the agent asked or answer a question |
| Model only | Reads like a person | Slow, costs a call, can be wrong about numbers |
| **Band for the facts, model for the words (built)** | The numbers never wait for a model; the model is asked only on request or when a run ends | Two parts to keep in step |

Voice: the browser's `speechSynthesis` and `SpeechRecognition`. Server-side whisper was rejected in row L
(about 5 cores and 500 MB per clip). The mic hides where the browser has no recognition; the keyboard's
microphone still fills the box. Whether the Android WebView has either is not known.

## Rules

- Read-only: the model runs with no tools and nothing is typed into the pane. "Tell it: ..." is advice only.
- One report at a time per pane, 4 at once, kept 15 minutes, 90 s limit per call.
- Model: per device, suggested `alibaba-token-plan/qwen3.6-flash` (the `tiny` role: about 3 s a call, no Anthropic quota).
  Empty means omp's default model.
- A standing "what every report should cover" line is sent with each request.
