import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { type DcgVerdict, decide, isExecTool, parseDcg, runDcg, runDcgChecked } from "../extensions/guard-dcg.ts";
import { splitQuotedHeredocs, withPlainBody, withoutDataHeredocs } from "../extensions/guard-heredoc.ts";
import { homedir } from "node:os";
import { withoutSafeSegments } from "../extensions/guard-segments.ts";

const haveDcg = Bun.which("dcg") !== null;

describe("dcg verdicts", () => {
  test("parseDcg reads a decision and refuses anything else", () => {
    expect(parseDcg('{"decision":"ask","reason":"r","rule_id":"core.git:reset-hard"}')).toEqual({ decision: "ask", reason: "r", rule: "core.git:reset-hard" });
    expect(parseDcg('{"decision":"allow"}')).toEqual({ decision: "allow", reason: "", rule: null });
    for (const bad of ["", "not json", '{"decision":"maybe"}', '{"mode":"deny"}']) expect(parseDcg(bad)).toBeNull();
  });

  test("deny blocks; ask asks a person, or blocks when nobody is there; a dcg that did not answer is an ask, not an allow", () => {
    const deny = { decision: "deny", reason: "wipes root", rule: "core.filesystem:rm-rf-root-home" } as const;
    const ask = { decision: "ask", reason: "drops a table", rule: "database.postgresql:drop-table" } as const;
    expect(decide(deny, "rm -rf /", true).kind).toBe("block");
    expect(decide(ask, "psql", true).kind).toBe("confirm");
    expect(decide(ask, "psql", false).kind).toBe("block");
    expect(decide("failed", "ls", true).kind).toBe("confirm");
    expect(decide("failed", "ls", false).kind).toBe("block");
    expect(decide({ decision: "warn", reason: "careful", rule: null }, "x", true).kind).toBe("notify");
    expect(decide({ decision: "allow", reason: "", rule: null }, "ls", true).kind).toBe("allow");
  });

  test("the command tools of ai-hub and em are checked, whatever their server prefix, and lookalikes are not", () => {
    for (const n of ["ssh_run", "mcp__ai_hub_ssh_run", "mcp__project_hub_container_exec", "mcp__ai_hub_podman_exec", "mcp__ai_hub_tmux_run"]) expect(isExecTool(n)).toBe(true);
    for (const n of ["bash", "mcp__ai_hub_ssh_list_targets", "container_list", "podman_list", "mcp__ai_hub_tmux_send", "ssh_run_extra"]) expect(isExecTool(n)).toBe(false);
  });

  test("a machine without dcg is not blocked: the extension warns once and carries on", async () => {
    expect(await runDcg("ls", "/tmp", "/nonexistent/dcg")).toBe("missing");
    expect(decide("missing", "ls", false).kind).toBe("allow");
  });

  test.skipIf(!haveDcg)("the real dcg: a destructive command is not allowed, an ordinary one is, and quotes in the command do not confuse it", async () => {
    const bad = await runDcg('sh -c "rm -rf /"', "/tmp");
    expect(bad).toMatchObject({ decision: expect.stringMatching(/deny|ask/) });
    expect(await runDcg("ls -la 'a b' \"c\"", "/tmp")).toMatchObject({ decision: "allow" });
  });
});

describe("cc-safety-net's Pi extension loads against our shim", () => {
  const path = `${process.env.HOME}/Develop/guards/cc-safety-net/dist/pi/index.js`;
  test.skipIf(!existsSync(path))("it registers a tool_call handler that blocks a secret read", async () => {
    const handlers: ((e: unknown, c: unknown) => unknown)[] = [];
    const mod = (await import(path)) as { default: (pi: unknown) => void };
    mod.default({ on: (_ev: string, h: (e: unknown, c: unknown) => unknown) => handlers.push(h), registerCommand: () => {}, registerTool: () => {} });
    expect(handlers.length).toBe(1);
    const ctx = { cwd: "/tmp", sessionManager: { getSessionId: () => "t" } };
    const block = await handlers[0]!({ type: "tool_call", toolName: "bash", input: { command: "cat ~/.ssh/id_rsa" } }, ctx);
    expect(block).toMatchObject({ block: true });
    expect(await handlers[0]!({ type: "tool_call", toolName: "bash", input: { command: "ls -la" } }, ctx)).toBeUndefined();
  });
});

