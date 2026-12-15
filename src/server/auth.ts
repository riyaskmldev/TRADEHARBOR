import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";
import { currencyCatalog } from "./currencies";
const derive = promisify(scrypt);
export const sessionCookie = "tradeharbor_session";
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export type User = { id: string; display_name: string; email: string };
export type Branch = {
  id: string;
  name: string;
  code: string;
  base_currency: string;
  country_code: string;
  reporting_timezone: string;
  roles: string[];
};
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const { rows } = await db().query<User>(
    `SELECT u.id,u.display_name,u.email FROM sales.user_sessions s
    JOIN sales.app_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.is_active`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
});
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
export async function getBranches(userId: string): Promise<Branch[]> {
  const { rows } = await db().query<Branch>(
    `SELECT b.id,b.name,b.code,b.base_currency,b.country_code,b.reporting_timezone,
    coalesce(array_agg(r.role_code) FILTER(WHERE r.role_code IS NOT NULL),ARRAY[]::text[]) AS roles
    FROM sales.branches b JOIN sales.branch_memberships m ON m.branch_id=b.id
    LEFT JOIN sales.branch_user_roles r ON r.branch_id=b.id AND r.user_id=m.user_id
    WHERE m.user_id=$1 AND m.is_active AND b.is_active GROUP BY b.id ORDER BY b.code`,
    [userId],
  );
  return rows;
}
export async function workspace(branchId?: string) {
  const user = await requireUser();
  const branches = await getBranches(user.id);
  const currencies = await currencyCatalog();
  if (!branches.length) return { user, branches, currencies, branch: null };
  const branch = branchId
    ? branches.find((b) => b.id === branchId)
    : branches[0];
  if (!branch) notFound();
  return { user, branches, currencies, branch };
}
export async function authorizedBranch(
  branchId: string,
  permissions: string[],
) {
  const context = await workspace(branchId);
  if (!context.branch) throw new Error("No branch access");
  if (!context.branch.roles.some((r) => permissions.includes(r)))
    throw new Error("You do not have permission to change these records");
  return { ...context, branch: context.branch };
}
export async function authenticate(
  email: string,
  password: string,
): Promise<boolean> {
  if (email.length > 254 || password.length > 256 || !email || !password)
    return false;
  const key = hashToken(email.toLowerCase());
  const limit = await db().query(
    `INSERT INTO sales.login_limits(identifier_hash) VALUES($1)
    ON CONFLICT(identifier_hash) DO UPDATE SET
      attempts=CASE WHEN sales.login_limits.window_start<now()-interval '15 minutes' THEN 1 ELSE sales.login_limits.attempts+1 END,
      window_start=CASE WHEN sales.login_limits.window_start<now()-interval '15 minutes' THEN now() ELSE sales.login_limits.window_start END
    RETURNING attempts`,
    [key],
  );
  if (limit.rows[0].attempts > 8) return false;
  const { rows } = await db().query(
    `SELECT u.id,c.password_hash FROM sales.app_users u
    JOIN sales.user_credentials c ON c.user_id=u.id WHERE lower(u.email)=lower($1) AND u.is_active`,
    [email],
  );
  const stored =
    rows[0]?.password_hash ?? `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;
  const [kind, salt, expected] = stored.split(":");
  if (kind !== "scrypt" || !salt || !expected) return false;
  const actual = (await derive(password, salt, 64)) as Buffer;
  const expectedBuffer = Buffer.from(expected, "hex");
  if (
    expectedBuffer.length !== actual.length ||
    !timingSafeEqual(actual, expectedBuffer) ||
    !rows[0]
  )
    return false;
  const token = randomBytes(32).toString("hex");
  await db().query(
    `INSERT INTO sales.user_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')`,
    [hashToken(token), rows[0].id],
  );
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/",
    maxAge: 43200,
  });
  return true;
}
