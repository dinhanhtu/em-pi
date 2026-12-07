// The `ask` tool for an agent a routine started. omp has none when there is no terminal to show it on, so a clarifying question (an
// SDD clarify step, "which of these?") was guessed. Inside a routine step this registers a tool of the same shape; each question
// becomes a gate on the phone, with its options, and the agent gets the answer.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "./tools/utils.ts";
import { type Env, type StepGates, openGate, stepGates, waitForAnswer, waitMinutes } from "./routine-gate.ts";

const OTHER_ID = "other";
const OTHER_LABEL = "Something else (I will type it)";

export interface Question {
  id: string;
  question: string;
  header?: string;
  options: { label: string; description?: string }[];
  multi?: boolean;
  recommended?: number;
}

/** What the agent is told for one question; the same words whichever way it was answered. */
const said = (q: Question, how: string): string => `${q.id}: ${q.question}\n  ${how}`;

async function askOne(at: StepGates, q: Question, env: Env, signal: AbortSignal | undefined): Promise<string> {
  const minutes = waitMinutes(env);
  const options = q.options.map((o, i) => ({ id: `o${i + 1}`, label: `${o.label}${q.recommended === i ? " (Recommended)" : ""}`, detail: o.description }));
  const id = openGate(at, { title: q.header ? `${q.header}: ${q.question}` : q.question, body: "An agent working for the routine asks.", options: [...options, { id: OTHER_ID, label: OTHER_LABEL }], multi: q.multi === true }, Date.now(), minutes);
  const a = await waitForAnswer(at, id, { timeoutMs: minutes * 60_000, signal });
  if (a.kind === "none") {
    const fallback = q.recommended !== undefined ? ` The recommended option was "${q.options[q.recommended]?.label}": use it, or the safest one, and say what you assumed.` : " Choose the safest option yourself and say what you assumed.";
    return said(q, `Nobody answered within ${minutes} minutes.${fallback}`);
  }
  const chosen = a.selected.filter((s) => s !== OTHER_ID).map((s) => q.options[Number(s.slice(1)) - 1]?.label).filter((l): l is string => l !== undefined);
  if (!a.selected.includes(OTHER_ID)) return said(q, `The person selected: ${chosen.map((l) => `"${l}"`).join(", ")}`);
  // "Something else" is typed on a second gate, because a gate is either chosen from or typed into.
  const typedId = openGate(at, { title: q.question, body: "Type your answer.", options: [], text: { max: 2000, placeholder: "Your answer" } }, Date.now(), minutes);
  const t = await waitForAnswer(at, typedId, { timeoutMs: minutes * 60_000, signal });
  if (t.kind === "none") return said(q, `The person chose to type an answer but nobody did within ${minutes} minutes.${chosen.length ? ` They also selected: ${chosen.map((l) => `"${l}"`).join(", ")}.` : ""} Choose the safest option yourself and say what you assumed.`);
  return said(q, `${chosen.length ? `The person selected: ${chosen.map((l) => `"${l}"`).join(", ")}; and ` : "The person "}wrote: ${t.text ?? ""}`);
}

export default function emRoutineAsk(pi: ExtensionAPI): void {
  const at = stepGates();
  if (!at) return;
  pi.registerTool({
    name: "ask",
    label: "Ask the person",
    description:
      "Ask the person a question and wait for the answer. They read it on their phone, with the options below it; they can also type their own answer. Use it when the work cannot go on without a choice, and for SDD clarifications. Prefer a recommended option.",
    promptSnippet: "ask(questions)",
    promptGuidelines: [
      "Ask only what you cannot decide yourself; every question waits for a person, and nobody may answer for a long while.",
      "Give each question 2 to 5 options, and set recommended to the one you would pick.",
    ],
    parameters: Type.Object({
      questions: Type.Array(
        Type.Object({
          id: Type.String({ description: "question id" }),
          question: Type.String({ description: "question text" }),
          header: Type.Optional(Type.String({ description: "short label shown before the question" })),
          options: Type.Array(Type.Object({ label: Type.String(), description: Type.Optional(Type.String()) }), { description: "available options" }),
          multi: Type.Optional(Type.Boolean({ description: "allow several to be selected" })),
          recommended: Type.Optional(Type.Number({ description: "index of the recommended option" })),
        }),
        { minItems: 1, maxItems: 6 },
      ),
    }),
    execute: async (_id, params, signal) => {
      const out: string[] = [];
      for (const q of params.questions as Question[]) out.push(await askOne(at, q, process.env, signal));
      return text(out.join("\n"));
    },
  });
}
