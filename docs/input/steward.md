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

Voice: the browser's `speechSynthesis` (in the Android app, `TextToSpeech`) reads each report aloud (on by default, "Speak updates" in Settings turns it off).
It picks the best installed voice for the language, reads at 1.3x unless *Speed* says otherwise, and *Voice* in Settings lets a person choose one.
When the host has a Piper voice, that natural voice is the "Best available" one and every reading uses it; a device voice can still be picked in *Voice*, and a failed request, a slow host or a browser that refuses unasked sound falls back to the device voice for that piece.
Vietnamese text is read by VieNeu instead (the Rust build, `github.com/vuisme/VieNeu-TTS-Rust`): a text with a letter only Vietnamese writes (đ, ă, ơ, ư, a tone mark under or over a vowel) goes to it, anything else to Piper, and Vietnamese typed with no accents is read as English. Unzip the release so the program is `~/.config/em-pi/vieneu/vieneu` with its `models/` beside it (or set `EM_PI_VIENEU`); the service starts it on the first Vietnamese piece on `127.0.0.1:8891` (`EM_PI_VIENEU_PORT`), uses the `hai_dang` voice (`EM_PI_VIENEU_VOICE`), and it frees its memory after a minute of quiet. A host with only one of the two voices reads the other language with the device voice.
Install the English one once: download `en_US-lessac-high.onnx` and `.onnx.json` from `huggingface.co/rhasspy/piper-voices` (`en/en_US/lessac/high/`) into `~/.config/em-pi/voices/` (or set `EM_PI_TTS_MODEL`) with the `piper` program on the service's PATH (`EM_PI_PIPER` names it); clips are cached in `~/.cache/em-pi/tts` (300 kept).
Every message in a pane has a *Speak* button that reads its words (code is named, not spelled out).
Opening a pane that needs you (its status is *needs you* at that moment) also reads the agent's last message once (*Read a needs-you pane when opened* in Settings turns it off); a pane that is working or idle, one that starts needing you while it is open, and one opened from a search result are not read.
While a pane stays open each new agent message is read in turn (*Read new messages in an open pane*, off by default because it talks a lot; at most the newest three after a silence, and only while the page is visible).
There is no microphone button: the keyboard's own microphone fills the box. Server-side whisper was rejected in row L
(about 5 cores and 500 MB per clip). A browser with no speech voice shows a note instead of a button that does nothing;
whether the Android WebView has one is not known.

## Rules

- Read-only: the model runs with no tools and nothing is typed into the pane. "Tell it: ..." is advice only.
- One report at a time per pane, 4 at once, kept 15 minutes, 90 s limit per call.
- Model: per device, suggested `alibaba-token-plan/qwen3.6-flash` (the `tiny` role: about 3 s a call, no Anthropic quota).
  Empty means omp's default model.
- A standing "what every report should cover" line is sent with each request.

## One steward for all panes (the desk)

Asked for after the per-pane band: the person wants a manager across panes, not one pane at a time.
The pane list shows a desk above the cards:

- Model-free, always right: "1 needs you · 3 working · 2 idle", the panes that wait with what each asks (a tap opens
  the pane), and a note when a context is nearly full or commits are not pushed. The speaker reads the same facts with no model.
- One report across the panes, or a typed or spoken question ("which first?", "check the koufu panes"), written by the
  same cheap model from the pane list the dashboard already reads. A waiting pane adds the last lines of its screen. At most 16
  panes go in, those that need the person first.
- Same rules: read-only, one job at a time (`POST /api/steward`, polled on `GET /api/steward/:id`), the model, focus and voice
  choices shared with the per-pane steward.
- Voice and "Report when a pane needs me" watch the list while it is open: a pane that starts waiting is said aloud.

## The desk as a manager (transcripts, forwarding, notifications)

Asked for next: the steward should talk to the agents for the person, and report back.

