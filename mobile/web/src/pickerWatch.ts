export const PICKER_SILENT = "No picker appeared. The browser may be holding an old one open: reload the app, then try again.";

interface Source {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

/** A tap on Attach that opens nothing looks exactly like a slow picker, so a person taps again, a dozen times in four seconds (the usage
 *  log's rage taps). A picker that opened always leaves a trace within a moment: the window loses focus, the page hides, or the
 *  box answers (a file or a cancel). With none of those by `ms`, `onSilent` runs once; Chrome keeps refusing a second picker
 *  when the first never reported back, and only a reload frees it. */
export function watchPicker(src: { win: Source; doc: Source; input: Source }, ms: number, onSilent: () => void): void {
  const signs: [Source, string][] = [[src.win, "blur"], [src.doc, "visibilitychange"], [src.input, "cancel"], [src.input, "change"]];
  const stop = () => {
    clearTimeout(timer);
    for (const [s, type] of signs) s.removeEventListener(type, stop);
  };
  const timer = setTimeout(() => {
    stop();
    onSilent();
  }, ms);
  for (const [s, type] of signs) s.addEventListener(type, stop);
}
