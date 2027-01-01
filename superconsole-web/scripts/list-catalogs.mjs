const URL = process.env.TURSO_DATABASE_URL?.replace(/^libsql:\/\//, "https://") || "https://superconsole-superconsole.aws-us-east-1.turso.io";
const TOKEN = process.env.TURSO_AUTH_TOKEN;
if (!TOKEN) {
  throw new Error("TURSO_AUTH_TOKEN environment variable is required");
}

async function run() {
  const res = await fetch(`${URL}/v2/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ requests: [
      { type: "execute", stmt: { sql: "SELECT id FROM connector_catalog" } },
      { type: "execute", stmt: { sql: "SELECT id FROM mcp_catalog" } },
      { type: "execute", stmt: { sql: "SELECT id FROM commands_catalog" } },
      { type: "close" }
    ] }),
  });
  const json = await res.json();
  console.log("Connectors:", json.results[0]?.response?.result?.rows?.length);
  console.log("MCPs:", json.results[1]?.response?.result?.rows?.length);
  console.log("Commands:", json.results[2]?.response?.result?.rows?.length);
}
run();
