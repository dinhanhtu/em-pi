import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib.gitdiff import parse_diff, scan  # noqa: E402
from lib import hook  # noqa: E402
from lib.db import prisma_tables, sql_tables  # noqa: E402
from lib.plan import Step, adjust  # noqa: E402
from lib.router import build  # noqa: E402
from lib.runner import Baseline, failing_tests, run_steps  # noqa: E402
import impact  # noqa: E402

CARGO = shutil.which("cargo") is not None


def make_repo(files: dict) -> Path:
    root = Path(tempfile.mkdtemp(prefix="ti-"))
    write(root, files)
    if "Cargo.toml" in files:  # a real repo commits its lockfile; metadata would otherwise add an untracked one
        subprocess.run(["cargo", "metadata", "--offline", "--format-version", "1"], cwd=root, check=True, capture_output=True)
    for cmd in (["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base"]):
        subprocess.run(["git", *cmd], cwd=root, check=True, capture_output=True)
    return root


def write(root: Path, files: dict) -> None:
    for name, text in files.items():
        p = root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)


def cmds(plan) -> list:
    return [" ".join(s.cmd) for s in plan.steps]


RUST = {
    "Cargo.toml": '[workspace]\nmembers = ["widgets", "app"]\nresolver = "2"\n',
    "widgets/Cargo.toml": '[package]\nname = "widgets"\nversion = "0.1.0"\nedition = "2021"\n',
    "widgets/src/lib.rs": "pub struct Widget { pub a: u8 }\n\npub fn unrelated() -> u8 {\n    1\n}\n",
    "app/Cargo.toml": '[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\nwidgets = { path = "../widgets" }\n',
    "app/src/lib.rs": "pub fn nothing() {}\n",
    "app/tests/uses.rs": "use widgets::Widget;\n#[test]\nfn t() {\n    let _ = Widget { a: 1 };\n}\n",
    "app/tests/other.rs": "#[test]\nfn t() {}\n",
}


@unittest.skipUnless(CARGO, "cargo not installed")
class RustTests(unittest.TestCase):
    def setUp(self):
        self.root = make_repo(RUST)
        self.addCleanup(shutil.rmtree, self.root, True)

    def test_dependent_tests_are_narrowed_to_those_referencing_the_change(self):
        write(self.root, {"widgets/src/lib.rs": RUST["widgets/src/lib.rs"].replace("pub a: u8 }", "pub a: u8, pub b: u8 }")})
        plan = build(self.root)
        got = cmds(plan)
        self.assertIn("cargo test -p widgets --lib", got)
        self.assertIn("cargo test -p app --test uses", got)
        self.assertFalse(any("--test other" in c for c in got), got)
        self.assertFalse(plan.full)

    def test_test_only_change_runs_only_that_target(self):
        write(self.root, {"app/tests/other.rs": "#[test]\nfn t() {\n    assert!(true);\n}\n"})
        self.assertEqual(cmds(build(self.root)), ["cargo test -p app --test other"])

    def test_comment_only_change_selects_nothing(self):
        write(self.root, {"widgets/src/lib.rs": "// explains the struct\n" + RUST["widgets/src/lib.rs"]})
        plan = build(self.root)
        self.assertEqual(plan.steps, [])
        self.assertFalse(plan.full)

    def test_package_manifest_change_runs_package_and_dependents_whole(self):
        write(self.root, {"widgets/Cargo.toml": RUST["widgets/Cargo.toml"] + "\n[features]\nextra = []\n"})
        self.assertEqual(sorted(cmds(build(self.root))), ["cargo test -p app", "cargo test -p widgets"])

    def test_root_manifest_change_forces_full_suite(self):
        write(self.root, {"Cargo.toml": RUST["Cargo.toml"] + "# bump\n"})
        plan = build(self.root)
        self.assertTrue(plan.full)
        self.assertIn("cargo test --workspace", cmds(plan))