describe("removing files inside the working folder", () => {
  const { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync } = require("node:fs") as typeof import("node:fs");
  const { tmpdir } = require("node:os") as typeof import("node:os");
  const { join } = require("node:path") as typeof import("node:path");
  const { isProjectRemoval } = require("../extensions/guard-rm.ts") as typeof import("../extensions/guard-rm.ts");
  const ask = { decision: "ask", reason: "rm -rf is destructive", rule: "core.filesystem:rm-rf-general" } as const;
  const root = mkdtempSync(join(tmpdir(), "em-rm-"));
  const proj = join(root, "proj");
  const outside = join(root, "other");
  mkdirSync(join(proj, "dist"), { recursive: true });
  mkdirSync(join(proj, ".git"));
  mkdirSync(outside);
  writeFileSync(join(outside, "keep.txt"), "x");
  symlinkSync(outside, join(proj, "link"));
  const yes = (c: string) => isProjectRemoval(c, proj);

  test("a plain remove of paths below the working folder is allowed, in the usual spellings", () => {
    for (const c of ["rm -rf dist", "rm -r dist/", "rm -fr dist build", "rm -rf -- dist", "rm -rfv ./dist", "rm --recursive --force dist", "rm -f a.txt", "rm -rf 'my dir'", `rm -rf ${join(proj, "dist")}`, "rm -rf dist/*", "rm -rf dist/*.map", "unlink a.txt", "rm -rf dist/../build"]) expect([c, yes(c)]).toEqual([c, true]);
  });
  test("anything that leaves the folder, is protected, or cannot be read with certainty is not", () => {
    for (const c of ["rm -rf .", "rm -rf ..", "rm -rf ../other", `rm -rf ${outside}`, "rm -rf *", "rm -rf d*", "rm -rf .git", "rm -rf .git/hooks", "rm -rf .env", "rm -rf .env.local", "rm -rf .*", "rm -rf ~/x", "rm -rf /etc/x", "rm -rf link/", "rm -rf link/*", "rm -rf dist/../../other", "rm -rf $HOME/x", 'rm -rf "$DIR"', "rm -rf `pwd`", "rm -rf dist && rm -rf /", "rm -rf dist; ls", "rm -rf dist | cat", "rm -rf dist > x", "sudo rm -rf dist", "cd .. && rm -rf dist", "rm -rf --no-preserve-root dist", "rm -rf", "rm", "echo rm -rf dist", "rm -rf {a,b}", "rm -rf dist\nls", "rm -rf 'dist"]) expect([c, yes(c)]).toEqual([c, false]);
  });
  test("a folder that is the home, the root or a system folder is never treated as a project", () => {
    for (const cwd of ["/", require("node:os").homedir(), "/etc", "/usr"]) expect([cwd, isProjectRemoval("rm -rf x", cwd)]).toEqual([cwd, false]);
  });
  test("decide lets such a remove through without asking, headless too, but still asks about anything else dcg asked about", () => {
    expect(decide(ask, "rm -rf dist", true, proj).kind).toBe("allow");
    expect(decide(ask, "rm -rf dist", false, proj).kind).toBe("allow");
    expect(decide(ask, "rm -rf ../other", true, proj).kind).toBe("confirm");
    expect(decide(ask, "rm -rf ../other", false, proj).kind).toBe("block");
    expect(decide(ask, "rm -rf dist", true).kind).toBe("confirm"); // no folder known
    expect(decide({ ...ask, decision: "deny" }, "rm -rf dist", true, proj).kind).toBe("block");
    expect(decide("failed", "rm -rf dist", true, proj).kind).toBe("confirm"); // an unchecked command is still unchecked
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: the folder's own cleanup runs, the neighbour's does not", async () => {
    const ok = decide(await runDcg("rm -rf dist", proj), "rm -rf dist", true, proj);
    const no = decide(await runDcg("rm -rf ../other", proj), "rm -rf ../other", true, proj);
    expect([ok.kind, no.kind]).toEqual(["allow", "confirm"]);
    rmSync(root, { recursive: true, force: true });
  });
});

