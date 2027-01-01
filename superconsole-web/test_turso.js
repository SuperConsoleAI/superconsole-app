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
    let res = await client.execute("PRAGMA table_info(plugins)");
    console.log("plugins schema:", res.rows);
    let res2 = await client.execute("PRAGMA table_info(installed_plugins)");
    console.log("installed_plugins schema:", res2.rows);
  } catch(e) {
    console.error(e);
  }
}
run();
