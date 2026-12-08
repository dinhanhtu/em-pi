#!/bin/sh
# Runs one omp prompt in the routine's single session. The first call forks the main project session (the one named in
# .em/main-session), so the routine starts with its context and its pinned account; every later call resumes the fork. The live
# main session is never written to: two omp processes appending to one session file would damage it.
# With the option agent=agy it runs agy instead: agy picks its own conversation id, so the first call keeps it in
# .em/agy-conversation-<session> and every later call resumes it (it starts from the repo and AGENTS.md, not the main session).
# usage: sh .em/agent.sh "prompt"   (env from em: EM_STEP_SESSION, EM_OPT_AGENT, EM_OPT_MODEL, EM_OPT_AGY_MODEL, EM_OPT_CLAUDE_MODEL)
set -eu
# The dashboard service and the timer have no ~/.local/bin and ~/.npm-packages/bin on PATH, where agy and claude live.
PATH="$HOME/.local/bin:$HOME/.npm-packages/bin:$PATH"
id="${EM_STEP_SESSION:?no session id: the routine needs session: project}"
# omp logs its own usage; agy and claude do not, so each call adds one line (tokens, dollars) the dashboard sums into the run's History.
ledger="${EM_AGENT_USAGE:-$HOME/.cache/em-pi/agent-usage.jsonl}"
note() { mkdir -p "$(dirname "$ledger")"; printf '%s' "$2" | jq -c --arg s "$id" --arg a "$1" --argjson at "$(($(date +%s) * 1000))" "$3" >> "$ledger" || true; }
if [ "${EM_OPT_AGENT:-omp}" = claude ]; then
  # Claude Code: the engine's session id is a UUID, so the first call names it and later ones resume it.
  flag="--session-id"
  [ -e ".em/claude-started-$id" ] && flag="--resume"
  out="$(claude -p "$1" "$flag" "$id" --model "${EM_OPT_CLAUDE_MODEL:-sonnet}" --dangerously-skip-permissions --output-format json)"
  : > ".em/claude-started-$id"
  note claude "$out" '{at: $at, session: $s, agent: $a, input: (.usage.input_tokens // 0), output: (.usage.output_tokens // 0), cache: ((.usage.cache_read_input_tokens // 0) + (.usage.cache_creation_input_tokens // 0)), cost: (.total_cost_usd // 0)}'
  printf '%s' "$out" | jq -r '.result // empty'
  [ "$(printf '%s' "$out" | jq -r '.is_error')" = false ]
  exit
fi
if [ "${EM_OPT_AGENT:-omp}" = agy ]; then
  prompt="$1"
  map=".em/agy-conversation-$id"
  if [ -s "$map" ]; then set -- --conversation "$(cat "$map")"; else set --; prompt="You work in this repository. Read AGENTS.md first and follow it. $prompt"; fi
  out="$(agy -p "$prompt" --model "${EM_OPT_AGY_MODEL:-gemini-4-hydrogen-high}" --output-format json "$@")"
  printf '%s' "$out" | jq -r '.conversation_id // empty' | sed '/^$/d' > "$map.new" && [ -s "$map.new" ] && mv "$map.new" "$map"
  note agy "$out" '{at: $at, session: $s, conversation: (.conversation_id // null), agent: $a, input: (.usage.input_tokens // 0), output: ((.usage.output_tokens // 0) + (.usage.thinking_tokens // 0)), cache: (.usage.cache_read_tokens // 0), cost: 0}'
  printf '%s' "$out" | jq -r '.response // empty'
  [ "$(printf '%s' "$out" | jq -r '.status')" = SUCCESS ]
  exit
fi
main="$(tr -d ' \n' < .em/main-session)"
dir="${PI_CODING_AGENT_DIR:-$HOME/.omp/agent}/sessions"
# The file is the truth, not em's "initialized" flag: a first step that failed before omp wrote anything leaves the flag set.
if [ -n "$(find "$dir" -name "*_${id}.jsonl" -print -quit 2>/dev/null)" ]; then
  exec omp --resume "$id" --model "$EM_OPT_MODEL" --config .em/omp-compact.yml -p "$1"
fi
exec omp --fork "$main" --session-id "$id" --model "$EM_OPT_MODEL" --config .em/omp-compact.yml -p "$1"