describe("a plain node -e is not asked about, anything else dcg asks about it still is", () => {
  const rule = { decision: "ask", reason: "cannot be verified", rule: "heredoc.posix:inline-launcher-unverified" } as const;
  const other = { decision: "ask", reason: "drops a table", rule: "database.postgresql:drop-table" } as const;
  const query = "const p = new P();\n(async () => { console.log(await p.user.findMany({ take: 10 })); })();";
  const plain = `cd /home/travis/k/backend\nPRISMA_LIB=/home/travis/k/n/l.so \\\nDATABASE_URL="postgresql://a:b@127.0.0.1:5434/k?schema=public" \\\nnode -e '\n${query}\n'`;
  const kind = (c: string, r: DcgVerdict = rule, ui = true) => decide(r, c, ui).kind;

  test("literal values over backslash-continued lines pass, with or without a person to ask", () => {
    expect([kind(plain), kind(plain, rule, false)]).toEqual(["allow", "allow"]);
    expect(kind(`FOO=/tmp/x \\\nnode -e 'console.log(1)'`)).toBe("allow");
    expect(kind(`node --eval 'console.log(1)'`)).toBe("allow");
  });
  test("a value the shell would work out, or an unread tail, keeps the question", () => {
    for (const c of [plain.replace("/home/travis/k/n/l.so", '"$(pwd)/l.so"'), plain.replace("/home/travis/k/n/l.so", "$HOME/l.so"), plain.replace("/home/travis/k/n/l.so", "`pwd`/l.so"), plain.replace("/home/travis/k/n/l.so", "~/l.so"), `${plain} && rm -rf x`, `${plain} | sh`, `FOO=/tmp/x \\\nnode -e 'console.log(1)'; ls`, `FOO=/tmp/x \\\nbash -c 'console.log(1)'`]) {
      expect([c, kind(c)]).toEqual([c, "confirm"]);
    }
  });
  test("variables that make node load other code, and scripts that run or delete things, keep the question", () => {
    for (const c of ["NODE_OPTIONS=--require=/tmp/x.js \\\nnode -e '1'", "LD_PRELOAD=/tmp/x.so \\\nnode -e '1'", "PATH=/tmp \\\nnode -e '1'", `FOO=/tmp/x \\\nnode -e 'require("child_process").execSync("id")'`, `FOO=/tmp/x \\\nnode -e 'require("fs").rmSync("/tmp/y", { recursive: true })'`, `FOO=/tmp/x \\\nnode -e 'eval(process.argv[1])'`]) {
      expect([c, kind(c)]).toEqual([c, "confirm"]);
    }
  });
  test("only that one rule is let through: another rule on the same command, a deny, and an unanswered dcg are untouched", () => {
    expect(kind(plain, other)).toBe("confirm");
    expect(decide({ ...rule, decision: "deny" }, plain, true).kind).toBe("block");
    expect(decide("failed", plain, true).kind).toBe("confirm");
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: the continued form is let through, the same with $(pwd) is asked about", async () => {
    const lit = "FOO=/tmp/x \\\nnode -e 'console.log(1)'";
    const dyn = "FOO=\"$(pwd)/x\" \\\nnode -e 'console.log(1)'";
    expect([decide(await runDcg(lit, "/tmp"), lit, true).kind, decide(await runDcg(dyn, "/tmp"), dyn, true).kind]).toEqual(["allow", "confirm"]);
  });
});

