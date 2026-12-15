import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
const password = () => randomBytes(24).toString("base64url");
const dbPassword = password();
const appPassword = password();
const content = `DATABASE_URL=postgresql://tradeharbor_app:${appPassword}@localhost:15432/tradeharbor
POSTGRES_PASSWORD=${dbPassword}
APP_DB_PASSWORD=${appPassword}
APP_ADMIN_EMAIL=admin@tradeharbor.local
APP_ADMIN_PASSWORD=${password()}
COOKIE_SECURE=false
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2:3b
`;
try {
  await writeFile(".env", content, { flag: "wx", mode: 0o600 });
  console.log(
    "Created .env with random local credentials. Read APP_ADMIN_EMAIL and APP_ADMIN_PASSWORD there to sign in.",
  );
} catch (error) {
  if (error.code === "EEXIST")
    console.log(".env already exists; no credentials were changed.");
  else throw error;
}
