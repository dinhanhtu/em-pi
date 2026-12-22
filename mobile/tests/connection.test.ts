import { expect, test } from "bun:test";
import { connection } from "../web/src/connection.ts";

const PUB = "em-pi.ninosh.us";
const TAIL = "travis.tail1.ts.net";

test("the tailnet name or a tailnet address is Tailscale; the public host is the tunnel", () => {
  expect(connection(TAIL, PUB, TAIL).route).toBe("tailnet");
  expect(connection("100.75.207.49", PUB, TAIL).route).toBe("tailnet");
  expect(connection(PUB, PUB, TAIL).route).toBe("public");
});

test("100.x outside Tailscale's range is not the tailnet", () => {
  expect(connection("100.200.1.1", PUB, TAIL).route).toBe("other");
  expect(connection("100.63.1.1", PUB, TAIL).route).toBe("other");
});

test("only the public route suggests the tailnet, and only when the server has one", () => {
  expect(connection(PUB, PUB, TAIL).hint).toContain(TAIL);
  expect(connection(PUB, PUB, null).hint).toBeNull();
  expect(connection(TAIL, PUB, TAIL).hint).toBeNull();
});

test("private and loopback addresses are named, other hosts are not guessed at", () => {
  expect(connection("192.168.88.101", PUB, TAIL).route).toBe("local");
  expect(connection("172.20.0.5", PUB, TAIL).route).toBe("local");
  expect(connection("172.32.0.5", PUB, TAIL).route).toBe("other");
  expect(connection("localhost", null, null).route).toBe("pc");
  expect(connection("example.org", PUB, TAIL).route).toBe("other");
});
