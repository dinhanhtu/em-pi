// /api/sonus/run: the phone may only run a short list of `sonus` commands with safe tokens; the CLI is a stub here.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleSonus, refusal } from "../sonus-routes.ts";

const saved = process.env.EM_SONUS_BIN;
let log = "";

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "sonus-stub-"));
  log = join(dir, "argv");
  const bin = join(dir, "sonus");
  writeFileSync(bin, `#!/bin/sh\necho "$@" > ${log}\ncase "$3" in boom) echo "ambiguous node" >&2; exit 1;; text) echo hello;; *) echo '{"seen":true}';; esac\n`);
  chmodSync(bin, 0o755);
  process.env.EM_SONUS_BIN = bin;
});
afterEach(() => {
  if (saved === undefined) delete process.env.EM_SONUS_BIN;
  else process.env.EM_SONUS_BIN = saved;
});

const post = (body: unknown, auth = true) =>
  handleSonus(
    new Request("http://dash/api/sonus/run", {
      method: "POST",
      headers: auth ? { authorization: "Bearer dtok" } : {},
      body: JSON.stringify(body),
    }),
    new URL("http://dash/api/sonus/run"),
    "dtok",
  );

test("other paths are left to the other families", async () => {
  expect(await handleSonus(new Request("http://dash/api/panes"), new URL("http://dash/api/panes"), "dtok")).toBeNull();
});

test("no credentials, no command", async () => {
  expect((await post({ args: ["nodes"] }, false))?.status).toBe(401);
});

test("a listed command runs with --json first and answers its parsed output", async () => {
  const res = await post({ args: ["eq", "set", "3", "gain=-2.5"] });
  expect(res?.status).toBe(200);
  expect(await res?.json()).toEqual({ ok: true, result: { seen: true } });
  expect(await Bun.file(log).text()).toBe("--json eq set 3 gain=-2.5\n");
});

test("plain-text output is passed through as a string", async () => {
  const res = await post({ args: ["nodes", "text"] }).then((r) => r?.json());
  expect(res).toEqual({ ok: true, result: "hello" });
});

test("a CLI failure becomes the CLI's own words with a 422", async () => {
  const res = await post({ args: ["vol", "boom"] });
  expect(res?.status).toBe(422);
  expect(((await res?.json()) as { error: string }).error).toBe("ambiguous node");
});

test("node names with dots, brackets and volume steps pass; shells, flags and unknown commands do not", () => {
  expect(refusal(["vol", "alsa_input.pci-0000_00_1f.3-platform-skl_hda_dsp_generic.HiFi__Mic1__source", "-5%"])).toBeNull();
  expect(refusal(["unlink", "libao[speech-dispatcher]", "master_music_input"])).toBeNull();
  expect(refusal(["nodes", "a;rm -rf ~"])).not.toBeNull();
  expect(refusal(["nodes", "$(id)"])).not.toBeNull();
  expect(refusal(["nodes", "--help"])).not.toBeNull();
  expect(refusal(["restart"])).not.toBeNull();
  expect(refusal(["rpc", "updateSettings"])).not.toBeNull();
  expect(refusal(["fx", "set", "masterGain", "9"])).not.toBeNull();
  expect(refusal("nodes")).not.toBeNull();
});

test("mute must name its state, because a bare mute toggles", () => {
  expect(refusal(["mute", "66"])).not.toBeNull();
  expect(refusal(["mute", "66", "toggle"])).not.toBeNull();
  expect(refusal(["mute", "66", "off"])).toBeNull();
});
