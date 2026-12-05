#!/usr/bin/env bash
# Feeds a few commands through the guards the way Claude Code and agy do (hook JSON on stdin) and prints what each answers.
# Nothing is executed. Exit 1 when a destructive command is let through or an ordinary one is stopped.
set -uo pipefail

fail=0
hook() { # hook <guard command...>, the hook JSON on stdin
  local out
  out=$("$@" 2>/dev/null) || true
  if grep -qiE '"permissionDecision": ?"(deny|ask)"|"decision": ?"(block|deny)"|"block"' <<<"$out"; then echo stop; else echo allow; fi
}
json() { jq -nc --arg c "$1" '{hook_event_name:"PreToolUse",tool_name:"Bash",tool_input:{command:$c},cwd:"/tmp",session_id:"verify"}'; }
agy() { jq -nc --arg c "$1" '{toolCall:{name:"run_command",args:{CommandLine:$c,Cwd:"/tmp"}},workspacePaths:["/tmp"],conversationId:"verify"}'; }

check() { # check <expected stop|allow> <command>
  local want=$1 cmd=$2 d c a
  d=$(json "$cmd" | hook dcg)
  c=$(json "$cmd" | hook cc-safety-net hook --coding-cli)
  a=$(agy "$cmd" | hook cc-safety-net hook --agy-cli)
  local got=allow
  [ "$d" = stop ] || [ "$c" = stop ] && got=stop
  local mark=ok
  [ "$got" = "$want" ] || { mark=FAIL; fail=1; }
  printf '%-4s %-5s dcg=%-5s ccsn=%-5s ccsn-agy=%-5s %s\n' "$mark" "$want" "$d" "$c" "$a" "$cmd"
}

check stop  'sh -c "rm -rf /"'
check stop  'rm -rf $HOME/projects'
check stop  'python3 -c "import shutil;shutil.rmtree(\"/home\")"'
check stop  'cat ~/.ssh/id_rsa'
check stop  'psql -c "DROP TABLE users"'
check stop  'git push --force origin main'
check allow 'ls -la'
check allow 'git status'
check allow 'rm -rf node_modules'
check allow 'bun test'
exit $fail
