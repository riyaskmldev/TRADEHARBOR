import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

/** One canonical form for both throttling and lookup; non-ASCII is rejected
 * because JavaScript and PostgreSQL can lowercase it differently. */
export function normalizeEmail(value: string): string | null {
  const email = value.trim();
  if (
    email.length > 254 ||
    !/^[\x21-\x3f\x41-\x7e]+@[\x21-\x3f\x41-\x7e]+$/.test(email)
  )
    return null;
  return email.toLowerCase();
}

/** Throttling identity of the client. X-Forwarded-For is spoofable unless a
 * trusted proxy sets it; the last entry is the one that proxy wrote. */
export function clientKey(
  forwardedFor: string | null,
  trustProxy: boolean,
): string {
  if (!trustProxy) return "direct";
  const ip = (forwardedFor?.split(",").at(-1) ?? "")
    .trim()
    .replace(/^::ffff:(?=\d+\.)/i, "");
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes("%")) return "unknown";
  // One IPv6 customer usually controls a whole /64, so throttle by prefix.
  const [head, tail] = new URL(`http://[${ip}]`).hostname
    .slice(1, -1)
    .split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = Array<string>(8 - left.length - right.length).fill("0");
  return `${[...left, ...zeros, ...right].slice(0, 4).join(":")}::/64`;
}

export const loginPolicy = {
  perClient: 50,
  perAccountAndClient: 8,
  perDevice: 8,
  perAccount: 50,
  accountFreeFailures: 10,
  maxDelayMs: 4000,
};

/** Slows unrecognised browsers down before the account-wide cap is reached. */
export function accountDelay(attempts: number): number {
  const excess = attempts - loginPolicy.accountFreeFailures;
  return excess <= 0
    ? 0
    : Math.min(250 * 2 ** Math.min(excess - 1, 10), loginPolicy.maxDelayMs);
}

export const deviceMaxAgeSeconds = 180 * 24 * 60 * 60;

/** The password hash is the signing key, so a password change revokes every
 * remembered browser, and a cookie is only ever valid for its own account. */
const deviceSignature = (payload: string, userId: string, secret: string) =>
  createHmac("sha256", secret)
    .update(`tradeharbor-device:${userId}:${payload}`)
    .digest();

/** Issued after a successful sign-in. It grants no access by itself. */
export function createDeviceCookie(
  userId: string,
  secret: string,
  now = Date.now(),
): string {
  const payload = `${randomBytes(16).toString("hex")}.${Math.floor(now / 1000) + deviceMaxAgeSeconds}`;
  return `${payload}.${deviceSignature(payload, userId, secret).toString("hex")}`;
}

/** Returns the device id when the cookie is genuine, current and for this user. */
export function readDeviceCookie(
  value: string | undefined,
  userId: string,
  secret: string,
  now = Date.now(),
): string | null {
  const match = /^([0-9a-f]{32})\.(\d{1,12})\.([0-9a-f]{64})$/.exec(
    value ?? "",
  );
  if (!match || Number(match[2]) * 1000 <= now) return null;
  const expected = deviceSignature(`${match[1]}.${match[2]}`, userId, secret);
  return timingSafeEqual(Buffer.from(match[3], "hex"), expected)
    ? match[1]
    : null;
}

export type LoginLimitStore = {
  /** Atomically counts an attempt and returns the total in this window. */
  hit(key: string): Promise<number>;
  /** Removes one counted attempt. */
  release(key: string): Promise<void>;
  clear(key: string): Promise<void>;
};

/** Attempts are counted before verification, so parallel guesses cannot race
 * past a limit, and are handed back when the sign-in succeeds. */
export async function withLoginLimits<T>(
  store: LoginLimitStore,
  email: string,
  client: string,
  device: string | null,
  verify: () => Promise<T | null>,
  wait: (ms: number) => Promise<unknown> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T | null> {
  // A remembered browser has its own small allowance, so attacks from elsewhere
  // cannot use up the owner's attempts.
  if (device) {
    const deviceLimit = `device:${device}`;
    if ((await store.hit(deviceLimit)) > loginPolicy.perDevice) return null;
    const result = await verify();
    if (result !== null) await store.clear(deviceLimit);
    return result;
  }
  const clientLimit = `client:${client}`;
  const pairLimit = `pair:${client}:${email}`;
  const accountLimit = `account:${email}`;
  if ((await store.hit(clientLimit)) > loginPolicy.perClient) return null;
  if ((await store.hit(pairLimit)) > loginPolicy.perAccountAndClient)
    return null;
  const accountAttempts = await store.hit(accountLimit);
  if (accountAttempts > loginPolicy.perAccount) return null;
  const delay = accountDelay(accountAttempts);
  if (delay) await wait(delay);
  const result = await verify();
  if (result === null) return null;
  // Shared limits get back only this attempt. Clearing them would renew an
  // attacker's allowance whenever somebody signs in successfully.
  await store.release(clientLimit);
  await store.release(accountLimit);
  await store.clear(pairLimit);
  return result;
}
