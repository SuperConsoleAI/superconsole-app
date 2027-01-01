const URL = process.env.TURSO_DATABASE_URL?.replace(/^libsql:\/\//, "https://") || "https://superconsole-superconsole.aws-us-east-1.turso.io";
const TOKEN = process.env.TURSO_AUTH_TOKEN;
if (!TOKEN) {
  throw new Error("TURSO_AUTH_TOKEN environment variable is required");
}

async function run() {
  const res = await fetch(`${URL}/v2/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ requests: [{ type: "execute", stmt: { sql: "SELECT id FROM plugins" } }, { type: "close" }] }),
  });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2));
}
run();
