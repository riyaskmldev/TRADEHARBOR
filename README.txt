TRADEHARBOR
Trading, connected.

An internal trading workspace built with Next.js, TypeScript, Material UI and
PostgreSQL. Local AI analysis runs through Ollama; reports use Recharts.
This is the first development milestone, not the entire requirements baseline.

QUICK START WITH DOCKER

Prerequisites: Docker Desktop/Engine with Compose, Node.js 22+ for setup.
1. Run: node scripts/setup.mjs
   Creates .env with random local passwords without overwriting existing values.
2. Run: docker compose up --build -d
3. Open: http://localhost:3005
4. Read APP_ADMIN_EMAIL and APP_ADMIN_PASSWORD in .env to sign in.

The migration service applies versioned SQL and creates the initial administrator
and six branches. It never resets an existing administrator's password or roles.
The app uses a separate non-owner PostgreSQL role with limited write grants.
DB and model ports are not published by the default Compose configuration.
The application port is bound to localhost.

AI INSIGHTS WITH OLLAMA

The Ollama service starts with the app and is a health-checked startup dependency.
The separate model-download service remains in the ai profile.

Run: docker compose --profile ai up -d ollama ollama-model
This downloads the Ollama container image and llama3.2:3b model (several GB on the
first run). A persistent ollama_models volume avoids repeated downloads.
Check completion: docker compose --profile ai logs --tail=10 ollama-model
Check installed models: docker compose exec ollama ollama list

Open AI Insights and select the finance currency, then Analyze my branch.
OLLAMA_MODEL in .env can select another model. Re-run the model-download service
and recreate the app when changing model settings. OLLAMA_URL is server-only;
Compose connects internally to http://ollama:11434. CPU inference is supported;
GPU configuration is deployment-specific and is not enabled by this stack.

Analysis uses a saved aggregate snapshot: monthly client invoice amounts,
receipts, vendor payments, receivables aging and branch-wide pipeline counts.
Contacts, document attachments, passwords and customer/vendor names are excluded.
The only organization name sent is the selected branch's display name.
No external AI API is configured. Administrators control the Ollama endpoint.
The model cannot invoke tools, run SQL or modify business records. Factual
snapshots and attention flags are calculated by the application, not generated
by the model. Ollama generates suggested follow-ups through a validated JSON
schema; output is rendered as escaped text. Suggestions require human review.

Generation is limited to one active request per branch and three starts per
minute. Each request has a 90-second timeout. Saved runs retain their snapshot,
model, requesting user, result/status and timestamps. Stale running jobs are
marked failed on the next request after three minutes. This is a synchronous
initial implementation; queue-based jobs are appropriate for slower models.

AVAILABLE IN THIS MILESTONE

- Credential sign-in, hashed server sessions, sign-out and sign-in throttling
  by client and account. An account accepts 50 failed guesses per 15 minutes;
  browsers that signed in before have a separate limit, so owners can still enter.
- Server-side active branch membership and role checks.
- Six branch workspaces with responsive sidebar/mobile drawer.
- Live overview metrics and recent document register.
- Client/vendor creation, editing, search, activation/deactivation and audit events.
- Client/vendor RFQ creation with repeatable items, decimal quantities, automatic
  branch/year numbering, draft register and saved RFQ detail.
- Reports: invoice/cash trend, receivables-aging chart, activity pipeline,
  finance currency and 3/6/12-month period filters, exact amounts and CSV export.
- Ollama analysis and saved latest analysis by branch/currency.
- Quotation, PO-reference, invoice and payment entry/register/detail screens.
- RFQ/quotation status transitions, payment allocations and reversal controls.
  These latest workflows await completion of the isolated UI/financial audit.
- Versioned migrations with checksums, reference data, health endpoint and Docker.

NEXT DEVELOPMENT MILESTONES

Quotation editing/revision and supplier mapping; order workflow after client
clarification; invoice correction/credit notes; advanced payment allocation;
procurement assignment UI; user/role administration, password reset and MFA/SSO;
attachments and printable templates; logistics after scope definition.
See DEVELOPMENT-STATUS.txt for the latest validation limits before rollout.

REPORT DEFINITIONS

Finance filters keep currencies separate. All calculations use PostgreSQL NUMERIC.
Transport and exact display/export retain decimal strings. Chart geometry uses
JavaScript numbers only for visualization.
Invoices are not equivalent to revenue, and payments are not profit.
Monthly activity uses document dates of currently posted records and is bounded
by the branch-local reporting date. It is not an accounting ledger or historical
as-of reconstruction. Current balances and aging are current snapshots independent
of the monthly activity range. Pipeline counts are branch-wide across currencies
and dates. Proformas are non-posting; reversed payments are excluded.

LOCAL DEVELOPMENT WITH HOT RELOAD

Run npm ci first.
Run: docker compose -f compose.yaml -f compose.dev.yaml up --build -d db migrate
Set DATABASE_URL in .env to the generated tradeharbor_app credentials on
localhost:15432 (scripts/setup.mjs generates this URL on fresh setup).
Run: npm run dev
The containerized app may also be running on port 3000; stop it with
docker compose stop app before running the development server there.

For local Next.js with containerized Ollama, the model port is intentionally not
published. Add a local-only port mapping or run Ollama on the host and use
OLLAMA_URL=http://localhost:11434. Never publish an unauthenticated Ollama endpoint
to the internet.

OPERATIONS

Status: docker compose --profile ai ps -a
App logs: docker compose logs --tail=100 app
Migrations: docker compose logs migrate
Stop without deleting data: docker compose --profile ai down
Rebuild/restart app: docker compose up --build -d
Readiness: GET /api/health (returns 503 when PostgreSQL is unavailable).

PostgreSQL data is stored in postgres_data and models in ollama_models.
Do not delete these volumes unless intentionally discarding their contents.
Migration SQL is immutable once applied; use a new numbered file for changes.
The migration service holds a PostgreSQL advisory lock and verifies checksums.

HOSTED DEPLOYMENT BOUNDARY

The checked-in Compose stack is configured for a local development deployment.
For a hosted deployment, add a TLS reverse proxy, set COOKIE_SECURE=true, change
all generated credentials through a controlled procedure, configure network
ingress, database backups/restores, logs, secret storage and resource limits.
Runtime authorization currently lives in the server DAL; PostgreSQL RLS is not
enabled. Role/branch checks are mandatory on every new service method.
Set TRUST_PROXY=true only when the app is reachable solely through a proxy that
sets X-Forwarded-For (deploy/compose.production.yaml does this). Without it, all
clients share one sign-in limit, so anyone with access can exhaust it.
External identity, password reset, MFA and comprehensive access testing remain
before a shared production rollout. Read database/DESIGN.txt for further rules.

VALIDATION

npm run typecheck
npm run lint
npm test
npm run build
database/validate.ps1 (original SQL invariant suite; PostgreSQL binaries required)

See DEVELOPMENT-STATUS.txt for checks actually performed and remaining limitations.

IMPLEMENTATION REFERENCES

https://mui.com/material-ui/integrations/nextjs/
https://nextjs.org/docs/app/getting-started/deploying
https://docs.ollama.com/api/chat
https://docs.ollama.com/docker
https://recharts.github.io/en-US/guide/getting-started/
