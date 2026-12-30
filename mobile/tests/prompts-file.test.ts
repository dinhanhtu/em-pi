import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agyLineParser } from "../agy-transcript.ts";
import { claudeLineParser } from "../claude-transcript.ts";
import { lastPromptFromFile, lastPromptIn } from "../prompts.ts";

describe("lastPrompt for claude and agy transcripts", () => {
  test("extracts latest user prompt from claude transcript, skipping meta, sidechain and injected turns", () => {
    const lines = [
      JSON.stringify({ type: "user", uuid: "1", message: { content: "First real prompt\nsecond line" } }),
      JSON.stringify({ type: "assistant", uuid: "2", message: { content: [{ type: "text", text: "ok" }] } }),
      JSON.stringify({ type: "user", uuid: "3", isMeta: true, message: { content: "Meta ignored" } }),
      JSON.stringify({ type: "user", uuid: "4", isSidechain: true, message: { content: "Sidechain ignored" } }),
      JSON.stringify({ type: "user", uuid: "5", message: { content: "<command-name>ignored</command-name>" } }),
      JSON.stringify({ type: "user", uuid: "6", message: { content: [{ type: "text", text: "\nLatest claude ask\nmore detail" }] } }),
      JSON.stringify({ type: "assistant", uuid: "7", message: { content: [{ type: "text", text: "working" }] } }),
    ].join("\n");
    expect(lastPromptIn(lines, claudeLineParser("sess-1"), '"type":"user"')).toBe("Latest claude ask");
  });

  test("extracts latest USER_INPUT prompt from agy transcript and unwraps USER_REQUEST", () => {
    const lines = [
      JSON.stringify({ step_index: 0, type: "USER_INPUT", content: "<USER_REQUEST>\nOlder task\n</USER_REQUEST>" }),
      JSON.stringify({ step_index: 1, type: "PLANNER_RESPONSE", content: "Done." }),
      JSON.stringify({ step_index: 2, type: "USER_INPUT", content: "Context header\n<USER_REQUEST>\n\nFix lastPrompt bug\nExtra line\n</USER_REQUEST>" }),
      JSON.stringify({ step_index: 3, type: "SYSTEM_MESSAGE", content: "Should be ignored" }),
    ].join("\n");
    expect(lastPromptIn(lines, agyLineParser("conv-1"), '"USER_INPUT"')).toBe("Fix lastPrompt bug");
  });

  test("lastPromptFromFile reads and caches updates from disk, truncating to 160 chars", () => {
    const dir = mkdtempSync(join(tmpdir(), "prompt-file-"));
    const file = join(dir, "transcript.jsonl");
    try {
      const long = "A".repeat(200);
      writeFileSync(
        file,
        JSON.stringify({ step_index: 0, type: "USER_INPUT", content: `<USER_REQUEST>\n${long}\n</USER_REQUEST>` }) + "\n",
      );
      expect(lastPromptFromFile(file, agyLineParser("conv-2"), '"USER_INPUT"')).toBe("A".repeat(160));
      // Appending only an assistant reply preserves the earlier user prompt.
      writeFileSync(
        file,
        JSON.stringify({ step_index: 0, type: "USER_INPUT", content: `<USER_REQUEST>\n${long}\n</USER_REQUEST>` }) +
          "\n" +
          JSON.stringify({ step_index: 1, type: "PLANNER_RESPONSE", content: "Replying now" }) +
          "\n",
      );
      expect(lastPromptFromFile(file, agyLineParser("conv-2"), '"USER_INPUT"')).toBe("A".repeat(160));
      expect(lastPromptFromFile(join(dir, "missing.jsonl"), agyLineParser("conv-2"), '"USER_INPUT"')).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
