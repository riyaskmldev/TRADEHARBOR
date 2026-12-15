import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountDelay,
  clientKey,
  createDeviceCookie,
  deviceMaxAgeSeconds,
  loginPolicy,
  normalizeEmail,
  readDeviceCookie,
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
  const attempt = (
    email: string,
    client: string,
    correct: boolean,
    device: string | null = null,
  ) =>
    withLoginLimits(
      store,
      email,
      client,
      device,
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

test("Distributed guessing is slowed, then capped per account", async () => {
  const { attempt, delays, verified } = setup();
  await Promise.all(
    Array.from({ length: 500 }, (_, i) => attempt("a@x.com", `ip${i}`, false)),
  );
  assert.equal(verified(), loginPolicy.perAccount);
  assert.equal(delays.at(-1), loginPolicy.maxDelayMs);
  assert.equal(await attempt("a@x.com", "new", true), null);
  assert.equal(await attempt("b@x.com", "new", true), "user");
  assert.equal(accountDelay(loginPolicy.accountFreeFailures), 0);
});

test("A remembered browser works while the account is under attack", async () => {
  const { attempt, verified } = setup();
  for (let i = 0; i < 200; i++) await attempt("a@x.com", `ip${i}`, false);
  assert.equal(await attempt("a@x.com", "ip1", true, "laptop"), "user");
  // The owner signing in must not renew the attacker's allowance.
  const before = verified();
  for (let i = 0; i < 20; i++) await attempt("a@x.com", `late${i}`, false);
  assert.equal(verified(), before);
});

test("A remembered browser has its own guess limit", async () => {
  const { attempt, verified } = setup();
  for (let i = 0; i < 30; i++)
    await attempt("a@x.com", `ip${i}`, false, "stolen");
  assert.equal(verified(), loginPolicy.perDevice);
});

test("Device cookies are bound to the user, password and expiry", () => {
  const now = Date.now();
  const cookie = createDeviceCookie("user-1", "hash-1", now);
  assert.match(
    readDeviceCookie(cookie, "user-1", "hash-1", now)!,
    /^[0-9a-f]{32}$/,
  );
  assert.equal(readDeviceCookie(cookie, "user-2", "hash-1", now), null);
  assert.equal(readDeviceCookie(cookie, "user-1", "hash-2", now), null);
  const expired = now + (deviceMaxAgeSeconds + 1) * 1000;
  assert.equal(readDeviceCookie(cookie, "user-1", "hash-1", expired), null);
  const [id, expiry, mac] = cookie.split(".");
  for (const bad of [
    undefined,
    "",
    "garbage",
    `${id}.${Number(expiry) + 1}.${mac}`,
    `${"0".repeat(32)}.${expiry}.${mac}`,
  ])
    assert.equal(readDeviceCookie(bad, "user-1", "hash-1", now), null);
});
