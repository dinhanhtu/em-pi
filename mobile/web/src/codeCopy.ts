/** What a code block's Copy puts on the clipboard: the code itself, without the newline that only closes the fence. Null when there is nothing to copy. */
export function codeToCopy(code: string): string | null {
  const text = code.replace(/\r?\n$/, "");
  return text.trim() ? text : null;
}
