import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseServe, tailnetUrl } from "../tailnet-url.ts";

const serve = JSON.stringify({
  Web: {
    "box.tail1.ts.net:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:4790" } } },
    "box.tail1.ts.net:7297": { Handlers: { "/": { Proxy: "unix:/run/rex/serve.sock" } } },
    "box.tail1.ts.net:9322": { Handlers: { "/": { Proxy: "http://127.0.0.1:9322" } } },
  },
});

describe("the tailnet address", () => {
  test("is the https serve entry on 443 that proxies to this server's port", () => {
    expect(parseServe(serve, 4790)).toBe("https://box.tail1.ts.net");
  });

  test("is none when the entry on 443 is another app, or the output is not JSON", () => {
    expect(parseServe(serve, 4791)).toBeNull(); // 9322's entry is not on 443
    expect(parseServe("not json", 4790)).toBeNull();
    expect(parseServe("{}", 4790)).toBeNull();
  });

  test("a configured address wins and loses its trailing slash", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tailnet-"));
    writeFileSync(join(dir, "tailnet-url"), "https://pc.tail2.ts.net/\n");
    expect(await tailnetUrl(dir)).toBe("https://pc.tail2.ts.net");
  });
});
