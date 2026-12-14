#!/bin/sh
# Runs one agent prompt in the session of the current pass (the routine has `session: run`: every step of a pass shares one session, the
# next pass starts a new one). The tasks do not need each other's context, so a pass starts empty with a short handoff (recent commits,
# files still uncommitted, the last report) instead of carrying or compacting a long conversation. omp also loads no skills: the list alone
# was about 12k tokens on every turn. With the option agent=agy it runs agy: it picks its own conversation id, so the first call keeps it in
# .em/agy-conversation-<session> and later calls of the pass resume it. With agent=claude the context is bounded the same way
# (Claude Code compacts at 100k, the smallest it allows; omp's 80k config has no claude equivalent). agy manages its own context.
# usage: sh .em/agent.sh "prompt"   (env from em: EM_STEP_SESSION, EM_OPT_AGENT, EM_OPT_MODEL, EM_OPT_AGY_MODEL, EM_OPT_CLAUDE_MODEL)
set -eu
# The dashboard service and the timer have no ~/.local/bin and ~/.npm-packages/bin on PATH, where agy and claude live.
PATH="$HOME/.local/bin:$HOME/.npm-packages/bin:$PATH"
id="${EM_STEP_SESSION:?no session id: the routine needs session: run}"
# omp logs its own usage; agy and claude do not, so each call adds one line (tokens, dollars) the dashboard sums into the run's History.
ledger="${EM_AGENT_USAGE:-$HOME/.cache/em-pi/agent-usage.jsonl}"
note() { mkdir -p "$(dirname "$ledger")"; printf '%s' "$2" | jq -c --arg s "$id" --arg a "$1" --argjson at "$(($(date +%s) * 1000))" "$3" >> "$ledger" || true; }
if [ "${EM_OPT_AGENT:-omp}" = claude ]; then
  # Claude Code: the engine's session id is a UUID, so the first call names it and later ones resume it.
  flag="--session-id"
  [ -e ".em/claude-started-$id" ] && flag="--resume"
  out="$(claude -p "$1" "$flag" "$id" --model "${EM_OPT_CLAUDE_MODEL:-sonnet}" --autocompact 100k --dangerously-skip-permissions --output-format json)"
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
dir="${PI_CODING_AGENT_DIR:-$HOME/.omp/agent}/sessions"
# The file is the truth, not em's "exists" flag: a first step that failed before omp wrote anything leaves the flag set.
if [ -n "$(find "$dir" -name "*_${id}.jsonl" -print -quit 2>/dev/null)" ]; then
  exec omp --resume "$id" --model "$EM_OPT_MODEL" --no-skills --config .em/omp-compact.yml -p "$1"
fi
handoff="You start a fresh conversation for this pass: nothing is carried over, so read AGENTS.md first.
Recent commits:
$(git log --oneline -8)
Files uncommitted right now (an unapproved feature of an earlier pass, or another agent's work: leave them alone and do not build on them):
$(git status --short | grep -v ' \.em/last-report' || echo none)
Report of the previous pass (a line starting NOT APPROVED means the person refused that feature):
$(cat .em/last-report.md 2>/dev/null || echo none)
"
exec omp --session-id "$id" --model "$EM_OPT_MODEL" --no-skills --config .em/omp-compact.yml -p "$handoff
$1"
