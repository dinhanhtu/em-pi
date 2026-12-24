// Where a vim motion or text object lands on one line of text, for the message box's editor (line-edit.ts).

/** `to` is where the cursor goes; `inc`: an operator takes the character at `to` too (vim's inclusive motions). */
export interface Hit {
  to: number;
  inc: boolean;
}

export interface Find {
  k: "f" | "F" | "t" | "T";
  c: string;
}

const wordy = /[\p{L}\p{N}_]/u;

/** 0 blank, 1 word character, 2 punctuation; `big` (W, B, E) lets everything that is not blank count as one class. */
export const cls = (c: string | undefined, big: boolean): number => (c === undefined || /\s/.test(c) ? 0 : big || wordy.test(c) ? 1 : 2);

/** `n` times a motion key; `op`: an operator waits for it, so the end of the line itself can be reached. Null: not a motion. */
export function motion(cs: string[], cur: number, k: string, n: number, op: boolean): Hit | null {
  const len = cs.length;
  const last = Math.max(0, len - 1);
  const big = k === "W" || k === "B" || k === "E";
  let i = cur;
  switch (k) {
    case "h":
    case "left":
      return { to: Math.max(0, cur - n), inc: false };
    case "l":
    case "right":
    case " ":
      return { to: Math.min(op ? len : last, cur + n), inc: false };
    case "0":
    case "home":
      return { to: 0, inc: false };
    case "^": {
      let j = 0;
      while (j < last && cls(cs[j], false) === 0) j++;
      return { to: j, inc: false };
    }
    case "$":
    case "end":
      return { to: last, inc: true };
    case "w":
    case "W":
      for (let c = 0; c < n && i < len; c++) {
        const t = cls(cs[i], big);
        if (t) while (i < len && cls(cs[i], big) === t) i++;
        while (i < len && cls(cs[i], big) === 0) i++;
      }
      return { to: op ? i : Math.min(i, last), inc: false };
    case "e":
    case "E":
      for (let c = 0; c < n; c++) {
        if (i < last) i++;
        while (i < last && cls(cs[i], big) === 0) i++;
        const t = cls(cs[i], big);
        while (i < last && cls(cs[i + 1], big) === t) i++;
      }
      return { to: i, inc: true };
    case "b":
    case "B":
      for (let c = 0; c < n; c++) {
        if (i > 0) i--;
        while (i > 0 && cls(cs[i], big) === 0) i--;
        const t = cls(cs[i], big);
        while (i > 0 && cls(cs[i - 1], big) === t) i--;
      }
      return { to: i, inc: false };
    default:
      return null;
  }
}

/** The `n`th `f.c` / `F.c` / `t.c` / `T.c` from the cursor; `repeat` (; and ,) steps over a character `t` already stands next to. */
export function findMove(cs: string[], cur: number, f: Find, n: number, repeat: boolean): Hit | null {
  const step = f.k === "f" || f.k === "t" ? 1 : -1;
  const till = f.k === "t" || f.k === "T";
  let i = cur + step;
  if (repeat && till && cs[i] === f.c) i += step;
  for (let left = n; i >= 0 && i < cs.length; i += step) {
    if (cs[i] === f.c && --left === 0) return { to: till ? i - step : i, inc: step === 1 };
  }
  return null;
}

/** `iw`/`aw`: the run of one class under the cursor, and for `aw` the blanks after it (before it when none follow). */
export function wordObject(cs: string[], cur: number, around: boolean, big: boolean): [number, number] {
  const len = cs.length;
  if (!len) return [0, 0];
  const c = cls(cs[cur], big);
  let a = cur;
  let b = cur + 1;
  while (a > 0 && cls(cs[a - 1], big) === c) a--;
  while (b < len && cls(cs[b], big) === c) b++;
  if (!around) return [a, b];
  if (c === 0) {
    const next = cls(cs[b], big);
    while (b < len && next !== 0 && cls(cs[b], big) === next) b++;
  } else if (cls(cs[b], big) === 0 && b < len) while (b < len && cls(cs[b], big) === 0) b++;
  else while (a > 0 && cls(cs[a - 1], big) === 0) a--;
  return [a, b];
}
