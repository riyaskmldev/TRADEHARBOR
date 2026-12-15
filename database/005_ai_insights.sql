BEGIN;
CREATE TABLE sales.ai_insight_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES sales.branches(id),
  requested_by uuid NOT NULL,
  model text NOT NULL,
  currency_code varchar(3) NOT NULL REFERENCES sales.currencies(code),
  status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','completed','failed')),
  snapshot jsonb NOT NULL,
  analysis text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  FOREIGN KEY(branch_id,requested_by) REFERENCES sales.branch_memberships(branch_id,user_id)
);
CREATE UNIQUE INDEX one_running_branch_insight ON sales.ai_insight_runs(branch_id) WHERE status='running';
CREATE INDEX recent_insight_runs ON sales.ai_insight_runs(branch_id,created_at DESC);
COMMIT;