describe("text written into a file by a quoted heredoc is not what the command runs", () => {
  const body = "for (const c of [`${plain} && rm -rf x`, `${plain} | sh`]) expect(c).toBe(c);";
  const write = ["cat >> tests/x.test.ts <<'EOF'", body, "EOF"];
  const kind = async (c: string, check: typeof runDcg) => decide(await check(c, "/tmp"), c, true).kind;

  test("the body goes, the header and the lines around it stay", () => {
    expect(withoutDataHeredocs(["cd /tmp; " + write[0], body, "EOF", "ls"].join("\n"))).toBe(["cd /tmp; cat >> tests/x.test.ts <<'EOF'", "EOF", "ls"].join("\n"));
    expect(withoutDataHeredocs(["cat > a <<-'T'", "x", "\tT", "ls"].join("\n"))).toBe(["cat > a <<-'T'", "\tT", "ls"].join("\n"));
  });
  test("a body that is run, or might be, is left alone", () => {
    for (const c of [["cat >> f <<EOF", "$(rm -rf x)", "EOF"], ['cat >> f <<"EOF"', "x", "EOF"], ["cat <<'EOF' | sh", "rm -rf x", "EOF"], ["bash <<'EOF'", "rm -rf x", "EOF"], ["cat >> f <<'EOF'", "rm -rf x"], ["cat >> $F <<'EOF'", "x", "EOF"]]) {
      expect(withoutDataHeredocs(c.join("\n"))).toBe(c.join("\n"));
    }
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: written text no longer asks, a command next to it still does", async () => {
    const plainWrite = [...write, "bun test tests/x.test.ts 2>&1 | tail -5"].join("\n");
    const withRm = [...write, "rm -rf ../other"].join("\n");
    expect(await kind(plainWrite, runDcg)).toBe("confirm"); // without the second look, the text alone makes dcg ask
    expect([await kind(plainWrite, runDcgChecked), await kind(withRm, runDcgChecked)]).toEqual(["allow", "confirm"]);
  });
});
describe("an inline-launcher-unverified from a cat>file heredoc body is treated as data, not a real hit", () => {
  // dcg fires inline-launcher-unverified when a variable-assembled executable (C="...cargo"; $C ...) is in
  // the heredoc body together with an inline-code-like flag (-D). The body is data written to a script file by
  // the shell, not executed; withoutDataHeredocs strips it so the second look sees only the header + chmod/nohup.
  const chain = [
    "cat > /tmp/chain.sh <<'E'",
    'C="env CAP_MAX=10G capped direnv exec . cargo"',
    "$C clippy -- -D warnings",
    "$C build -p rust-cli",
    "E",
    "chmod +x /tmp/chain.sh; (nohup /tmp/chain.sh >/tmp/chain.log 2>&1 &); echo started",
  ].join("\n");
  const withRm = `${chain}\nrm -rf ~/zz-nothing`;

  test("withoutDataHeredocs strips the body so dcg no longer sees the launcher pattern", () => {
    const stripped = withoutDataHeredocs(chain);
    expect(stripped).toBe(["cat > /tmp/chain.sh <<'E'", "E", "chmod +x /tmp/chain.sh; (nohup /tmp/chain.sh >/tmp/chain.log 2>&1 &); echo started"].join("\n"));
  });

  test.skipIf(!haveDcg)("dcg alone asks; runDcgChecked allows; appending rm -rf to the shell still blocks", async () => {
    expect(await runDcg(chain, "/usr")).toMatchObject({ decision: "ask", rule: "heredoc.posix:inline-launcher-unverified" });
    expect(decide(await runDcgChecked(chain, "/usr"), chain, true).kind).toBe("allow");
    expect(decide(await runDcgChecked(withRm, "/usr"), withRm, true).kind).not.toBe("allow"); // ask or deny
  });
});


