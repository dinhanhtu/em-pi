import { expect, test } from "bun:test";
import { pinChoices } from "../pane-account.ts";
import { paneAccountPin } from "../pane-pin.ts";
import type { QuotaSnapshot } from "../quota.ts";

const w = [{ key: "5h" as const, remaining: 97, resetsAt: null }];
const snap: QuotaSnapshot = {
  fetchedAt: 1,
  providers: [
    { id: "claude", label: "Claude", accountId: "c0", windows: w },
    { id: "omp-0", label: "omp dept-3", accountId: "a1", email: "leon+dept-3@vinova.sg", windows: w },
    { id: "omp-1", label: "omp #2", accountId: "a2", windows: w },
  ],
};

test("accounts are pinned by email, else by account id", () => {
  expect(pinChoices(snap).map((c) => c.value)).toEqual(["c0", "leon+dept-3@vinova.sg", "a2"]);
});

test("an account the quota cache does not list is refused before any pane is touched", async () => {
  const r = await paneAccountPin("%1", "x@evil.test; rm -rf /", snap);
  expect(r).toMatchObject({ ok: false, status: 400 });
});
