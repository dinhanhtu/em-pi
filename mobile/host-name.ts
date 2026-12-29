// The machine the panes run on, named as the person knows it: "travis", not "travis.lan".

import { hostname } from "node:os";

/** The first label of a host name; an IP address, whose first label is only a number, is returned whole. */
export function shortHost(name: string): string {
  const first = name.trim().split(".")[0] ?? "";
  return first && !/^\d+$/.test(first) ? first : name.trim();
}

/** This machine's short name, read once: a host does not rename itself while the server runs. */
export const hostName = shortHost(hostname());
