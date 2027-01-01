import { createClient } from "@libsql/client";

const authToken = process.env.TURSO_AUTH_TOKEN;
if (!authToken) {
  throw new Error("TURSO_AUTH_TOKEN environment variable is required");
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL || "libsql://superconsole-superconsole.aws-us-east-1.turso.io",
  authToken,
});

async function run() {
  try {
    console.log("Adding agents_url to plugins...");
    await client.execute(`ALTER TABLE plugins ADD COLUMN agents_url text DEFAULT '[]' NOT NULL;`);
    console.log("Adding agents_url to installed_plugins...");
    await client.execute(`ALTER TABLE installed_plugins ADD COLUMN agents_url text DEFAULT '[]' NOT NULL;`);
    console.log("Done!");
  } catch (e) {
    console.error(e);
  }
}
run();
