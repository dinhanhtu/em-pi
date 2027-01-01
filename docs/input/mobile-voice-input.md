# Voice input for the message box

## Problem
Typing a message to an agent on a phone is slow, and the person often thinks in Vietnamese.

## Goal
A mic button in the composer: speak (English or Vietnamese), the host transcribes it and drops the text,
in the language spoken, into the message box to read, edit, and send. Whisper and Gemini stay as
alternatives that translate Vietnamese to English.

## Scope
- `POST /api/stt` (raw audio body) -> `{ok, text, engine}`; `GET /api/stt` -> which engines are set up.
- Engine: tinyasr on the host by default (`~/.local/bin/tinyasr-cli` + models in `~/.cache/tinyasr`; tinylid picks English or
  Vietnamese, the text is written as spoken, no translation; no cloud, no key). Whisper is an option
  (`whisper-cli` + `ggml-small.bin`, `--translate --language auto`, retried with `--language vi` if letters beyond ASCII remain).
  Gemini Flash is an option when `EM_PI_GEMINI_KEY` is set. The switch (T / W / G) shows only when the host offers more than one.
- Client: a mic button records with MediaRecorder; the server decodes the clip with ffmpeg to 16 kHz mono
  wav. Audio is used and deleted, never kept.

## Constraints
- Claude has no audio input, so it cannot be the speech-to-text engine (it could only translate text).
- Needs a working ffmpeg; this host has one behind a broken one on PATH, so the engine probes candidates.
- The transcript goes into the box for review (not auto-sent).

## Setup
tinyasr: `sh scripts/tinyasr/build.sh` builds the C wrapper against tinyasr's `libtinyasr.a` and downloads the English and
Vietnamese models (about 75 MB). Overrides: `EM_PI_TINYASR` (binary), `EM_PI_TINYASR_DIR` (models).

Whisper model: `curl -L -o ~/.cache/whisper/ggml-small.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin`
