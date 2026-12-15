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
  accountFreeFailures: 10,
  maxDelayMs: 4000,
};

/** Account-wide failures slow sign-in down but never block it. */
export function accountDelay(attempts: number): number {
  const excess = attempts - loginPolicy.accountFreeFailures;
  return excess <= 0
    ? 0
    : Math.min(250 * 2 ** Math.min(excess - 1, 10), loginPolicy.maxDelayMs);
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
  verify: () => Promise<T | null>,
  wait: (ms: number) => Promise<unknown> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T | null> {
  const clientLimit = `client:${client}`;
  const pairLimit = `pair:${client}:${email}`;
  const accountLimit = `account:${email}`;
  if ((await store.hit(clientLimit)) > loginPolicy.perClient) return null;
  if ((await store.hit(pairLimit)) > loginPolicy.perAccountAndClient)
    return null;
  const delay = accountDelay(await store.hit(accountLimit));
  if (delay) await wait(delay);
  const result = await verify();
  if (result === null) return null;
  // Only one attempt is returned to the client limit: clearing it would let
  // an attacker with a valid account reset their own allowance.
  await store.release(clientLimit);
  await store.clear(pairLimit);
  await store.clear(accountLimit);
  return result;
}
