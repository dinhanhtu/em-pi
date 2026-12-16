# Voice input for the message box

## Problem
Typing a message to an agent on a phone is slow, and the person often thinks in Vietnamese.

## Goal
A mic button in the composer: speak (English or Vietnamese), the host transcribes it and, for
non-English speech, translates it to English in the same pass, then drops the English text into the
message box to read, edit, and send.

## Scope
- `POST /api/stt` (raw audio body) -> `{ok, text, engine}`; `GET /api/stt` -> which engines are set up.
- Engine: Whisper on the host by default (`whisper-cli` + `ggml-small.bin`, `--translate --language auto`, retried with `--language vi` if letters beyond ASCII remain,
  no cloud, no key). Gemini Flash is an option when `EM_PI_GEMINI_KEY` is set; the choice shows only when
  the host offers both.
- Client: a mic button records with MediaRecorder; the server decodes the clip with ffmpeg to 16 kHz mono
  wav. Audio is used and deleted, never kept.

## Constraints
- Claude has no audio input, so it cannot be the speech-to-text engine (it could only translate text).
- Needs a working ffmpeg; this host has one behind a broken one on PATH, so the engine probes candidates.
- The transcript goes into the box for review (not auto-sent).

## Setup
Model: `curl -L -o ~/.cache/whisper/ggml-small.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin`