- **Answers from transcripts.** A question that names a pane or a project ("what is koufu fixing?") adds that pane's recent
  conversation (the last ~4000 characters of the session, as for the per-pane steward) to the prompt, for up to 3 panes. A named
  project with no open pane is answered read-only from its newest saved session, or the answer says none was found.
  Opening a pane for it would start an agent, so that stays a tap.
- **Forwarding, confirm-then-send.** "Tell koufu to push" makes the model end its answer with `SEND <pane number>: <message>`.
  The phone shows a card with Send and Dismiss; Send goes through `POST /api/panes/:id/reply`, with its guards for
  approval dialogs and menus. Only panes the person's own words name can get a message, so a model that wanders, or a pane's
  text that tells it to, cannot aim one at another agent. Weighed and rejected: sending without the tap (a wrong guess types into a
  running agent; nothing takes it back) as the default.
- **Direct "tell", no model** (`mobile/tell.ts`, `POST /api/tell`). Text that opens "tell|ask|have <pane> (to|that|about) ..." is matched
  to an agent pane by its name or folder (longest match first; "koufu" fits two panes: refused, ask which) and the person's words
  after the connector are passed on unchanged: instant and free. It is tried first by the desk and by a pane's message box
  (where the command goes to the other pane, never the current one), and typed in omp (`extensions/em-tell.ts`, the `input` event)
  or claude (a `UserPromptSubmit` hook running `scripts/em-tell.ts`); agy has no hook, so `AGENTS.project.md` tells it to run that
  script. One server-side switch, "Send commands without asking" (Steward settings, off by default, `GET`/`POST /api/tell`
  `{direct}`): off, each surface asks in its own way (a Send card, a Yes/No box, omp's Forward / Run here / Cancel, claude asking in
  chat); on, a matched command goes straight to its pane. Rex panes count like tmux ones. A project folder named in full
  (no one-word shortcut: it starts a process) with no agent in it makes `kind: "start"` (`mobile/tell-start.ts`): once confirmed, or
  at once with the switch on, `omp` is started in a new window there, and the message is typed when its screen has stopped
  changing (30 s at most; if it never settles nothing is typed and the answer says so). Anything not matched still goes to the
  model steward.
- **Notifications in the steward's words** (opt-in, Settings, kept on the server, so it works with the app closed). A finish or
  a question push is rewritten into one or two sentences by the same cheap model. It is held for the call (3 to 6 s), and goes out
  plain after 9 s or on any failure, so nothing is lost; approvals go out at once, with their buttons. One delayed push rather
  than a plain one followed by a better one: two pushes would double the alert log and the noise.
- **Spoken alerts** (on by default, per device: *Read needs-you alerts aloud* in the desk Settings turns them off). While the app is open, on any view, each
  needs-you announcement (a question or an approval; a finish or idle is not read, it was too often) is read with the browser's Web Speech voice (`speechSynthesis`; in the Android app the `EmPiSpeech` bridge to `TextToSpeech`; no new
  library). The words are the notification's title and body, so with *Notify in plain words* on it is the steward's sentence. The
  page takes them from `GET /api/events`, the stream the Android app already uses for its notifications, so it needs no push
  permission and honours snooze. Chrome refuses speech before the page has been tapped: switching the setting on is a tap and
  says "Alerts will be read aloud", and after a reload a refused line is said on the next tap (a note says so). It replaces the
  "X needs you" voice line of *Speak updates*, which would say the same twice. Weighed and rejected: speaking from the service
  worker (it has no speech API) and a bundled WASM voice (megabytes for a voice the device already has). A server-side voice was first
  rejected as a new dependency, then built because the device voices were not natural enough: it is Piper, a program the host already has, one
  endpoint (`POST /api/tts`) and a voice file, with the device voice as the fallback, so nothing new is bundled.

A question that names a project with no agent open adds an *Open <project>* card beside the Send cards: a tap opens the project
and starts omp as the project list does, then goes to the new pane. The project is the folder the question named, never the model's
choice, and nothing opens without the tap.

Not built: sending without the tap, and speech when the page is closed (a browser
cannot speak without a page; the push notification is what reaches you then).