describe("an rm inside a podman run that cannot reach the host", () => {
  const deny = { decision: "deny", reason: "rm on root", rule: "core.filesystem:rm-rf-root-home" } as const;
  const ask = { decision: "ask", reason: "rm -rf is destructive", rule: "core.filesystem:rm-rf-general" } as const;
  const other = { decision: "ask", reason: "drops a table", rule: "database.postgresql:drop-table" } as const;
  const run = "podman run --rm alpine sh -c 'cd /app && rm -rf node_modules /tmp/x'";
  const kind = (c: string, r: DcgVerdict = deny, ui = true) => decide(r, c, ui).kind;

  test("is let through, whether dcg asked or denied, with or without a person to ask", () => {
    for (const c of [run, "docker run --rm alpine rm -rf /", "podman run -it --rm -w /app -e A=1 node:22 bash -c 'rm -rf dist'"]) {
      expect([c, kind(c), kind(c, ask), kind(c, ask, false)]).toEqual([c, "allow", "allow", "allow"]);
    }
  });
  test("a way to the host, another engine, or anything outside the one run keeps dcg's answer", () => {
    for (const c of ["podman run --rm -v /home/travis:/h alpine rm -rf /h/x", "podman run --rm --volume=/srv:/s alpine rm -rf /s", "podman run --rm -v/srv:/s alpine rm -rf /s", "podman run --rm --mount type=bind,src=/srv,dst=/s alpine rm -rf /s", "podman run --rm --privileged alpine rm -rf /", "podman run --rm --pid=host alpine rm -rf /", "podman run --rm --device /dev/sda alpine rm -rf /", "podman --remote run --rm alpine rm -rf /x", "podman exec koufu-be rm -rf /app/tmp", `${run} && rm -rf ~/x`, `${run}; rm -rf x`, "podman run --rm alpine rm -rf $HOME", "podman run --rm alpine true | rm -rf x"]) {
      expect([c, kind(c)]).toEqual([c, "block"]);
    }
  });
  test("only removal rules are overridden", () => {
    expect(kind(run, other)).toBe("confirm");
    expect(kind(run, { ...ask, rule: null })).toBe("confirm");
    expect(decide("failed", run, true).kind).toBe("confirm");
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: the isolated run goes through, the same run with a mount does not", async () => {
    const mounted = "podman run --rm -v /home/travis:/h alpine rm -rf /h/Documents";
    const k = async (c: string) => decide(await runDcgChecked(c, "/tmp"), c, true).kind;
    expect([await k(run), await k("podman run --rm alpine rm -rf /"), await k(mounted)]).toEqual(["allow", "allow", "block"]);
  });
});

describe("a heredoc dcg cannot parse next to more shell is judged in pieces", () => {
  const fence = "```";
  const py = (body: string) => ["python3 - <<'E'", `print('''split on ${fence} are code blocks`, body + "''')", "E"].join("\n");
  const tail = "cd ../../..; timeout 150 bun run typecheck 2>&1 | tail -4";
  const kind = async (c: string, check: typeof runDcg) => decide(await check(c, "/tmp"), c, true).kind;

  test("the shell part and each body come apart; anything it cannot place with certainty is not split", () => {
    const two = ["cat > a <<'X'", "1", "X", "python3 - <<\"Y\"", "2", "Y", "ls"].join("\n");
    expect(splitQuotedHeredocs(`${py("x")}\n${tail}`)).toEqual({ shell: `python3 - <<'E'\nE\n${tail}`, heredocs: [py("x")] });
    expect(splitQuotedHeredocs(two)).toEqual({ shell: "cat > a <<'X'\nX\npython3 - <<\"Y\"\nY\nls", heredocs: ["cat > a <<'X'\n1\nX", 'python3 - <<"Y"\n2\nY'] });
    for (const c of ["cat <<EOF\n$(rm -rf x)\nEOF", "cat <<'EOF'\nx", "cat <<'A' <<'B'\nx\nA\ny\nB", `echo "<<'X'"\nrm -rf x\nX`, "cat <<< hi\nls", "ls", "cat <<\\EOF\nx\nEOF"]) {
      expect([c, splitQuotedHeredocs(c)]).toEqual([c, null]);
    }
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: the pieces are fine, so the whole goes through; a bad piece still stops it", async () => {
    const whole = `${py("x")}\n${tail}`;
    expect(await kind(whole, runDcg)).toBe("confirm"); // without the split, the fence alone makes dcg ask
    const badShell = `${py("x")}\nrm -rf ~/zz-nothing && ls`;
    const badBody = `${["python3 - <<'E'", "import shutil", "shutil.rmtree('/home/travis/Documents')", `print('split on ${fence} are code blocks')`, "E"].join("\n")}\n${tail}`;
    expect([await kind(whole, runDcgChecked), await kind(badShell, runDcgChecked)]).toEqual(["allow", "block"]);
    expect(await kind(badBody, runDcgChecked)).not.toBe("allow"); // an ask, or a deny when dcg runs out of time on a busy machine
  });
  test.skipIf(!haveDcg)("the same for a body dcg reports as a process substitution (a quote after a backtick pair, then JSX)", async () => {
    const body = ["s=s[:i]+'''/** Starts a routine: or copied from one of `em`'s examples. */", "  const [draft, setDraft] = useState<string | null>(null);", "            {EXAMPLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}", "'''"];
    const whole = ["python3 - <<'E'", ...body, "E", tail].join("\n");
    expect(await runDcg(whole, "/tmp")).toMatchObject({ rule: "heredoc.posix:process-substitution" });
    expect(await kind(whole, runDcgChecked)).toBe("allow");
    expect(await kind(`${whole}\nrm -rf ~/zz-nothing && ls`, runDcgChecked)).toBe("block");
  });
});

