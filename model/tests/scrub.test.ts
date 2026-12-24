import { describe, expect, test } from "bun:test";
import { leaks, scrub } from "../data/scrub.ts";

const O = { projects: { "koufu-v1": "projectA", koufu: "projectA" }, names: ["Nguyen Van An"] };

describe("scrub", () => {
  test("removes keys, tokens, emails, hosts and addresses", () => {
    const raw = [
      "curl -H 'Authorization: Bearer abcdefghijklmnop1234' https://x.example",
      "key sk-proj-AbCdEf1234567890abcd and mail a.b@vinova.sg",
      "ssh travis@laptop.tail1234.ts.net at 100.89.17.83 or 192.168.1.5",
      "password=hunter2hunter2 and token: abcdef123456",
    ].join("\n");
    const out = scrub(raw);
    for (const s of ["abcdefghijklmnop1234", "sk-proj", "a.b@vinova.sg", "ts.net", "100.89.17.83", "192.168.1.5", "hunter2", "abcdef123456"]) expect(out).not.toContain(s);
    expect(leaks(out)).toEqual([]);
  });

  test("a JWT and a private key block are one placeholder each", () => {
    expect(scrub("t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk1234 end")).toBe("t <jwt> end");
    expect(scrub("-----BEGIN RSA PRIVATE KEY-----\nMIIB\nabc\n-----END RSA PRIVATE KEY-----")).toBe("<key>");
  });

  test("a project is renamed however the person writes it, and only as a whole word", () => {
    expect(scrub("fix Koufu_v1 and koufu v1, then koufu-v1/src", O)).toBe("fix projectA and projectA, then projectA/src");
    expect(scrub("koufuko and mykoufu stay", O)).toBe("koufuko and mykoufu stay");
    expect(scrub("ask Nguyen Van An", O)).toBe("ask <name>");
  });

  test("the home folder user is hidden and the result does not flag itself", () => {
    const out = scrub("open /home/travis/Develop/em-pi/x.ts");
    expect(out).toBe("open /home/user/Develop/em-pi/x.ts");
    expect(leaks(out)).toEqual([]);
  });

  test("a client word inside a longer word takes the whole word with it", () => {
    const o = { terms: ["kfusion", "travis"] };
    expect(scrub("see kfusiondev.example.sg and travisdinh/min", o)).toBe("see <client> and <client>");
    expect(leaks("kfusiondev", o)).toEqual(["kfusiondev"]);
  });

  test("a link is not kept: its path carries names the rules cannot list", () => {
    expect(scrub("move https://github.com/someone/secret-repo/releases now")).toBe("move <url> now");
  });

  test("dates, pane ids and ordinary long paths are left alone", () => {
    const text = "at 2026-12-22 16:15:34 pane %42 mobile/web/src/ui/ApprovalPanelFooterButtonRow/index";
    expect(scrub(text)).toBe(text);
  });

  test("leaks names what a rule missed, so an export can stop", () => {
    expect(leaks("still koufu here", O)).toEqual(["koufu"]);
    expect(leaks("a@b.co")).toEqual(["a@b.co"]);
  });

  test("a password written as a word, and any talk about one, does not get exported", () => {
    expect(scrub("accounts use Test@1234 to log in")).toBe("accounts use <secret> to log in");
    expect(leaks("all accounts share one password")).toEqual(["password"]);
    expect(leaks("the api key is rotated monthly")).toEqual(["api key"]);
    expect(leaks("run the tests and report")).toEqual([]);
  });
});
