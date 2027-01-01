const { createClient } = require("@libsql/client");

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
    await client.execute(`DROP TABLE IF EXISTS mcp_catalog`);
    await client.execute(`
      CREATE TABLE mcp_catalog (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        author TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'stdio',
        url TEXT,
        command TEXT,
        args TEXT NOT NULL DEFAULT '[]',
        env TEXT NOT NULL DEFAULT '{}',
        required_env_vars TEXT NOT NULL DEFAULT '[]',
        github_url TEXT,
        icon_url TEXT,
        docs_url TEXT,
        install_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);
    console.log("Recreated mcp_catalog table in Turso");
  } catch (e) {
    console.error(e);
  }
}
run();