describe("a python heredoc dcg gives up on because of a backtick or backslash", () => {
  const line = 't=t.replace(a,"The name can be typed as words (\\\\"koufu daily tasks\\\\"); the file is called `koufu-daily-tasks.yml`, and the form says so. "+a,1)';
  const fixture = ["cd ~/Develop/em-pi/mobile; python3 - <<'E'", line, "E", "cd ..; timeout 100 bun test 2>&1 | tail -4"].join("\n");
  const kind = async (c: string) => decide(await runDcgChecked(c, "/tmp"), c, true).kind;

  test("backticks and backslashes in the body of a python, node, bun or deno heredoc become plain characters; the header and other programs stay as they are", () => {
    expect(withPlainBody("python3 - <<'E'\nx = `a`\\)\nE")).toBe("python3 - <<'E'\nx = _a__)\nE");
    expect(withPlainBody("cd x; FOO=1 /usr/bin/node <<'E'\n`a`\nE")).toBe("cd x; FOO=1 /usr/bin/node <<'E'\n_a_\nE");
    expect(withPlainBody("python3 -c `id` - <<'E'\n`a`\nE")).toBe("python3 -c `id` - <<'E'\n_a_\nE");
    for (const p of ["bash <<'E'\n`id`\nE", "perl <<'E'\n`id`\nE", "echo `id` | sh <<'E'\n`id`\nE", "python3 <<'E'\nx = 1\nE", "cat <<'E'\n`id`\nE"]) {
      expect([p, withPlainBody(p)]).toEqual([p, null]);
    }
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: it answers nothing for the whole, but the pieces read fine, and a bad piece still stops it", async () => {
    expect(await runDcg(fixture, "/tmp")).toBe("failed"); // dcg: "did not complete within the analysis budget"
    const badBody = ["python3 - <<'E'", "import shutil", "shutil.rmtree('/home/travis/Documents')", line, "E"].join("\n");
    expect(await kind(fixture)).toBe("allow");
    expect(await kind(`${fixture}\nrm -rf ~/zz-nothing && ls`)).toBe("block");
    expect(await kind(badBody)).not.toBe("allow");
  });
});

