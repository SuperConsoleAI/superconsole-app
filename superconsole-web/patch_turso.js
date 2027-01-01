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
    await client.execute(`CREATE TABLE IF NOT EXISTS \`plugins\` (
	\`id\` text PRIMARY KEY NOT NULL,
	\`name\` text NOT NULL,
	\`description\` text NOT NULL,
	\`author\` text NOT NULL,
	\`version\` text DEFAULT '1.0.0' NOT NULL,
	\`icon_url\` text,
	\`docs_url\` text,
	\`github_url\` text,
	\`category\` text NOT NULL,
	\`scope\` text DEFAULT 'project' NOT NULL,
	\`skill_ids\` text DEFAULT '[]' NOT NULL,
	\`agent_ids\` text DEFAULT '[]' NOT NULL,
	\`mcp_ids\` text DEFAULT '[]' NOT NULL,
	\`command_ids\` text DEFAULT '[]' NOT NULL,
	\`hook_ids\` text DEFAULT '[]' NOT NULL,
	\`connector_ids\` text DEFAULT '[]' NOT NULL,
	\`skills_url\` text DEFAULT '[]' NOT NULL,
	\`commands_url\` text DEFAULT '[]' NOT NULL,
	\`hooks_url\` text DEFAULT '[]' NOT NULL,
	\`mcp_url\` text DEFAULT '[]' NOT NULL,
	\`connector_auth\` text DEFAULT '[]' NOT NULL,
	\`featured\` integer DEFAULT 0 NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);`);
    console.log("plugins created");
  } catch (e) {
    console.error(e);
  }
}
run();
