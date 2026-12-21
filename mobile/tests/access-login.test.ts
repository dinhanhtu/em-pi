import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handlePairing } from "../pair-routes.ts";
import { accessEmail, type AccessConfig } from "../access-login.ts";

const config: AccessConfig = { team: "t.cloudflareaccess.com", aud: "aud1", emails: ["Me@Example.com"] };
const NOW = 1_700_000_000_000;
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const pair = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };

async function token(claims: Record<string, unknown>, signer = pair.privateKey, kid = "k1"): Promise<Request> {
  const body = `${enc({ alg: "RS256", kid })}.${enc({ iss: `https://${config.team}`, aud: ["aud1"], email: "me@example.com", exp: NOW / 1000 + 60, ...claims })}`;
  const sig = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signer, new TextEncoder().encode(body))).toString("base64url");
  return new Request("https://x/access-login", { headers: { "cf-access-jwt-assertion": `${body}.${sig}` } });
}
const check = (req: Request) => accessEmail(req, config, async () => [jwk], NOW);

describe("Cloudflare Access sign-in", () => {
  test("a token signed by the team's key for this app and the owner's email passes", async () => {
    expect(await check(await token({}))).toBe("me@example.com");
  });

  test("a request with no token, or one signed by another key, is refused", async () => {
    expect(await check(new Request("https://x/access-login"))).toBeNull();
    const other = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    expect(await check(await token({}, other.privateKey))).toBeNull();
  });

  test("an expired token, another app's audience, another issuer or another email is refused", async () => {
    expect(await check(await token({ exp: NOW / 1000 - 1 }))).toBeNull();
    expect(await check(await token({ aud: ["other"] }))).toBeNull();
    expect(await check(await token({ iss: "https://evil.cloudflareaccess.com" }))).toBeNull();
    expect(await check(await token({ email: "x@example.com" }))).toBeNull();
  });

  test("a key list that cannot be fetched is a refusal", async () => {
    const req = await token({});
    expect(await accessEmail(req, config, async () => { throw new Error("down"); }, NOW)).toBeNull();
  });
});

describe("/access-login", () => {
  const route = (dir: string) => handlePairing(new Request("https://x/access-login"), new URL("https://x/access-login"), "master", dir);

  test("does not exist until the sign-in is set up", async () => {
    const dir = mkdtempSync(join(tmpdir(), "access-"));
    expect((await route(dir))?.status).toBe(404);
    rmSync(dir, { recursive: true });
  });

  test("refuses a request Access did not vouch for", async () => {
    const dir = mkdtempSync(join(tmpdir(), "access-"));
    writeFileSync(join(dir, "access.json"), JSON.stringify(config));
    const res = await route(dir);
    expect(res?.status).toBe(403);
    expect(res?.headers.get("set-cookie")).toBeNull();
    rmSync(dir, { recursive: true });
  });
});
