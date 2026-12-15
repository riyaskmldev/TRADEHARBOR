BEGIN;
CREATE TABLE sales.user_credentials (
  user_id uuid PRIMARY KEY REFERENCES sales.app_users(id),
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sales.user_sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid NOT NULL REFERENCES sales.app_users(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_by_expiry ON sales.user_sessions(expires_at);
CREATE TABLE sales.login_limits (
  identifier_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now()
);
COMMIT;