class RoutingTests(unittest.TestCase):
    def setUp(self):
        self.root = make_repo({
            "README.md": "x\n", "docs/a.md": "x\n", "data/fixture.json": "{}\n",
            "tools/x/lib/alpha.py": "def alpha():\n    return 1\n",
            "tools/x/tests/test_alpha.py": "import alpha\n\n\ndef test_a():\n    alpha.alpha()\n",
            "tools/x/tests/test_beta.py": "def test_b():\n    pass\n",
        })
        self.addCleanup(shutil.rmtree, self.root, True)

    def test_docs_only_change_needs_no_tests(self):
        write(self.root, {"README.md": "y\n", "docs/a.md": "y\n"})
        plan = build(self.root)
        self.assertEqual((plan.steps, plan.full), ([], False))

    def test_python_change_selects_only_tests_that_reference_the_module(self):
        write(self.root, {"tools/x/lib/alpha.py": "def alpha():\n    return 2\n"})
        joined = " ".join(cmds(build(self.root)))
        self.assertIn("test_alpha.py", joined)
        self.assertNotIn("test_beta.py", joined)

    def test_unmapped_file_is_reported_not_silently_dropped(self):
        write(self.root, {"data/fixture.json": '{"a": 1}\n'})
        plan = build(self.root)
        self.assertEqual(plan.steps, [])
        self.assertIn("unmapped", dict(plan.decisions)["data/fixture.json"])

    def test_config_map_rule_adds_command_and_ignore_rule_wins_over_adapters(self):
        write(self.root, {
            ".em-sdd/test-impact.json": json.dumps({
                "ignore": ["tools/x/lib/*"],
                "map": [{"glob": "data/*", "run": "echo mapped"}],
            }),
            "data/fixture.json": '{"a": 1}\n',
            "tools/x/lib/alpha.py": "def alpha():\n    return 3\n",
        })
        plan = build(self.root)
        self.assertEqual(cmds(plan), ["echo mapped"])

    def test_bad_config_is_a_clear_error(self):
        write(self.root, {".em-sdd/test-impact.json": '{"map": [{"glob": "x"}]}'})
        with self.assertRaises(SystemExit) as cm:
            build(self.root)
        self.assertIn("map", str(cm.exception))


APP = {
    "app/db.py": "def load():\n    return 'SELECT * FROM invoices'\n",
    "app/other.py": "def other():\n    return 1\n",
    "app/tests/test_db.py": "from app.db import load\n\ndef test_load():\n    assert 'invoices' in load()\n",
    "app/tests/test_other.py": "def test_other():\n    assert True\n",
    "web/billing/page.css": "a {}\n",
    "specs/007-billing/tasks.md": "- [ ] T1 Build the page in `web/billing/page.css`\n",
    "specs/007-billing/e2e/tc_001.py": "def test_x():\n    pass\n",
    "specs/008-empty/tasks.md": "- [ ] T1 `web/billing/page.css`\n",
}


