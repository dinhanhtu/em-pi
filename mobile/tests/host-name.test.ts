import { describe, expect, test } from "bun:test";
import { shortHost } from "../host-name.ts";

describe("shortHost", () => {
  test("drops the domain and keeps a bare name", () => {
    expect(shortHost("travis.lan")).toBe("travis");
    expect(shortHost("travis")).toBe("travis");
    expect(shortHost(" pi.tail1234.ts.net \n")).toBe("pi");
  });
  test("an IP address is not cut to its first number", () => {
    expect(shortHost("100.89.17.83")).toBe("100.89.17.83");
  });
});
