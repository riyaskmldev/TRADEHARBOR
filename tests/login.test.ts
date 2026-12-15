import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountDelay,
  clientKey,
  loginPolicy,
  normalizeEmail,
  withLoginLimits,
  type LoginLimitStore,
} from "../src/lib/login";

function setup() {
  const counts = new Map<string, number>();
  const store: LoginLimitStore = {
    async hit(key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts.get(key)!;
    },
    async release(key) {
      counts.set(key, Math.max((counts.get(key) ?? 0) - 1, 0));
    },
    async clear(key) {
      counts.set(key, 0);
    },
  };
  const delays: number[] = [];
  let verified = 0;
  const attempt = (email: string, client: string, correct: boolean) =>
    withLoginLimits(
      store,
      email,
      client,
      async () => {
        verified++;
        return correct ? "user" : null;
      },
      async (ms) => delays.push(ms),
    );
  return { attempt, delays, verified: () => verified };
}

test("Emails have one canonical form and non-ASCII is rejected", () => {
  assert.equal(
    normalizeEmail(" Admin@TradeHarbor.local "),
    "admin@tradeharbor.local",
  );
  for (const bad of [
    "",
    "admin",
    "a@b@c",
    "a b@c.d",
    "Kim@x.com",
    "admİn@x.com",
  ])
    assert.equal(normalizeEmail(bad), null);
});

test("Client address is trusted only from the proxy", () => {
  assert.equal(clientKey("1.2.3.4", false), "direct");
  assert.equal(clientKey("9.9.9.9, 1.2.3.4", true), "1.2.3.4");
  assert.equal(clientKey("::ffff:1.2.3.4", true), "1.2.3.4");
  assert.equal(clientKey("2001:db8:1:2:aaaa::1", true), "2001:db8:1:2::/64");
  assert.equal(clientKey("2001:db8:1:2:bbbb::9", true), "2001:db8:1:2::/64");
  assert.equal(clientKey("::1", true), "0:0:0:0::/64");
  for (const bad of [null, "", "garbage", "fe80::1%eth0"])
    assert.equal(clientKey(bad, true), "unknown");
});

test("An attacker is blocked without locking the owner out", async () => {
  const { attempt, verified } = setup();
  for (let i = 0; i < 20; i++) await attempt("a@x.com", "attacker", false);
  assert.equal(verified(), loginPolicy.perAccountAndClient);
  assert.equal(await attempt("a@x.com", "attacker", true), null);
  assert.equal(await attempt("a@x.com", "owner", true), "user");
});

test("Parallel guesses cannot exceed the limit", async () => {
  const { attempt, verified } = setup();
  await Promise.all(
    Array.from({ length: 30 }, () => attempt("a@x.com", "ip", false)),
  );
  assert.equal(verified(), loginPolicy.perAccountAndClient);
});

test("Successful sign-ins do not use up the allowance", async () => {
  const { attempt } = setup();
  for (let i = 0; i < 7; i++) await attempt("a@x.com", "ip", false);
  for (let i = 0; i < 100; i++)
    assert.equal(await attempt("a@x.com", "ip", true), "user");
});

test("A valid account cannot reset the client limit", async () => {
  const { attempt, verified } = setup();
  for (let i = 0; i < 80; i++) {
    await attempt(`victim${i}@x.com`, "ip", false);
    await attempt("own@x.com", "ip", true);
  }
  assert.ok(verified() <= loginPolicy.perClient * 2);
  assert.equal(await attempt("own@x.com", "ip", true), null);
});

test("Distributed guessing slows an account but never blocks it", async () => {
  const { attempt, delays } = setup();
  for (let i = 0; i < 40; i++) await attempt("a@x.com", `ip${i}`, false);
  assert.equal(delays.at(-1), loginPolicy.maxDelayMs);
  assert.equal(await attempt("a@x.com", "owner", true), "user");
  assert.equal(accountDelay(loginPolicy.accountFreeFailures), 0);
  assert.equal(accountDelay(100000), loginPolicy.maxDelayMs);
});
