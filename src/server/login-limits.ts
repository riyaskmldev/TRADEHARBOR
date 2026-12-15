import { createHash } from "node:crypto";
import type { Pool } from "pg";
import type { LoginLimitStore } from "@/lib/login";

const digest = (key: string) => createHash("sha256").update(key).digest("hex");

export function loginLimitStore(pool: Pick<Pool, "query">): LoginLimitStore {
  return {
    async hit(key) {
      const { rows } = await pool.query(
        `INSERT INTO sales.login_limits(identifier_hash) VALUES($1)
        ON CONFLICT(identifier_hash) DO UPDATE SET
          attempts=CASE WHEN sales.login_limits.window_start<now()-interval '15 minutes' THEN 1 ELSE sales.login_limits.attempts+1 END,
          window_start=CASE WHEN sales.login_limits.window_start<now()-interval '15 minutes' THEN now() ELSE sales.login_limits.window_start END
        RETURNING attempts`,
        [digest(key)],
      );
      return rows[0].attempts;
    },
    async release(key) {
      await pool.query(
        "UPDATE sales.login_limits SET attempts=greatest(attempts-1,0) WHERE identifier_hash=$1",
        [digest(key)],
      );
    },
    async clear(key) {
      await pool.query(
        "UPDATE sales.login_limits SET attempts=0 WHERE identifier_hash=$1",
        [digest(key)],
      );
    },
  };
}
