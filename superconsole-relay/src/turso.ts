/**
 * Zero-dependency lightweight HTTP client for Turso / LibSQL pipeline API.
 * Optimized for Cloudflare Workers with minimal latency and zero bundle bloat.
 */

export interface TursoEnv {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
}

export interface SqlValue {
  type: "text" | "integer" | "float" | "blob" | "null";
  value?: string | number | null;
}

export interface SqlRow {
  [column: string]: any;
}

function normalizeTursoUrl(rawUrl: string): string {
  let url = rawUrl.trim();
  if (url.startsWith("libsql://")) {
    url = "https://" + url.slice("libsql://".length);
  }
  if (!url.endsWith("/v2/pipeline")) {
    url = url.replace(/\/+$/, "") + "/v2/pipeline";
  }
  return url;
}

function toTursoArg(arg: any): SqlValue {
  if (arg === null || arg === undefined) {
    return { type: "null" };
  }
  if (typeof arg === "number") {
    return Number.isInteger(arg)
      ? { type: "integer", value: arg.toString() }
      : { type: "float", value: arg };
  }
  if (typeof arg === "boolean") {
    return { type: "integer", value: arg ? "1" : "0" };
  }
  return { type: "text", value: String(arg) };
}

export async function queryTurso<T = SqlRow>(
  env: TursoEnv,
  sql: string,
  args: any[] = []
): Promise<T[]> {
  const url = normalizeTursoUrl(env.TURSO_DATABASE_URL);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.TURSO_AUTH_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          type: "execute",
          stmt: {
            sql,
            args: args.map(toTursoArg),
          },
        },
        { type: "close" },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Turso HTTP ${response.status}: ${errText}`);
  }

  const data: any = await response.json();
  const execResult = data?.results?.[0]?.response?.result;
  if (!execResult) {
    const err = data?.results?.[0]?.response?.error;
    if (err) throw new Error(`Turso SQL Error: ${err.message || JSON.stringify(err)}`);
    return [];
  }

  const cols: string[] = execResult.cols?.map((c: any) => c.name) || [];
  const rows: any[][] = execResult.rows || [];

  return rows.map((row) => {
    const obj: any = {};
    cols.forEach((colName, idx) => {
      obj[colName] = row[idx]?.value ?? null;
    });
    return obj as T;
  });
}

export async function executeTurso(
  env: TursoEnv,
  sql: string,
  args: any[] = []
): Promise<{ rowsAffected: number }> {
  const url = normalizeTursoUrl(env.TURSO_DATABASE_URL);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.TURSO_AUTH_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          type: "execute",
          stmt: {
            sql,
            args: args.map(toTursoArg),
          },
        },
        { type: "close" },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Turso HTTP ${response.status}: ${errText}`);
  }

  const data: any = await response.json();
  const execResult = data?.results?.[0]?.response?.result;
  if (!execResult) {
    const err = data?.results?.[0]?.response?.error;
    if (err) throw new Error(`Turso SQL Error: ${err.message || JSON.stringify(err)}`);
    return { rowsAffected: 0 };
  }

  return { rowsAffected: execResult.affected_row_count || 0 };
}
