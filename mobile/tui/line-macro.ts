// `q{reg}` records the keys typed in the message box into a register until the next `q`; `@{reg}` plays it back (`@@` the last one).

import { reset, type Edit } from "./line-state.ts";

export { newMacros, type Macros } from "./line-state.ts";

/**
 * Offers a key to the macro commands. "eaten": they used it up. Keys to play: the caller feeds them in, `n` times.
 * Anything else: not theirs; it is noted for the macro being recorded.
 */
export function macroKey(ed: Edit, k: string): "eaten" | { keys: string[]; n: number } | undefined {
  if (ed.mw) {
    const w = ed.mw;
    ed.mw = null;
    const name = w === "@" && k === "@" ? ed.macros.last : k;
    if (!/^[a-z0-9]$/.test(name)) return reset(ed), "eaten";
    if (w === "q") return (ed.mrec = { name, keys: [] }), "eaten";
    const n = Number(ed.count) || 1;
    if (ed.mrec && ed.count) ed.mrec.keys.splice(-ed.count.length); // the digits of its count were noted as plain keys
    reset(ed);
    ed.macros.last = name;
    const keys = ed.macros.keys[name] ?? [];
    for (let i = 0; i < n; i++) ed.mrec?.keys.push(...keys); // a macro recorded while another plays holds what that played
    return { keys, n };
  }
  if (ed.mode === "normal" && !ed.op && !ed.pend) {
    if (k === "q" && ed.mrec) return (ed.macros.keys[ed.mrec.name] = ed.mrec.keys), (ed.mrec = null), "eaten";
    if (k === "q" || k === "@") {
      if (k === "q") reset(ed);
      return (ed.mw = k), "eaten";
    }
  }
  ed.mrec?.keys.push(k);
}
