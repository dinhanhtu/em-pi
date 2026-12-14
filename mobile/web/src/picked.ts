/** The files a picker handed over, copied out and the box emptied at once. The box keeps its selection until it is cleared, and
 *  a browser sends no change event when the same file is picked again, so clearing only after the (slow) upload made a second
 *  pick of one picture do nothing while the first was still going up. The copy matters: emptying the box empties its live list. */
export function takePicked(input: { files: ArrayLike<File> | null; value: string }): File[] {
  const picked = Array.from(input.files ?? []);
  input.value = "";
  return picked;
}
