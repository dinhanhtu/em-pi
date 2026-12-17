// Which answer a permission dialog's row sends, shared by the phone's panel and the text client.

import type { Approval } from "./types.ts";

export const isDeny = (label: string): boolean => /^(deny|no|reject)\b/i.test(label);

/** The first row approves and a Deny/No/Reject row denies, whatever its position; any other row is sent by its index. */
export const choiceOf = (a: Approval, i: number): "approve" | "deny" | number => (i === 0 ? "approve" : isDeny(a.options[i]!) ? "deny" : i);
