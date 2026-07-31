import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync, spawnSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

interface PipelineStage {
  id: string;
  skill: string;
  description?: string;
  gate?: string | null;
  isolation?: "shared" | "worktree" | "fresh";
  dependsOn?: string[];
}

interface PipelineConfig {
  name: string;
  stages: PipelineStage[];
  sharedMcp?: string;
  defaults?: { timeout?: number; costCap?: number };
}

function loadPipeline(cwd: string): PipelineConfig | null {
  const path = join(cwd, "pipeline.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return null;
  }
}

function resolveStageOrder(stages: PipelineStage[]): PipelineStage[] {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const visited = new Set<string>();
  const order: PipelineStage[] = [];

  function visit(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    const stage = byId.get(id);
    if (!stage) return;
    for (const dep of stage.dependsOn ?? []) visit(dep);
    order.push(stage);
  }

  for (const s of stages) visit(s.id);
  return order;
}

function runGate(gate: string, cwd: string): boolean {
  const result = spawnSync("bash", ["-c", gate], { cwd, encoding: "utf-8" });
  return result.status === 0;
}

export default function (pi: ExtensionAPI) {
  // /pipeline run <slug> [--from <stage>] [--only <stage>]
  pi.registerCommand("pipeline", {
    description: "Run the SDD pipeline DAG for a feature slug",
    handler: async (args, ctx) => {
      const cwd = process.cwd();
      const pipeline = loadPipeline(cwd);

      if (!pipeline) {
        ctx.ui.notify("No pipeline.json found in current directory", "warning");
        return;
      }

      const parts = (args ?? "").trim().split(/\s+/);
      const subcommand = parts[0];

      if (subcommand === "list") {
        const lines = ["## Pipeline stages\n"];
        for (const s of pipeline.stages) {
          const deps = s.dependsOn?.length ? ` (after: ${s.dependsOn.join(", ")})` : "";
          lines.push(`- **${s.id}** — /skill:${s.skill}${deps}`);
          if (s.description) lines.push(`  ${s.description}`);
        }
        await pi.sendUserMessage(lines.join("\n"), { role: "assistant" });
        return;
      }

      if (subcommand === "run") {
        const slug = parts[1];
        if (!slug) {
          ctx.ui.notify("Usage: /pipeline run <slug> [--from <stage>] [--only <stage>]", "warning");
          return;
        }

        const fromIdx = parts.indexOf("--from");
        const onlyIdx = parts.indexOf("--only");
        const fromStage = fromIdx !== -1 ? parts[fromIdx + 1] : null;
        const onlyStage = onlyIdx !== -1 ? parts[onlyIdx + 1] : null;

        let stages = resolveStageOrder(pipeline.stages);

        if (onlyStage) {
          stages = stages.filter((s) => s.id === onlyStage);
        } else if (fromStage) {
          const idx = stages.findIndex((s) => s.id === fromStage);
          if (idx === -1) {
            ctx.ui.notify(`Stage '${fromStage}' not found in pipeline`, "error");
            return;
          }
          stages = stages.slice(idx);
        }

        ctx.ui.notify(
          `Running pipeline '${pipeline.name}' for ${slug} (${stages.length} stages)`,
          "info"
        );

        const results: { stage: string; status: "ok" | "failed" | "gate-failed" }[] = [];

        for (const stage of stages) {
          await pi.sendUserMessage(
            `## Pipeline stage: ${stage.id}\n\nRun /skill:${stage.skill} ${slug}\n\n` +
              `Isolation: ${stage.isolation ?? "shared"}\n` +
              (stage.description ? `\n${stage.description}` : "") +
              `\n\nWhen done, reply with "STAGE_DONE: ${stage.id}" so the pipeline can advance.`,
            { role: "user" }
          );

          // After skill completes, run gate if present
          if (stage.gate) {
            const gateCmd = stage.gate.replace(/\$SLUG/g, slug);
            const passed = runGate(gateCmd, cwd);
            if (!passed) {
              ctx.ui.notify(
                `Gate failed for stage '${stage.id}': ${gateCmd}`,
                "error"
              );
              results.push({ stage: stage.id, status: "gate-failed" });
              break;
            }
          }

          results.push({ stage: stage.id, status: "ok" });
        }

        // Summary
        const lines = [`## Pipeline run complete — ${slug}\n`];
        for (const r of results) {
          const icon = r.status === "ok" ? "✓" : "✗";
          lines.push(`${icon} ${r.stage} [${r.status}]`);
        }
        const pending = stages.slice(results.length);
        for (const s of pending) lines.push(`  ${s.id} [skipped]`);

        await pi.sendUserMessage(lines.join("\n"), { role: "assistant" });
        return;
      }

      // Default: show help
      await pi.sendUserMessage(
        "## /pipeline usage\n\n" +
          "- `/pipeline list` — show all stages\n" +
          "- `/pipeline run <slug>` — run full pipeline for a feature\n" +
          "- `/pipeline run <slug> --from <stage>` — resume from a stage\n" +
          "- `/pipeline run <slug> --only <stage>` — run one stage only\n",
        { role: "assistant" }
      );
    },
  });

  // Notify on session start if pipeline.json is present
  pi.on("session_start", async (_event, ctx) => {
    const cwd = process.cwd();
    if (existsSync(join(cwd, "pipeline.json"))) {
      const pipeline = loadPipeline(cwd);
      if (pipeline) {
        ctx.ui.notify(
          `em-pi pipeline loaded: ${pipeline.name} (${pipeline.stages.length} stages) — /pipeline list`,
          "info"
        );
      }
    }
  });
}
