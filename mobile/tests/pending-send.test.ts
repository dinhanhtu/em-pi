import { afterEach, describe, expect, test } from "bun:test";
import { dropSend, pendingSends, queueSend, resetPendingSends, sendNow } from "../web/src/pendingSend.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
afterEach(resetPendingSends);

describe("queueSend", () => {
  test("sends after the delay when nobody undoes it, then leaves the list", async () => {
    let sent = 0;
    queueSend("%1", "em", "go on", async () => void sent++, 20);
    expect(sent).toBe(0);
    expect(pendingSends()).toHaveLength(1);
    await wait(60);
    expect(sent).toBe(1);
    expect(pendingSends()).toHaveLength(0);
  });
  test("an undo before the delay means it is never sent", async () => {
    let sent = 0;
    queueSend("%1", "em", "go on", async () => void sent++, 20);
    dropSend(pendingSends()[0]!.id);
    await wait(60);
    expect(sent).toBe(0);
    expect(pendingSends()).toHaveLength(0);
  });
  test("a second tap on a pane that already waits does not send twice", async () => {
    let sent = 0;
    queueSend("%1", "em", "go on", async () => void sent++, 20);
    queueSend("%1", "em", "go on", async () => void sent++, 20);
    await wait(60);
    expect(sent).toBe(1);
  });
  test("a send that fails stays in the list with its reason until dismissed", async () => {
    queueSend("%1", "em", "go on", async () => { throw new Error("Pane no longer exists."); }, 10);
    await wait(40);
    expect(pendingSends().map((i) => [i.state, i.error])).toEqual([["failed", "Pane no longer exists."]]);
    dropSend(pendingSends()[0]!.id);
    expect(pendingSends()).toHaveLength(0);
  });
  test("send now goes out at once and the original timer does not send it a second time", async () => {
    let sent = 0;
    queueSend("%1", "em", "go on", async () => void sent++, 40);
    sendNow(pendingSends()[0]!.id);
    await wait(10);
    expect(sent).toBe(1);
    expect(pendingSends()).toHaveLength(0);
    await wait(60);
    expect(sent).toBe(1);
  });
  test("send now on a send that was undone sends nothing", async () => {
    let sent = 0;
    queueSend("%1", "em", "go on", async () => void sent++, 20);
    const id = pendingSends()[0]!.id;
    dropSend(id);
    sendNow(id);
    await wait(50);
    expect(sent).toBe(0);
  });
});
