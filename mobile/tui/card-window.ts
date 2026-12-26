/** The cards of a list that are shown in `rows` rows: cards differ in height, so a window made for equal ones (`from`) is moved on until the selected card is whole. */
export function cardWindow(cards: string[][], sel: number, from: number, rows: number): string[] {
  let start = from;
  while (start < sel && cards.slice(start, sel + 1).reduce((n, c) => n + c.length, 0) > rows) start++;
  const out: string[] = [];
  for (let i = start; i < cards.length && out.length + cards[i]!.length <= rows; i++) out.push(...cards[i]!);
  if (!out.length) out.push(...cards[start]!.slice(0, rows));
  return out;
}
