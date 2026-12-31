// The cases that need no catalog sentence: opening a doc, and the two ways to say "I cannot act on that".

import type { Case } from "./case.ts";
import { DOC_TITLES, makeScene, pick } from "./label.ts";

const SHOW = ["open the {d} doc", "show me {d}", "where is {d} written down", "pull up the {d} page", "read me the {d} notes", "mở tài liệu {d}", "cho xem {d}", "{d} doc đâu rồi", "what does the {d} doc say", "any notes on {d}?", "i need the {d} page", "{d} docs please", "let me read about {d}", "is there a page for {d}", "cho tôi đọc tài liệu {d}", "tài liệu {d} nói gì", "mở trang {d} lên", "có doc nào về {d} không"];
const NOISE = ["hello", "good morning", "what time is it in tokyo", "recommend a movie", "how do i cook rice", "hi there", "are you a robot", "kể chuyện cười đi", "mấy giờ rồi", "bạn tên gì", "chào buổi sáng", "thời tiết hôm nay thế nào", "what's the weather in hanoi", "lol", "asdf qwer zxcv", "thanks", "who won the match", "tell me a joke", "???", "ok then", "hmm", "cảm ơn nhé", "hôm nay trời đẹp quá"];
const ADDRESS_ONLY = ["tell {p}", "ask {p}", "open {p}", "bảo {p}", "{p}", "start {p}", "nhờ {p} giúp"];

export function miscCases(n: number, r: () => number, prompts: readonly string[]): Case[] {
  const out: Case[] = [];
  for (let i = 0; i < n; i++) {
    const base = makeScene(r, prompts);
    const doc = pick(r, base.docs);
    out.push({ id: `d-${i}`, message: pick(r, SHOW).replace("{d}", doc.toLowerCase()), scene: base, expect: { do: "show", doc }, source: "template" });
    out.push({ id: `n-${i}`, message: pick(r, NOISE), scene: base, expect: { do: "ask", why: "not_understood" }, source: "template" });
    const p = pick(r, base.projects);
    out.push({ id: `a-${i}`, message: pick(r, ADDRESS_ONLY).replace("{p}", p), scene: base, expect: { do: "ask", why: "what_to_do" }, source: "template" });
  }
  return out;
}
