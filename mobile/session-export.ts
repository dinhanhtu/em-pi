// `GET /api/sessions/:id?export=md[&max=<bytes>][&download=1]`: the conversation as Markdown, as JSON for copying or as a file.

import { agyDir, findAgyConversation } from "./agy-sessions.ts";
import { agyPage } from "./agy-history.ts";
import { agyLineParser } from "./agy-transcript.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { findClaudeSession } from "./claude-sessions.ts";
import { resolveOmpChild } from "./omp-subagents.ts";
import { findSessionFile, readHeader } from "./sessions.ts";
import { exportMarkdown, whole, type ReadBack } from "./transcript-export.ts";
import { parseLine, readPage } from "./transcript.ts";

const fileName = (title: string): string => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "session"}.md`;

/** Null when there is no such session. */
export async function exportSession(rawId: string, url: URL): Promise<Response | null> {
  const ompChild = resolveOmpChild(rawId);
  const ompFile = ompChild?.file ?? findSessionFile(rawId);
  const claude = ompFile ? null : findClaudeSession(rawId);
  const agy = ompFile || claude ? null : findAgyConversation(rawId);
  let read: ReadBack;
  let title: string;
  let project: string;
  if (ompFile) {
    const head = await readHeader({ file: ompFile, mtime: 0, size: 0 });
    [title, project] = [ompChild?.name ?? head?.title ?? "", head?.project ?? ""];
    read = (before) => readPage(ompFile, before, 100, whole(parseLine));
  } else if (claude) {
    [title, project] = [claude.title, claude.project];
    read = (before) => readPage(claude.file, before, 100, whole(claudeLineParser(rawId)));
  } else if (agy) {
    [title, project] = [agy.title, agy.project];
    const parser = whole(agyLineParser(rawId));
    read = (before) => agyPage(rawId, before, 100, parser, agyDir());
  } else return null;
  const max = Number(url.searchParams.get("max"));
  const out = await exportMarkdown(read, title, project, Number.isFinite(max) && max > 0 ? max : undefined);
  if (url.searchParams.get("download") !== "1") return Response.json({ ok: true, ...out });
  return new Response(out.text, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${fileName(title)}"`, "cache-control": "no-store" } });
}
