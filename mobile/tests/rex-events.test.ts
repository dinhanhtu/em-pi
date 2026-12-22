import { describe, expect, test } from "bun:test";
import { blockOfLine, parseRexEvent, startRexEvents, type Stream } from "../rex-events.ts";

const block = (name: string, extra = "") =>
  `{"type":"session_event","payload":{"session_id":"session:x","event":{"type":"block_event","payload":{"block_id":"block:a-aea99b","creator_name":"com.superlogical.terminal","name":"${name}","payload":{${extra}}}}}}`;

describe("parseRexEvent", () => {
  test("an agent finishing, asking or ringing is attention", () => {
    expect(parseRexEvent(block("program_status_changed", '"id":""'))).toEqual({ kind: "attention" });
    expect(parseRexEvent(block("desktop_notification", '"title":"","body":"done"'))).toEqual({ kind: "attention" });
    expect(parseRexEvent(block("bell"))).toEqual({ kind: "attention" });
  });
  test("a foreground program change is process, panes coming and going are layout", () => {
    expect(parseRexEvent(block("process_changed"))).toEqual({ kind: "process" });
    expect(parseRexEvent('{"type":"session_created","payload":{}}')).toEqual({ kind: "layout" });
    expect(parseRexEvent('{"type":"session_event","payload":{"event":{"type":"block_closed","payload":{}}}}')).toEqual({ kind: "layout" });
  });
  test("title spinners, client joins and junk are ignored", () => {
    expect(parseRexEvent(block("title_changed", '"title":"π ⠋ work"'))).toBeNull();
    expect(parseRexEvent('{"type":"session_event","payload":{"event":{"type":"client_connected","payload":{}}}}')).toBeNull();
    expect(parseRexEvent('{"type":"client_joined","payload":{}}')).toBeNull();
    expect(parseRexEvent("not json")).toBeNull();
  });
});

describe("startRexEvents", () => {
  test("hears signals split across chunks, and reconnects after the stream ends", async () => {
    const heard: string[] = [];
    const enc = new TextEncoder();
    const line = block("bell") + "\n";
    let opened = 0;
    const open = (): Stream => {
      opened++;
      return {
        out: new ReadableStream({
          start(c) {
            c.enqueue(enc.encode(line.slice(0, 40)));
            c.enqueue(enc.encode(line.slice(40) + block("title_changed") + "\n"));
            c.close();
          },
        }),
        exited: Promise.resolve(0),
      };
    };
    startRexEvents((s) => heard.push(s.kind), open, 20);
    await Bun.sleep(120);
    expect(opened).toBeGreaterThan(1);
    expect(heard.length).toBe(opened);
    expect(new Set(heard)).toEqual(new Set(["attention"]));
  });
});

describe("blockOfLine", () => {
  test("is the short id of the block an event is about", () => {
    expect(blockOfLine(block("title_changed"))).toBe("aea99b");
    expect(blockOfLine('{"type":"session_created","payload":{}}')).toBeNull();
  });
});