describe("a script dcg cannot verify is allowed unless a piece of it is a real hit", () => {
  const writer = ["tr '\\0' '\\n' < /proc/1/environ > /tmp/e.txt", "python3 - <<'EOF' > /tmp/x.sh", "import os", "print('x')", "EOF"].join("\n");
  const launcher = 'timeout 40 env -i zsh -c "$(cat /tmp/x.sh); unset A B && command omp --version" 2>&1 | tail -5';
  const kind = async (c: string) => decide(await runDcgChecked(c, "/tmp"), c, true).kind;

  test.skipIf(!haveDcg)("an inline launcher whose script comes from a substitution is not asked about; a removal next to it still stops", async () => {
    const whole = `${writer}\n${launcher}`;
    expect(await runDcg(whole, "/tmp")).toMatchObject({ decision: "ask", rule: "heredoc.posix:inline-launcher-unverified" }); // dcg alone asks
    expect(await kind(whole)).toBe("allow");
    expect(await kind('bash -c "$(cat /tmp/x.sh)"')).toBe("allow");
    expect(await kind(`${whole}\nrm -rf ~/zz-nothing && ls`)).toBe("block");
  });
  test.skipIf(!haveDcg)("a real rule hit is still asked about, not mistaken for an unreadable script; the rules for git, containers and the like are off", async () => {
    expect(await kind('psql -c "DROP TABLE users"')).toBe("confirm");
    expect(await kind("rm -rf /home/travis/Documents/x")).toBe("confirm");
    expect(await kind("git reset --hard HEAD~3")).toBe("allow");
    expect(await kind("podman rm -f web")).toBe("allow");
  });
});