class DatabaseAndFeatureTests(unittest.TestCase):
    def setUp(self):
        self.root = make_repo(APP)
        self.addCleanup(shutil.rmtree, self.root, True)

    def test_migration_selects_code_and_tests_that_mention_the_table(self):
        write(self.root, {"db/migrations/0002_x.sql": "ALTER TABLE invoices ADD COLUMN paid boolean;\n"})
        joined = " ".join(cmds(build(self.root)))
        self.assertIn("test_db.py", joined)
        self.assertNotIn("test_other.py", joined)

    def test_migration_with_no_identifiable_table_requires_full_suite(self):
        write(self.root, {"db/migrations/0003_x.sql": "-- vacuum\nSELECT 1;\n"})
        self.assertTrue(build(self.root).full)

    def test_new_table_nobody_uses_is_reported_not_run(self):
        write(self.root, {"db/migrations/0004_x.sql": "CREATE TABLE audit_log (id int);\n"})
        plan = build(self.root)
        self.assertEqual(plan.steps, [])
        self.assertIn("audit_log", " ".join(t for _, t in plan.decisions))

    def test_sql_and_prisma_table_extraction(self):
        self.assertEqual(sql_tables('create table if not exists "public"."users" (id int); insert into orders values (1)'), {"users", "orders"})
        old = "model User {\n  id Int\n}\nmodel Post {\n  id Int\n}\n"
        new = "model User {\n  id Int\n  name String\n}\nmodel Post {\n  id Int\n}\n"
        self.assertEqual(prisma_tables(old, new), {"User"})

    def test_changed_source_selects_the_feature_e2e_only_when_that_tier_is_asked(self):
        write(self.root, {"web/billing/page.css": "a { color: red }\n"})
        plan = build(self.root)
        e2e = [s for s in plan.steps if s.tier == "e2e"]
        self.assertEqual([s.cmd[-1] for s in e2e], ["specs/007-billing/e2e"])
        self.assertEqual(adjust(plan.steps)[0] and [s for s in adjust(plan.steps)[0] if s.tier == "e2e"], [])
        self.assertTrue([s for s in adjust(plan.steps, tiers=["e2e"])[0] if s.tier == "e2e"])
        self.assertTrue([s for s in adjust(plan.steps, tiers=["all"])[0] if s.tier == "e2e"])

    def test_project_with_playwright_gets_its_own_runner_and_test_dir(self):
        write(self.root, {
            "playwright.config.ts": "export default { testDir: './tests/e2e', use: {} };\n",
            "tests/e2e/007-billing/billing.spec.ts": "test('x', async () => {});\n",
        })
        for cmd in (["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "pw"]):
            subprocess.run(["git", *cmd], cwd=self.root, check=True, capture_output=True)
        write(self.root, {"web/billing/page.css": "a { color: blue }\n"})
        plan = build(self.root)
        e2e = [s for s in plan.steps if s.tier == "e2e"]
        self.assertEqual([s.cmd for s in e2e], [["npx", "playwright", "test", "tests/e2e/007-billing"]])

    def test_map_rule_tier_and_glob_list(self):
        cfg = {"map": [{"glob": ["web/*", "api/*"], "run": "echo screens", "tier": "integration", "name": "screens"}]}
        write(self.root, {".em-sdd/test-impact.json": json.dumps(cfg), "web/x.css": "a{}\n"})
        plan = build(self.root)
        self.assertEqual([(s.tier, s.cmd) for s in plan.steps], [("integration", ["echo", "screens"])])
        self.assertEqual(adjust(plan.steps, tiers=["unit"])[0], [])


class HookTests(unittest.TestCase):
    def setUp(self):
        self.root = make_repo({"a.txt": "x\n"})
        self.addCleanup(shutil.rmtree, self.root, True)
        self.script = Path(impact.__file__).resolve()
        # a developer's global core.hooksPath (often read-only) must not leak into the test repo
        subprocess.run(["git", "config", "core.hooksPath", str(self.root / ".git" / "hooks")], cwd=self.root, check=True)

    def test_install_keeps_existing_hook_is_idempotent_and_uninstall_restores_it(self):
        path = hook.hook_path(self.root, "pre-push")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("#!/usr/bin/env bash\necho fmt\n")
        hook.install(self.root, "pre-push", "unit", self.script)
        hook.install(self.root, "pre-push", "unit,integration", self.script)
        text = path.read_text()
        self.assertEqual(text.count(hook.BEGIN), 1)
        self.assertIn("echo fmt", text)
        self.assertIn("--tier unit,integration", text)
        hook.uninstall(self.root, "pre-push")
        self.assertEqual(path.read_text(), "#!/usr/bin/env bash\necho fmt\n")

    def test_hook_blocks_on_failing_tests_and_can_be_bypassed(self):
        write(self.root, {".em-sdd/test-impact.json": json.dumps({"map": [{"glob": "a.txt", "run": f'{sys.executable} -c "raise SystemExit(3)"'}]})})
        write(self.root, {"a.txt": "y\n"})
        hook.install(self.root, "pre-commit", "unit", self.script)
        path = hook.hook_path(self.root, "pre-commit")
        blocked = subprocess.run([str(path)], cwd=self.root, capture_output=True, text=True)
        self.assertEqual(blocked.returncode, 1)
        ok = subprocess.run([str(path)], cwd=self.root, capture_output=True, text=True, env={**os.environ, "SKIP_TEST_IMPACT": "1"})
        self.assertEqual(ok.returncode, 0)


class DiffSymbolTests(unittest.TestCase):
    def test_field_change_is_attributed_to_enclosing_type_via_hunk_header(self):
        diff = "--- a/x.rs\n+++ b/x.rs\n@@ -3,0 +4 @@ pub struct TokenRow {\n+    token_prefix: String,\n"
        headers, lines = parse_diff(diff)
        self.assertEqual(scan(lines, headers), {"TokenRow", "token_prefix"})

    def test_generic_method_name_is_dropped_when_the_type_is_known(self):
        diff = "@@ -9 +9 @@ impl Cache {\n-    pub fn new() -> Self {\n+    pub fn new(cap: usize) -> Self {\n"
        headers, lines = parse_diff(diff)
        self.assertEqual(scan(lines, headers), {"Cache"})

    def test_generic_name_is_kept_when_nothing_better_identifies_the_change(self):
        headers, lines = parse_diff("@@ -1 +1 @@\n-fn run() {}\n+fn run(x: u8) {}\n")
        self.assertIn("run", scan(lines, headers))


class RunTests(unittest.TestCase):
    def test_exit_code_reflects_any_failing_command(self):
        root = Path(tempfile.mkdtemp(prefix="ti-"))
        self.addCleanup(shutil.rmtree, root, True)
        ok = Step([sys.executable, "-c", "print('1 passed')"], "ok")
        bad = Step([sys.executable, "-c", "raise SystemExit(3)"], "bad")
        missing = Step(["definitely-not-a-command-xyz"], "missing")
        self.assertEqual(run_steps(root, [ok]), 0)
        self.assertEqual(run_steps(root, [ok, bad]), 1)
        self.assertEqual(run_steps(root, [missing]), 1)


class OverrideAndExitCodeTests(unittest.TestCase):
    def test_only_keeps_listed_programs_and_cargo_flags_precede_test_binary_args(self):
        steps = [Step(["cargo", "test", "-p", "a", "--lib", "--", "x"], "w"), Step(["npx", "jest"], "w"), Step(["python3", "-m", "unittest"], "w")]
        kept, skipped = adjust(steps, ["cargo"], ["--no-default-features"])
        self.assertEqual([s.cmd for s in kept], [["cargo", "test", "--no-default-features", "-p", "a", "--lib", "--", "x"]])
        self.assertEqual([s.cmd[0] for s in skipped], ["npx", "python3"])

    def test_planner_failure_exits_2_but_a_failing_test_exits_1(self):
        cfg = {"map": [{"glob": "data/*", "run": f'{sys.executable} -c "raise SystemExit(3)"'}]}
        root = make_repo({".em-sdd/test-impact.json": json.dumps(cfg), "data/x.json": "1\n"})
        self.addCleanup(shutil.rmtree, root, True)
        write(root, {"data/x.json": "2\n"})
        self.assertEqual(impact.main(["plan", "--root", str(root), "--base", "no-such-ref"]), 2)
        self.assertEqual(impact.main(["run", "--root", str(root)]), 1)



SUITE = "import unittest\n\n\nclass T(unittest.TestCase):\n    def test_old_fail(self):\n        self.fail('known')\n\n    def test_ok(self):\n        pass\n"


class CompareBaseTests(unittest.TestCase):
    def setUp(self):
        run = f"{sys.executable} -m unittest discover -s tests"
        cfg = {"map": [{"glob": "data/*", "run": run}]}
        self.root = make_repo({".em-sdd/test-impact.json": json.dumps(cfg), "data/x.json": "1\n", "tests/test_a.py": SUITE})
        self.addCleanup(shutil.rmtree, self.root, True)
        write(self.root, {"data/x.json": "2\n"})

    def run_cli(self, *extra):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = impact.main(["run", "--root", str(self.root), *extra])
        return rc, buf.getvalue()

    def worktrees(self) -> int:
        out = subprocess.run(["git", "worktree", "list"], cwd=self.root, capture_output=True, text=True).stdout
        return len(out.splitlines())

    def test_failure_names_are_parsed_for_each_runner(self):
        self.assertEqual(failing_tests("test a::b ... FAILED\ntest c ... ok\n"), {"a::b"})
        self.assertEqual(failing_tests("FAIL: test_x (m.T.test_x)\nERROR: test_y (m.T.test_y)\n"), {"test_x (m.T.test_x)", "test_y (m.T.test_y)"})
        self.assertEqual(failing_tests("FAILED tests/t.py::test_a - assert 1\n"), {"tests/t.py::test_a"})

    def test_failure_that_also_fails_on_base_is_pre_existing(self):
        self.assertEqual(self.run_cli()[0], 1)  # without comparison the known failure is fatal
        rc, out = self.run_cli("--compare-base")
        self.assertEqual(rc, 0, out)
        self.assertIn("pre-existing", out)
        self.assertEqual(self.worktrees(), 1)

    def test_declared_ignored_inputs_are_copied_into_the_baseline_checkout(self):
        write(self.root, {"cache/q.json": "{}", "other/z.txt": "z"})  # untracked, so absent from a fresh checkout
        base = Baseline(self.root, "HEAD", ["cache"])
        checkout = base._checkout()
        self.assertEqual((checkout / "cache" / "q.json").read_text(), "{}")
        self.assertFalse((checkout / "other").exists())
        base.close()
        self.assertFalse(checkout.exists())
        self.assertEqual(self.worktrees(), 1)

    def test_only_tests_that_pass_on_base_are_reported_as_new(self):
        new_test = SUITE + "\n    def test_new_fail(self):\n        self.fail('mine')\n"
        write(self.root, {"tests/test_a.py": new_test})
        rc, out = self.run_cli("--compare-base")
        self.assertEqual(rc, 1)
        self.assertIn("NEW failures", out)
        self.assertIn("test_new_fail", out.split("NEW failures", 1)[1])
        self.assertNotIn("test_old_fail", out.split("NEW failures", 1)[1])
        self.assertEqual(self.worktrees(), 1)

    def test_failure_without_test_names_is_never_excused(self):
        cfg = {"map": [{"glob": "data/*", "run": f'{sys.executable} -c "raise SystemExit(3)"'}]}
        write(self.root, {".em-sdd/test-impact.json": json.dumps(cfg)})
        self.assertEqual(self.run_cli("--compare-base")[0], 1)


if __name__ == "__main__":
    unittest.main()