describe("segments dcg asks about that are routine: a mv in the dev tree, an rm below /tmp", () => {
  const home = homedir();
  test("a mv inside ~/.cargo/bin, ~/.local/bin or ~/Develop is taken out of the command; any other mv, and everything around it, stays", () => {
    expect(withoutSafeSegments("cp t/em ~/.cargo/bin/em.new && mv ~/.cargo/bin/em.new ~/.cargo/bin/em && ~/.cargo/bin/em --version | head -c 3", null)).toBe("cp t/em ~/.cargo/bin/em.new && : && ~/.cargo/bin/em --version | head -c 3");
    expect(withoutSafeSegments(`mv -f ${home}/Develop/a ${home}/Develop/b\nls`, null)).toBe(":\nls");
    for (const c of [
      "mv ~/Documents/x /tmp/x", "mv ~/.cargo/bin/em ~/Documents/em", "mv ~/Develop ~/Develop/x", "mv ~/Develop/../x ~/Develop/y", "mv -t ~/Develop ~/Develop/a",
      "mv ~/Develop/*.txt ~/Develop/x", "mv ~/Develop/$X ~/Develop/y", "mv ~/Develop/a y", "mv ~/Develop/a", 'echo "mv ~/.cargo/bin/a ~/.cargo/bin/b"', 'mv ~/Develop/a "~/Develop/b', "ls ~/.cargo/bin",
    ]) {
      expect([c, withoutSafeSegments(c, null)]).toEqual([c, c]);
    }
  });
  test("an rm below /tmp is taken out, also when reached through cd or a glob; /tmp itself, other places and an unknown folder stay", () => {
    expect(withoutSafeSegments("cd /tmp/rt; rm -rf s/*; ls", "/work")).toBe("cd /tmp/rt; :; ls");
    expect(withoutSafeSegments("cd /tmp/rt && rm -rf *", "/work")).toBe("cd /tmp/rt && :");
    expect(withoutSafeSegments("rm -rf s out/*", "/tmp/rt")).toBe(":");
    expect(withoutSafeSegments("rm -rf /tmp/rt/s", "/work")).toBe(":");
    for (const [c, cwd] of [
      ["rm -rf /tmp/*", "/work"], ["rm -rf /tmp", "/work"], ["rm -rf *", "/tmp"], ["rm -rf s/*", "/work"], ["cd /tmp/rt; rm -rf ../x", "/work"], ["cd /tmp/rt; rm -rf ~/Documents", "/work"],
      ["cd $D; rm -rf s", "/work"], ["cd /tmp/rt | cat; rm -rf s", "/work"], ["cd /tmp/rt; cd ..; rm -rf s", "/work"], ["cd /tmp/rt; cd ~/Documents; rm -rf s/*", "/work"],
      ["rm -rf /tmp/a/*/b", "/work"], ["rm -rf s", null], ["rm -rf /tmp/rt/s --no-preserve-root", "/work"], ["rm -rf /tmp/x $HOME", "/work"], ["sudo rm -rf /tmp/x", "/work"],
    ] as const) {
      expect([c, withoutSafeSegments(c, cwd)]).toEqual([c, c]);
    }
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: they go through; moving something out of home, a removal outside /tmp, or a removal next to them does not", async () => {
    const kind = async (c: string) => decide(await runDcgChecked(c, "/usr"), c, true).kind;
    const install = "cd ~/Develop/em; git log -1 --format=%h; cp target/debug/em ~/.cargo/bin/em.new && mv ~/.cargo/bin/em.new ~/.cargo/bin/em && ~/.cargo/bin/em routine list --json | head -c 300";
    expect(await runDcg(install, "/usr")).toMatchObject({ decision: "ask", rule: "core.filesystem:mv-sensitive-source-root-home" }); // dcg alone asks
    expect(await kind(install)).toBe("allow");
    expect(await kind("mv ~/Documents/x /tmp/x")).toBe("confirm");
    expect(await kind("mv ~/.cargo/bin/em ~/Documents/em")).toBe("confirm");
    expect(await kind(`${install} && rm -rf ~/zz-nothing`)).toBe("block");
    const scratch = ["cd /tmp/rt; rm -rf s/*; cat > r/t.yml <<'EOF'", "name: t", "EOF", "export A=/tmp/rt/r; ~/Develop/em/target/debug/em routine tick; grep -n x ~/Develop/em/a.rs"].join("\n");
    expect(await runDcg(scratch, "/usr")).toMatchObject({ decision: "ask", rule: "core.filesystem:rm-rf-general" });
    expect(await kind(scratch)).toBe("allow");
    expect(await kind("cd ~/Documents; rm -rf s/*")).toBe("confirm");
    expect(await kind(`${scratch}\nrm -rf ~/zz-nothing`)).toBe("block");
  });
  test("a comment line is left out of what dcg is asked about; a # inside a quote, a word or a heredoc is not a comment", () => {
    expect(withoutSafeSegments("# why\nls", null)).toBe("\nls");
    expect(withoutSafeSegments("ls # the new case\ncat x", null)).toBe("ls \ncat x");
    expect(withoutSafeSegments("echo a; # b; rm -rf ~/x\nls", null)).toBe("echo a; \nls"); // the ; inside the comment does not start a command
    expect(withoutSafeSegments("# it's here\nls", null)).toBe("\nls"); // a quote in a comment is no quote
    for (const c of ["echo 'a # b'", 'echo "a # b" && ls', "echo a#b", "echo $#", "echo ${#x}", "echo a\\ #b", "cat <<EOF\n# $(rm -rf ~/x)\nEOF"]) {
      expect([c, withoutSafeSegments(c, null)]).toEqual([c, c]);
    }
  });
  test.skipIf(!haveDcg)("end to end with the real dcg: a comment with the word case no longer turns an earlier mktemp into a dynamic redirect", async () => {
    const kind = async (c: string) => decide(await runDcgChecked(c, "/usr"), c, true).kind;
    const body = ["V=$(mktemp -d); D=$(mktemp -d); mkdir -p $D/src; echo '<p>Hello</p>' > $V/LICENSE.html; echo 'export default 1;' > $D/src/App.tsx", 'node a.mjs --check $D >/dev/null; echo "exit=$?"; rm -rf $V $D'];
    const whole = ["node t.mjs 2>&1 | tail -4", "# prove the new case fails on the old walker", ...body].join("\n");
    expect(await runDcg(whole, "/usr")).toMatchObject({ decision: "ask", rule: "core.filesystem:redirect-truncate-dynamic-path" });
    expect(await kind(whole)).toBe("allow");
    expect(await kind(`${whole}\nrm -rf ~/zz-nothing`)).toBe("block");
    expect(await kind(`# the new case\necho x > $HOME/zz-nothing`)).toBe("confirm"); // a real dynamic redirect still asks
  });
});
