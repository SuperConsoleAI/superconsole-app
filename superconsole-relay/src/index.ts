import { Buffer } from "node:buffer";
import { deriveScopedKeyBase64, deriveVersionedScopedKeyBase64, decryptUserdbToken } from "./crypto.ts";
import { queryTurso, executeTurso, type TursoEnv } from "./turso.ts";

export interface RateLimiterBinding {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
}

export interface Env extends TursoEnv {
  ENVIRONMENT: string;
  WORKOS_API_KEY: string;
  WORKOS_CLIENT_ID: string;
  WORKOS_COOKIE_PASSWORD: string;
  WORKOS_COOKIE_PASSWORD_OLD?: string;
  TURSO_USAGE_DATABASE_URL?: string;
  TURSO_USAGE_AUTH_TOKEN?: string;
  /** Disabled flag (default false/unset): never send TURSO_USAGE_AUTH_TOKEN to clients. */
  ENABLE_DIRECT_USAGE_DB_ENDPOINT?: string;
  /** Read-only Turso token for CentralDB. Delivered to clients in RAM on login so
   *  they can read CentralDB directly without round-tripping through this relay.
   *  Writes still go through relay endpoints that hold the full TURSO_AUTH_TOKEN. */
  TURSO_AUTH_TOKEN_READ_ONLY?: string;
  ALLOWED_ORIGINS?: string;
  RATE_LIMITER?: RateLimiterBinding;
  AUTH_RATE_LIMITER?: RateLimiterBinding;
}

// ── Restricted CORS & Rate-Limit Helpers ──────────────────────────────────────
const PRODUCTION_ALLOWED_ORIGINS = [
  "https://superconsole.dev",
  "https://www.superconsole.dev",
  "https://app.superconsole.dev",
  "tauri://localhost",
  "https://tauri.localhost",
  "http://tauri.localhost",
];

const DEV_ALLOWED_ORIGINS = [
  "http://localhost:1420",
  "http://127.0.0.1:1420",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export function isOriginAllowed(origin: string, env: Env): boolean {
  const normalized = origin.trim().replace(/\/+$/, "");
  if (!normalized || normalized === "*" || normalized.toLowerCase() === "null") {
    return false;
  }
  const extra = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const allowlist = [
    ...PRODUCTION_ALLOWED_ORIGINS,
    ...(env.ENVIRONMENT !== "production" ? DEV_ALLOWED_ORIGINS : []),
    ...extra,
  ];
  return allowlist.some((allowed) => allowed.toLowerCase() === normalized.toLowerCase());
}

export function getCorsHeadersForOrigin(origin: string | null, env: Env): {
  allowed: boolean;
  headers: Record<string, string>;
} {
  if (!origin) {
    return { allowed: true, headers: {} };
  }
  const normalized = origin.trim().replace(/\/+$/, "");
  if (!isOriginAllowed(normalized, env)) {
    return { allowed: false, headers: {} };
  }
  return {
    allowed: true,
    headers: {
      "Access-Control-Allow-Origin": normalized,
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  };
}

const localRateBuckets = new Map<string, number[]>();

export async function enforceRateLimit(
  request: Request,
  env: Env,
  pathname: string
): Promise<boolean> {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const isAuthRoute = pathname === "/v1/session";
  const binding = isAuthRoute ? env.AUTH_RATE_LIMITER || env.RATE_LIMITER : env.RATE_LIMITER;
  if (binding) {
    const res = await binding.limit({ key: `${isAuthRoute ? "auth" : "api"}:${ip}` });
    return Boolean(res?.success);
  }
  // Isolate-local sliding-window fallback (60s window) when Cloudflare binding is unbound
  const now = Date.now();
  const key = `${isAuthRoute ? "auth" : "api"}:${ip}`;
  const maxReqs = isAuthRoute ? 15 : 120;
  const recent = (localRateBuckets.get(key) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= maxReqs) {
    localRateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  localRateBuckets.set(key, recent);
  return true;
}

function jsonResponse(data: any, status = 200, corsHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
    },
  });
}

function errorResponse(message: string, status = 400, corsHeaders: Record<string, string> = {}): Response {
  return jsonResponse({ error: message }, status, corsHeaders);
}

// ── Membership & Role ACL Helpers for Multi-Tenant Scoped Routes ──────────────
export async function authorizeScopeAccess(
  env: Env,
  userId: string,
  scope: string,
  scopeId: string
): Promise<boolean> {
  if (!userId || !scope || !scopeId) return false;
  if (scope === "account") {
    return scopeId === userId;
  }
  if (scope === "org") {
    const rows = await queryTurso<{ ok: number }>(
      env,
      "SELECT 1 AS ok FROM org_members WHERE org_id = ? AND user_id = ? LIMIT 1",
      [scopeId, userId]
    );
    return rows.length > 0;
  }
  if (scope === "project") {
    const rows = await queryTurso<{ ok: number }>(
      env,
      `SELECT 1 AS ok
       FROM projects p
       LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
       LEFT JOIN org_members om ON om.org_id = p.org_id AND om.user_id = ?
       WHERE p.id = ? AND (pm.user_id IS NOT NULL OR om.user_id IS NOT NULL)
       LIMIT 1`,
      [userId, userId, scopeId]
    );
    return rows.length > 0;
  }
  return false;
}

export async function authorizeScopeRole(
  env: Env,
  userId: string,
  scope: string,
  scopeId: string,
  allowedRoles: readonly string[] = ["owner", "admin"]
): Promise<boolean> {
  if (!userId || !scope || !scopeId) return false;
  if (scope === "account") {
    return scopeId === userId;
  }
  if (scope === "org") {
    const rows = await queryTurso<{ role: string }>(
      env,
      "SELECT role FROM org_members WHERE org_id = ? AND user_id = ? LIMIT 1",
      [scopeId, userId]
    );
    return rows.some((r) => allowedRoles.includes(String(r.role || "").toLowerCase()));
  }
  if (scope === "project") {
    const rows = await queryTurso<{ pm_role: string | null; om_role: string | null }>(
      env,
      `SELECT pm.role AS pm_role, om.role AS om_role
       FROM projects p
       LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
       LEFT JOIN org_members om ON om.org_id = p.org_id AND om.user_id = ?
       WHERE p.id = ?
       LIMIT 1`,
      [userId, userId, scopeId]
    );
    return rows.some((r) => {
      const pmr = String(r.pm_role || "").toLowerCase();
      const omr = String(r.om_role || "").toLowerCase();
      return allowedRoles.includes(pmr) || allowedRoles.includes(omr);
    });
  }
  return false;
}

const MAX_DAILY_USAGE_TOKENS = 50_000_000;
const MAX_DAILY_USAGE_SESSIONS = 5_000;

function serverRatePer1MTokens(model: string): { input: number; cached: number; output: number } {
  const m = (model || "").toLowerCase();
  if (m.includes("opus")) return { input: 15.0, cached: 1.5, output: 75.0 };
  if (m.includes("sonnet")) return { input: 3.0, cached: 0.3, output: 15.0 };
  if (m.includes("haiku")) return { input: 0.8, cached: 0.08, output: 4.0 };
  if (m.includes("gpt-4o-mini") || m.includes("mini")) return { input: 0.15, cached: 0.075, output: 0.6 };
  if (m.includes("gpt-5") || m.includes("gpt-4o") || m.includes("o1") || m.includes("o3")) {
    return { input: 2.5, cached: 1.25, output: 10.0 };
  }
  if (m.includes("gemini-2.5-flash") || m.includes("flash")) return { input: 0.15, cached: 0.0375, output: 0.6 };
  if (m.includes("gemini")) return { input: 1.25, cached: 0.3125, output: 10.0 };
  if (m.includes("grok")) return { input: 3.0, cached: 0.75, output: 15.0 };
  return { input: 3.0, cached: 0.3, output: 15.0 };
}

export function recomputeUsageCostUsd(body: {
  total_tokens?: number;
  input_tokens?: number;
  cached_tokens?: number;
  output_tokens?: number;
  model?: string;
  models?: Array<{
    model?: string;
    input_tokens?: number;
    cached_tokens?: number;
    output_tokens?: number;
    reasoning_tokens?: number;
  }>;
}): number {
  if (Array.isArray(body.models) && body.models.length > 0) {
    let cost = 0;
    for (const entry of body.models) {
      const r = serverRatePer1MTokens(entry.model || "");
      const inp = Math.max(0, Number(entry.input_tokens || 0));
      const cached = Math.max(0, Number(entry.cached_tokens || 0));
      const out = Math.max(0, Number(entry.output_tokens || 0)) + Math.max(0, Number(entry.reasoning_tokens || 0));
      cost += (inp * r.input + cached * r.cached + out * r.output) / 1_000_000;
    }
    return Number(cost.toFixed(6));
  }
  if (typeof body.input_tokens === "number" || typeof body.output_tokens === "number") {
    const r = serverRatePer1MTokens(body.model || "");
    const inp = Math.max(0, Number(body.input_tokens || 0));
    const cached = Math.max(0, Number(body.cached_tokens || 0));
    const out = Math.max(0, Number(body.output_tokens || 0));
    return Number((((inp * r.input + cached * r.cached + out * r.output) / 1_000_000)).toFixed(6));
  }
  const r = serverRatePer1MTokens(body.model || "");
  const total = Math.max(0, Number(body.total_tokens || 0));
  // Blended server-side rate (80% input / 20% output) when only total_tokens is supplied
  const blended = r.input * 0.8 + r.output * 0.2;
  return Number(((total * blended) / 1_000_000).toFixed(6));
}

// ── Helper: Derive per-scope encryption keys for account, orgs, and projects ──
async function buildScopeKeys(
  env: Env,
  userId: string,
  orgs: { id: string; key_version?: number }[]
): Promise<Record<string, string>> {
  const scopeKeys: Record<string, string> = {};
  const oldPwd = env.WORKOS_COOKIE_PASSWORD_OLD?.trim() || "";

  scopeKeys[`account:${userId}`] = await deriveScopedKeyBase64(
    env.WORKOS_COOKIE_PASSWORD,
    "account",
    userId
  );

  if (oldPwd) {
    scopeKeys[`account:${userId}:old`] = await deriveScopedKeyBase64(oldPwd, "account", userId);
  }

  for (const org of orgs) {
    scopeKeys[`org:${org.id}`] = await deriveVersionedScopedKeyBase64(
      env.WORKOS_COOKIE_PASSWORD,
      "org",
      org.id,
      org.key_version || 1
    );
    if (oldPwd) {
      scopeKeys[`org:${org.id}:old`] = await deriveVersionedScopedKeyBase64(
        oldPwd,
        "org",
        org.id,
        org.key_version || 1
      );
    }
  }

  const projects = await queryTurso<{ id: string }>(
    env,
    `SELECT DISTINCT p.id
     FROM projects p
     LEFT JOIN org_members om ON om.org_id = p.org_id AND om.user_id = ?
     LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
     WHERE om.user_id IS NOT NULL OR pm.user_id IS NOT NULL`,
    [userId, userId]
  ).catch(() => [] as { id: string }[]);

  for (const proj of projects) {
    scopeKeys[`project:${proj.id}`] = await deriveScopedKeyBase64(
      env.WORKOS_COOKIE_PASSWORD,
      "project",
      proj.id
    );
    if (oldPwd) {
      scopeKeys[`project:${proj.id}:old`] = await deriveScopedKeyBase64(
        oldPwd,
        "project",
        proj.id
      );
    }
  }

  return scopeKeys;
}

// ── Helper: Hash device token with SHA-256 ────────────────────────────────────
async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(token));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ── Helper: Authenticate Bearer Device Token ──────────────────────────────────
async function authenticateDeviceToken(
  env: Env,
  authHeader: string | null
): Promise<{ userId: string; deviceId: string } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return null;

  const tokenHash = await hashToken(token);
  const rows = await queryTurso<{ user_id: string; device_id: string }>(
    env,
    "SELECT user_id, device_id FROM device_sessions WHERE token_hash = ? AND revoked_at IS NULL LIMIT 1",
    [tokenHash]
  );

  if (rows.length === 0) return null;
  return { userId: rows[0].user_id, deviceId: rows[0].device_id };
}

// ── 100% Vanilla Cloudflare Worker Export ─────────────────────────────────────
export async function handleRelayRequest(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method;
    const originCheck = getCorsHeadersForOrigin(request.headers.get("Origin"), env);
    if (!originCheck.allowed) {
      return new Response(JSON.stringify({ error: "Forbidden origin" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    const cors = originCheck.headers;
    const json = (data: any, status = 200) => jsonResponse(data, status, cors);
    const errResp = (message: string, status = 400) => errorResponse(message, status, cors);

    // Handle CORS preflight
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (!(await enforceRateLimit(request, env, url.pathname))) {
      return errResp("Rate limit exceeded", 429);
    }

    try {
      // 1. GET / or GET /health
      if (method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
        return json({
          status: "ok",
          service: "superconsole-relay",
          architecture: "100% Vanilla Cloudflare Worker (Zero Dependencies)",
          version: "1.0.0",
          env: env.ENVIRONMENT || "development",
          timestamp: new Date().toISOString(),
        });
      }

      // 2. POST /v1/session: Initial Sign-in Exchange
      if (method === "POST" && url.pathname === "/v1/session") {
        const body: any = await request.json().catch(() => ({}));
        const { code, device_id, device_name, redirect_uri, code_verifier } = body;

        if (!code) {
          return errResp("Missing authorization code", 400);
        }

        // ── Idempotency cache: OAuth codes are single-use. If the client fires the
        //    callback URL twice (iOS webview double-navigation), the second hit must
        //    get the cached response instead of hitting WorkOS again (invalid_grant).
        //    Cache key = code hash. TTL = 90s (codes expire in ~10 min but we only
        //    need to absorb the duplicate within a few seconds of the first call).
        const codeHash = await hashToken(code);
        // Ensure table exists (self-bootstrapping, best-effort)
        await executeTurso(env,
          `CREATE TABLE IF NOT EXISTS code_exchange_cache (
             code_hash TEXT PRIMARY KEY,
             response_json TEXT NOT NULL,
             created_at TEXT NOT NULL DEFAULT (datetime('now'))
           )`, []
        ).catch(() => {});
        const cachedRows = await queryTurso<{ response_json: string }>(
          env,
          "SELECT response_json FROM code_exchange_cache WHERE code_hash = ? AND created_at >= datetime('now', '-90 seconds') LIMIT 1",
          [codeHash]
        ).catch(() => [] as { response_json: string }[]);
        if (cachedRows.length > 0) {
          // Return cached response — code was already exchanged successfully
          try {
            const cached = JSON.parse(cachedRows[0].response_json);
            return json(cached);
          } catch { /* fall through to fresh exchange */ }
        }

        // Exchange code with WorkOS API
        const tokenResp = await fetch("https://api.workos.com/user_management/authenticate", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.WORKOS_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            client_id: env.WORKOS_CLIENT_ID,
            client_secret: env.WORKOS_API_KEY,
            grant_type: "authorization_code",
            code,
            redirect_uri: redirect_uri || "http://localhost:4666/callback",
            ...(typeof code_verifier === "string" && code_verifier.length > 0
              ? { code_verifier }
              : {}),
          }),
        });

        if (!tokenResp.ok) {
          const errText = await tokenResp.text();
          return errResp(`WorkOS auth failed: ${errText}`, 401);
        }

        const authData: any = await tokenResp.json();
        const wu = authData.user;
        if (!wu || !wu.id) {
          return errResp("WorkOS returned no user identity", 400);
        }

        const workosId = String(wu.id);
        const email = String(wu.email || "").toLowerCase();
        const first = (wu.first_name || "").trim();
        const last = (wu.last_name || "").trim();
        const fullName = `${first} ${last}`.trim() || null;
        const avatarUrl = wu.profile_picture_url || null;

        // Upsert user in CentralDB
        const existingUsers = await queryTurso<{ id: string }>(
          env,
          "SELECT id FROM users WHERE workos_id = ? OR lower(email) = ? LIMIT 1",
          [workosId, email]
        );

        let userId: string;
        if (existingUsers.length > 0) {
          userId = existingUsers[0].id;
          await executeTurso(
            env,
            "UPDATE users SET workos_id = ?, email = ?, name = COALESCE(?, name), logo_url = COALESCE(?, logo_url) WHERE id = ?",
            [workosId, email, fullName, avatarUrl, userId]
          );
        } else {
          userId = `usr_${crypto.randomUUID().replace(/-/g, "")}`;
          await executeTurso(
            env,
            "INSERT INTO users (id, workos_id, email, name, logo_url, show_usage) VALUES (?, ?, ?, ?, ?, 0)",
            [userId, workosId, email, fullName, avatarUrl]
          );
        }

        // Query user organizations
        const orgs = await queryTurso<{
          id: string;
          name: string;
          plan: string;
          role: string;
          logo_url?: string;
          key_version?: number;
        }>(
          env,
          `SELECT o.id, o.name, o.plan, m.role, o.logo_url, COALESCE(o.key_version, 1) as key_version
           FROM org_members m
           JOIN organizations o ON o.id = m.org_id
           WHERE m.user_id = ?`,
          [userId]
        );

        // Derive per-scope keys for account, orgs, and projects (Client never sees WORKOS_COOKIE_PASSWORD)
        const scopeKeys = await buildScopeKeys(env, userId, orgs);

        // Generate random 256-bit device token
        const tokenBytes = new Uint8Array(32);
        crypto.getRandomValues(tokenBytes);
        const deviceToken = "sc_" + Buffer.from(tokenBytes).toString("base64url");
        const tokenHash = await hashToken(deviceToken);
        const finalDevId = device_id || `dev_${crypto.randomUUID().slice(0, 12)}`;

        // Ensure exactly one session row per device
        await executeTurso(
          env,
          `DELETE FROM device_sessions WHERE user_id = ? AND device_id = ?`,
          [userId, finalDevId]
        ).catch(() => {});

        await executeTurso(
          env,
          `INSERT INTO device_sessions (id, user_id, device_id, device_name, token_hash, created_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
          [`ds_${crypto.randomUUID()}`, userId, finalDevId, device_name || "Desktop", tokenHash]
        );

        // Fetch userdb credentials for this user (if they configured it on another device)
        const userdbRows = await queryTurso<{ url: string; token_encrypted: string; off_platform: number }>(
          env,
          "SELECT url, token_encrypted, off_platform FROM userdb WHERE user_id = ? LIMIT 1",
          [userId]
        ).catch(() => [] as { url: string; token_encrypted: string; off_platform: number }[]);

        let userdbSeed: { url: string; token: string; off_platform: number } | null = null;
        if (userdbRows.length > 0 && userdbRows[0].url && userdbRows[0].token_encrypted) {
          // Decrypt server-side so the client can re-encrypt with its own local key.
          // This avoids the cross-device key mismatch (Rust scoped key ≠ relay keyring key).
          const plainToken = await decryptUserdbToken(
            env.WORKOS_COOKIE_PASSWORD,
            userId,
            userdbRows[0].token_encrypted,
            env.WORKOS_COOKIE_PASSWORD_OLD
          );
          if (plainToken) {
            userdbSeed = { url: userdbRows[0].url, token: plainToken, off_platform: Number(userdbRows[0].off_platform ?? 0) };
          }
        }

        const responsePayload = {
          user: {
            id: userId,
            workos_id: workosId,
            email,
            name: fullName,
            avatar_url: avatarUrl,
          },
          orgs: orgs.map((o) => ({
            id: o.id,
            name: o.name,
            plan: o.plan,
            role: o.role,
            logo_url: o.logo_url || null,
          })),
          device_token: deviceToken,
          scope_keys: scopeKeys,
          ...(userdbSeed ? { userdb: userdbSeed } : {}),
          ...(env.ENABLE_DIRECT_USAGE_DB_ENDPOINT === "true" &&
          env.TURSO_USAGE_DATABASE_URL &&
          env.TURSO_USAGE_AUTH_TOKEN
            ? {
                usage_endpoint: {
                  url: env.TURSO_USAGE_DATABASE_URL,
                  token: env.TURSO_USAGE_AUTH_TOKEN,
                },
              }
            : {}),
          // CentralDB read-only token: clients cache in RAM for direct reads without relay roundtrip.
          ...(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN_READ_ONLY
            ? {
                central_endpoint: {
                  url: env.TURSO_DATABASE_URL,
                  token: env.TURSO_AUTH_TOKEN_READ_ONLY,
                },
              }
            : {}),
        };

        // Cache for 90s — absorbs iOS double-callback within seconds of login.
        // Best-effort: if the INSERT fails (table missing), just skip caching.
        await executeTurso(
          env,
          `INSERT OR IGNORE INTO code_exchange_cache (code_hash, response_json, created_at)
           VALUES (?, ?, datetime('now'))`,
          [codeHash, JSON.stringify(responsePayload)]
        ).catch(() => {});

        return json(responsePayload);
      }

      // 3. POST /v1/session/refresh: Daily Unlock & Scope Key Fetch
      if (method === "POST" && url.pathname === "/v1/session/refresh") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Invalid or revoked device token", 401);
        }

        // Update last_seen_at
        await executeTurso(
          env,
          "UPDATE device_sessions SET last_seen_at = datetime('now') WHERE user_id = ? AND device_id = ?",
          [auth.userId, auth.deviceId]
        );

        const users = await queryTurso<{
          id: string;
          workos_id: string;
          email: string;
          name?: string;
          logo_url?: string;
        }>(env, "SELECT id, workos_id, email, name, logo_url FROM users WHERE id = ? LIMIT 1", [
          auth.userId,
        ]);

        if (users.length === 0) {
          return errResp("User not found", 404);
        }
        const user = users[0];

        const orgs = await queryTurso<{
          id: string;
          name: string;
          plan: string;
          role: string;
          logo_url?: string;
          key_version?: number;
        }>(
          env,
          `SELECT o.id, o.name, o.plan, m.role, o.logo_url, COALESCE(o.key_version, 1) as key_version
           FROM org_members m
           JOIN organizations o ON o.id = m.org_id
           WHERE m.user_id = ?`,
          [auth.userId]
        );

        const scopeKeys = await buildScopeKeys(env, auth.userId, orgs);

        // Fetch userdb credentials for this user (if they configured it on another device)
        const refreshUserdbRows = await queryTurso<{ url: string; token_encrypted: string; off_platform: number }>(
          env,
          "SELECT url, token_encrypted, off_platform FROM userdb WHERE user_id = ? LIMIT 1",
          [auth.userId]
        ).catch(() => [] as { url: string; token_encrypted: string; off_platform: number }[]);

        let refreshUserdbSeed: { url: string; token: string; off_platform: number } | null = null;
        if (refreshUserdbRows.length > 0 && refreshUserdbRows[0].url && refreshUserdbRows[0].token_encrypted) {
          const plainToken = await decryptUserdbToken(
            env.WORKOS_COOKIE_PASSWORD,
            auth.userId,
            refreshUserdbRows[0].token_encrypted,
            env.WORKOS_COOKIE_PASSWORD_OLD
          );
          if (plainToken) {
            refreshUserdbSeed = { url: refreshUserdbRows[0].url, token: plainToken, off_platform: Number(refreshUserdbRows[0].off_platform ?? 0) };
          }
        }

        return json({
          user: {
            id: user.id,
            workos_id: user.workos_id,
            email: user.email,
            name: user.name || null,
            avatar_url: user.logo_url || null,
          },
          orgs: orgs.map((o) => ({
            id: o.id,
            name: o.name,
            plan: o.plan,
            role: o.role,
            logo_url: o.logo_url || null,
          })),
          scope_keys: scopeKeys,
          ...(refreshUserdbSeed ? { userdb: refreshUserdbSeed } : {}),
          ...(env.ENABLE_DIRECT_USAGE_DB_ENDPOINT === "true" &&
          env.TURSO_USAGE_DATABASE_URL &&
          env.TURSO_USAGE_AUTH_TOKEN
            ? {
                usage_endpoint: {
                  url: env.TURSO_USAGE_DATABASE_URL,
                  token: env.TURSO_USAGE_AUTH_TOKEN,
                },
              }
            : {}),
          // CentralDB read-only token: clients cache in RAM for direct reads without relay roundtrip.
          ...(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN_READ_ONLY
            ? {
                central_endpoint: {
                  url: env.TURSO_DATABASE_URL,
                  token: env.TURSO_AUTH_TOKEN_READ_ONLY,
                },
              }
            : {}),
        });
      }

      // 4. POST /v1/usage: Daily Rollup Ingestion (server-side cost + caps + monotonic check)
      if (method === "POST" && url.pathname === "/v1/usage") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { date, total_tokens, input_tokens, cached_tokens, output_tokens, model, models, session_count } = body;

        if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          return errResp("Invalid or missing date parameter (YYYY-MM-DD)", 400);
        }

        let resolvedTokens = total_tokens;
        if (resolvedTokens === undefined && Array.isArray(models)) {
          resolvedTokens = models.reduce(
            (sum: number, m: any) =>
              sum +
              Number(m?.input_tokens || 0) +
              Number(m?.cached_tokens || 0) +
              Number(m?.output_tokens || 0) +
              Number(m?.reasoning_tokens || 0),
            0
          );
        }
        if (
          typeof resolvedTokens !== "number" ||
          !Number.isFinite(resolvedTokens) ||
          !Number.isSafeInteger(resolvedTokens) ||
          resolvedTokens < 0 ||
          resolvedTokens > MAX_DAILY_USAGE_TOKENS
        ) {
          return errResp(`total_tokens must be an integer between 0 and ${MAX_DAILY_USAGE_TOKENS}`, 400);
        }

        const resolvedSessions = session_count === undefined ? 1 : session_count;
        if (
          typeof resolvedSessions !== "number" ||
          !Number.isFinite(resolvedSessions) ||
          !Number.isSafeInteger(resolvedSessions) ||
          resolvedSessions < 0 ||
          resolvedSessions > MAX_DAILY_USAGE_SESSIONS
        ) {
          return errResp(`session_count must be an integer between 0 and ${MAX_DAILY_USAGE_SESSIONS}`, 400);
        }

        if (Array.isArray(models)) {
          if (models.length > 200) {
            return errResp("Too many model entries", 400);
          }
          for (const m of models) {
            for (const k of ["input_tokens", "cached_tokens", "output_tokens", "reasoning_tokens"]) {
              const v = m?.[k] ?? 0;
              if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > MAX_DAILY_USAGE_TOKENS) {
                return errResp(`Invalid model token count for ${k}`, 400);
              }
            }
          }
        }

        const recomputedCostUsd = recomputeUsageCostUsd({
          total_tokens: resolvedTokens,
          input_tokens,
          cached_tokens,
          output_tokens,
          model,
          models,
        });

        const prevRows = await queryTurso<{
          total_tokens: number;
          total_cost_usd: number;
          session_count: number;
        }>(
          env,
          "SELECT total_tokens, total_cost_usd, session_count FROM user_usage WHERE user_id = ? AND date = ? LIMIT 1",
          [auth.userId, date]
        ).catch(() => [] as { total_tokens: number; total_cost_usd: number; session_count: number }[]);

        if (prevRows.length > 0) {
          const prev = prevRows[0];
          const prevTokens = Number(prev.total_tokens || 0);
          const prevCost = Number(prev.total_cost_usd || 0);
          const prevSessions = Number(prev.session_count || 0);
          if (
            resolvedTokens < prevTokens ||
            resolvedSessions < prevSessions ||
            recomputedCostUsd + 1e-9 < prevCost
          ) {
            return errResp("Usage totals cannot decrease", 400);
          }
        }

        await executeTurso(
          env,
          `INSERT INTO user_usage (id, user_id, date, total_tokens, total_cost_usd, session_count, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(user_id, date) DO UPDATE SET
             total_tokens = excluded.total_tokens,
             total_cost_usd = excluded.total_cost_usd,
             session_count = excluded.session_count,
             updated_at = datetime('now')`,
          [
            `uuse_${crypto.randomUUID()}`,
            auth.userId,
            date,
            resolvedTokens,
            recomputedCostUsd,
            resolvedSessions,
          ]
        );

        // Also update server-side UsageDB using Relay's TURSO_USAGE_AUTH_TOKEN (never sent to client)
        if (env.TURSO_USAGE_DATABASE_URL && env.TURSO_USAGE_AUTH_TOKEN) {
          const usageEnv: TursoEnv = {
            TURSO_DATABASE_URL: env.TURSO_USAGE_DATABASE_URL,
            TURSO_AUTH_TOKEN: env.TURSO_USAGE_AUTH_TOKEN,
          };
          await executeTurso(
            usageEnv,
            `INSERT INTO user_usage (id, user_id, tokens_total, cost_usd, session_count, updated_at)
             VALUES (?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
               tokens_total = MAX(COALESCE(user_usage.tokens_total, 0), excluded.tokens_total),
               cost_usd = MAX(COALESCE(user_usage.cost_usd, 0), excluded.cost_usd),
               session_count = MAX(COALESCE(user_usage.session_count, 0), excluded.session_count),
               updated_at = datetime('now')`,
            [auth.userId, auth.userId, resolvedTokens, recomputedCostUsd, resolvedSessions]
          ).catch(() => {});
        }

        return json({ success: true, computed_cost_usd: recomputedCostUsd });
      }

      // 5. DELETE /v1/session: Sign Out & Revoke Device
      if (method === "DELETE" && url.pathname === "/v1/session") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (auth) {
          await executeTurso(
            env,
            "UPDATE device_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND device_id = ?",
            [auth.userId, auth.deviceId]
          );
        }
        return json({ success: true, message: "Device session revoked" });
      }

      // 5b. DELETE /v1/account: Delete Account (CentralDB + UsageDB; UserDB untouched)
      if (method === "DELETE" && url.pathname === "/v1/account") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const userRows = await queryTurso<{ id: string; email: string | null }>(
          env,
          "SELECT id, email FROM users WHERE id = ? LIMIT 1",
          [auth.userId]
        ).catch(() => [] as { id: string; email: string | null }[]);
        const userEmail = userRows[0]?.email || null;

        // Track solo orgs & projects so we can clean up both CentralDB and UsageDB
        const ownedOrgs = await queryTurso<{ id: string }>(
          env,
          "SELECT id FROM organizations WHERE owner_id = ?",
          [auth.userId]
        ).catch(() => [] as { id: string }[]);

        const deletedOrgIds: string[] = [];
        const deletedProjectIds: string[] = [];

        for (const org of ownedOrgs) {
          const otherMembers = await queryTurso<{ user_id: string; role: string }>(
            env,
            "SELECT user_id, role FROM org_members WHERE org_id = ? AND user_id != ? ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC LIMIT 1",
            [org.id, auth.userId]
          ).catch(() => [] as { user_id: string; role: string }[]);

          if (otherMembers.length > 0) {
            // Transfer ownership to another member before removing the deleting user
            await executeTurso(
              env,
              "UPDATE organizations SET owner_id = ?, updated_at = datetime('now') WHERE id = ?",
              [otherMembers[0].user_id, org.id]
            ).catch(() => {});
          } else {
            deletedOrgIds.push(org.id);
            const orgProjects = await queryTurso<{ id: string }>(
              env,
              "SELECT id FROM projects WHERE org_id = ?",
              [org.id]
            ).catch(() => [] as { id: string }[]);

            for (const proj of orgProjects) {
              deletedProjectIds.push(proj.id);
              await executeTurso(env, "DELETE FROM project_members WHERE project_id = ?", [proj.id]).catch(() => {});
              await executeTurso(env, "DELETE FROM project_invitations WHERE project_id = ?", [proj.id]).catch(() => {});
              await executeTurso(env, "DELETE FROM project_llm_keys WHERE project_id = ?", [proj.id]).catch(() => {});
              await executeTurso(env, "DELETE FROM project_connectors WHERE project_id = ?", [proj.id]).catch(() => {});
              await executeTurso(env, "DELETE FROM worktrees WHERE project_id = ?", [proj.id]).catch(() => {});
              await executeTurso(env, "DELETE FROM projects WHERE id = ?", [proj.id]).catch(() => {});
            }

            await executeTurso(env, "DELETE FROM org_llm_keys WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM org_connectors WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM org_settings WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM org_invitations WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM org_members WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM devices WHERE org_id = ?", [org.id]).catch(() => {});
            await executeTurso(env, "DELETE FROM organizations WHERE id = ?", [org.id]).catch(() => {});
          }
        }

        // Remove memberships, invitations, account secrets, devices, and sessions
        await executeTurso(env, "DELETE FROM project_members WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM org_members WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM project_invitations WHERE inviter_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM org_invitations WHERE inviter_id = ?", [auth.userId]).catch(() => {});
        if (userEmail) {
          await executeTurso(env, "DELETE FROM project_invitations WHERE LOWER(email) = LOWER(?)", [userEmail]).catch(() => {});
          await executeTurso(env, "DELETE FROM org_invitations WHERE LOWER(email) = LOWER(?)", [userEmail]).catch(() => {});
        }
        await executeTurso(env, "DELETE FROM account_llm_keys WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM account_connectors WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM userdb WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM user_usage WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM devices WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(
          env,
          "UPDATE device_sessions SET revoked_at = datetime('now') WHERE user_id = ?",
          [auth.userId]
        ).catch(() => {});
        await executeTurso(env, "DELETE FROM device_sessions WHERE user_id = ?", [auth.userId]).catch(() => {});
        await executeTurso(env, "DELETE FROM users WHERE id = ?", [auth.userId]);

        // Purge UsageDB rows if configured (UserDB is intentionally left untouched)
        if (env.TURSO_USAGE_DATABASE_URL && env.TURSO_USAGE_AUTH_TOKEN) {
          const usageEnv: TursoEnv = {
            TURSO_DATABASE_URL: env.TURSO_USAGE_DATABASE_URL,
            TURSO_AUTH_TOKEN: env.TURSO_USAGE_AUTH_TOKEN,
          };
          await executeTurso(usageEnv, "DELETE FROM user_usage WHERE id = ?", [auth.userId]).catch(() => {});
          for (const orgId of deletedOrgIds) {
            await executeTurso(usageEnv, "DELETE FROM org_usage WHERE id = ?", [orgId]).catch(() => {});
          }
          for (const projId of deletedProjectIds) {
            await executeTurso(usageEnv, "DELETE FROM project_usage WHERE id = ?", [projId]).catch(() => {});
            await executeTurso(usageEnv, "DELETE FROM agent_usage WHERE project_id = ?", [projId]).catch(() => {});
          }
        }

        return json({ success: true, userdb_untouched: true });
      }

      // 6. POST /v1/profile: Update User Profile in CentralDB
      if (method === "POST" && url.pathname === "/v1/profile") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const {
          username,
          name,
          logo_url,
          bio,
          is_public,
          off_platform,
          go_local,
          presets,
          leaderboard,
        } = body;

        await executeTurso(
          env,
          `UPDATE users SET
             username = COALESCE(?, username),
             name = COALESCE(?, name),
             logo_url = COALESCE(?, logo_url),
             bio = COALESCE(?, bio, ''),
             is_public = COALESCE(?, is_public),
             off_platform = COALESCE(?, off_platform),
             go_local = COALESCE(?, go_local),
             presets = COALESCE(?, presets, '[]'),
             leaderboard = COALESCE(?, leaderboard),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
          [
            username !== undefined ? username : null,
            name !== undefined ? name : null,
            logo_url !== undefined ? logo_url : null,
            bio !== undefined ? (bio ?? "") : null,
            is_public !== undefined ? (is_public ? 1 : 0) : null,
            off_platform !== undefined ? (off_platform ? 1 : 0) : null,
            go_local !== undefined ? (go_local ? 1 : 0) : null,
            presets !== undefined ? (typeof presets === "string" ? presets : JSON.stringify(presets)) : null,
            leaderboard !== undefined ? (leaderboard ? 1 : 0) : null,
            auth.userId,
          ]
        );

        return json({ success: true });
      }

      // 7. POST /v1/project/settings: Update Project Settings in CentralDB
      if (method === "POST" && url.pathname === "/v1/project/settings") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const {
          project_id,
          default_run_mode,
          default_cli,
          default_provider,
          default_model,
          script_setup,
          script_run,
          script_teardown,
          script_auto_run,
          repo_url,
          description,
          tagline,
          details,
          logo_url,
          image_url,
          slider,
          is_active,
          is_public,
          show_usage,
          show_team,
        } = body;

        if (!project_id) {
          return errResp("Missing project_id", 400);
        }

        if (!(await authorizeScopeRole(env, auth.userId, "project", project_id, ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required to modify project settings/scripts", 403);
        }

        await executeTurso(
          env,
          `UPDATE projects SET
             default_run_mode = COALESCE(?, default_run_mode, 'cli'),
             default_cli = COALESCE(?, default_cli, 'claude'),
             default_provider = COALESCE(?, default_provider, 'anthropic'),
             default_model = COALESCE(?, default_model, ''),
             script_setup = COALESCE(?, script_setup, ''),
             script_run = COALESCE(?, script_run, ''),
             script_teardown = COALESCE(?, script_teardown, ''),
             script_auto_run = COALESCE(?, script_auto_run, 0),
             repo_url = COALESCE(?, repo_url, ''),
             description = COALESCE(?, description, ''),
             tagline = COALESCE(?, tagline, ''),
             details = COALESCE(?, details, ''),
             logo_url = COALESCE(?, logo_url),
             image_url = COALESCE(?, image_url, ''),
             slider = COALESCE(?, slider, '[]'),
             is_active = COALESCE(?, is_active, 1),
             is_public = COALESCE(?, is_public, 0),
             show_usage = COALESCE(?, show_usage, 0),
             show_team = COALESCE(?, show_team, 0),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
          [
            default_run_mode !== undefined ? default_run_mode : null,
            default_cli !== undefined ? default_cli : null,
            default_provider !== undefined ? default_provider : null,
            default_model !== undefined ? (default_model ?? "") : null,
            script_setup !== undefined ? (script_setup ?? "") : null,
            script_run !== undefined ? (script_run ?? "") : null,
            script_teardown !== undefined ? (script_teardown ?? "") : null,
            script_auto_run !== undefined ? (script_auto_run ? 1 : 0) : null,
            repo_url !== undefined ? (repo_url ?? "") : null,
            description !== undefined ? (description ?? "") : null,
            tagline !== undefined ? (tagline ?? "") : null,
            details !== undefined ? (details ?? "") : null,
            logo_url !== undefined ? logo_url : null,
            image_url !== undefined ? (image_url ?? "") : null,
            slider !== undefined ? (typeof slider === "string" ? slider : JSON.stringify(slider)) : null,
            is_active !== undefined ? (is_active ? 1 : 0) : null,
            is_public !== undefined ? (is_public ? 1 : 0) : null,
            show_usage !== undefined ? (show_usage ? 1 : 0) : null,
            show_team !== undefined ? (show_team ? 1 : 0) : null,
            project_id,
          ]
        );

        return json({ success: true });
      }

      // 8. POST /v1/org: Create Organization in CentralDB
      if (method === "POST" && url.pathname === "/v1/org") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { id, name } = body;
        if (!name || !name.trim()) {
          return errResp("Organization name is required", 400);
        }

        const orgId = (id && id.trim()) || `org_${crypto.randomUUID().replace(/-/g, "")}`;
        const orgName = name.trim();

        const existingOrg = await queryTurso<{ id: string; name: string; plan: string }>(
          env,
          "SELECT id, name, plan FROM organizations WHERE id = ? LIMIT 1",
          [orgId]
        );

        let role = "owner";
        let plan = "free";
        let resolvedName = orgName;

        if (existingOrg.length > 0) {
          const memberRows = await queryTurso<{ role: string }>(
            env,
            "SELECT role FROM org_members WHERE org_id = ? AND user_id = ? LIMIT 1",
            [orgId, auth.userId]
          );
          if (memberRows.length === 0) {
            return errResp("Forbidden: not a member of this organization", 403);
          }
          role = memberRows[0].role;
          plan = existingOrg[0].plan || "free";
          resolvedName = existingOrg[0].name || orgName;
        } else {
          await executeTurso(
            env,
            "INSERT INTO organizations (id, name, plan, owner_id) VALUES (?, ?, 'free', ?)",
            [orgId, orgName, auth.userId]
          );

          await executeTurso(
            env,
            "INSERT OR IGNORE INTO org_members (org_id, user_id, role) VALUES (?, ?, 'owner')",
            [orgId, auth.userId]
          );
        }

        const scopeKey = await deriveVersionedScopedKeyBase64(
          env.WORKOS_COOKIE_PASSWORD,
          "org",
          orgId,
          1
        );

        return json({
          id: orgId,
          name: resolvedName,
          plan,
          role,
          scope_key: scopeKey,
        });
      }

      // 9. POST /v1/project: Ensure/Create Project in CentralDB
      if (method === "POST" && url.pathname === "/v1/project") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { org_id, name, local_path_hint } = body;
        if (!name || !name.trim()) {
          return errResp("Project name is required", 400);
        }

        const orgId = org_id ? org_id.trim() : null;

        if (orgId) {
          const canManageOrg = await authorizeScopeRole(env, auth.userId, "org", orgId, ["owner", "admin"]);
          if (!canManageOrg) {
            return errResp("Forbidden: owner or admin role required", 403);
          }
        }

        if (body.id) {
          const requestedId = String(body.id).trim();
          const existingById = await queryTurso<{ id: string; org_id: string | null; name: string }>(
            env,
            "SELECT id, org_id, name FROM projects WHERE id = ? LIMIT 1",
            [requestedId]
          );
          if (existingById.length > 0) {
            const hasAccess = await authorizeScopeAccess(env, auth.userId, "project", requestedId);
            if (!hasAccess) {
              return errResp("Forbidden: user has no access to this project", 403);
            }
            const existingScopeKey = await deriveScopedKeyBase64(
              env.WORKOS_COOKIE_PASSWORD,
              "project",
              requestedId
            );
            return json({
              id: existingById[0].id,
              org_id: existingById[0].org_id,
              name: existingById[0].name,
              reused: true,
              scope_key: existingScopeKey,
            });
          }
        }

        if (orgId && local_path_hint) {
          const existing = await queryTurso<{ id: string }>(
            env,
            "SELECT id FROM projects WHERE org_id = ? AND local_path_hint = ? ORDER BY id LIMIT 1",
            [orgId, local_path_hint]
          );
          if (existing.length > 0) {
            const hasAccess = await authorizeScopeAccess(env, auth.userId, "project", existing[0].id);
            if (!hasAccess) {
              return errResp("Forbidden: user has no access to matched project", 403);
            }
            const existingScopeKey = await deriveScopedKeyBase64(
              env.WORKOS_COOKIE_PASSWORD,
              "project",
              existing[0].id
            );
            return json({
              id: existing[0].id,
              org_id: orgId,
              name: name.trim(),
              reused: true,
              scope_key: existingScopeKey,
            });
          }
        }

        const projectId = (body.id && String(body.id).trim()) || `proj_${crypto.randomUUID().replace(/-/g, "")}`;
        await executeTurso(
          env,
          "INSERT INTO projects (id, org_id, name, local_path_hint, show_usage) VALUES (?, ?, ?, ?, 0)",
          [projectId, orgId, name.trim(), local_path_hint || null]
        );

        await executeTurso(
          env,
          "INSERT OR IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, 'owner')",
          [projectId, auth.userId]
        );

        const scopeKey = await deriveScopedKeyBase64(
          env.WORKOS_COOKIE_PASSWORD,
          "project",
          projectId
        );

        return json({
          id: projectId,
          org_id: orgId,
          name: name.trim(),
          reused: false,
          scope_key: scopeKey,
        });
      }

      // 10. POST /v1/llm-keys: Save/Update LLM Key in CentralDB
      if (method === "POST" && url.pathname === "/v1/llm-keys") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { scope, scope_id, provider, api_key_encrypted, base_url, model, effort, extra_env } = body;
        if (!scope || !scope_id || !provider) {
          return errResp("Missing scope, scope_id, or provider", 400);
        }

        const tableMap: Record<string, [string, string]> = {
          account: ["account_llm_keys", "user_id"],
          org: ["org_llm_keys", "org_id"],
          project: ["project_llm_keys", "project_id"],
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeRole(env, auth.userId, scope, String(scope_id), ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required", 403);
        }
        const [tableName, idCol] = target;

        const id = body.id || `llm_${crypto.randomUUID().replace(/-/g, "")}`;
        await executeTurso(
          env,
          `INSERT INTO ${tableName} (id, ${idCol}, provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
           ON CONFLICT(${idCol}, provider) DO UPDATE SET
             api_key_encrypted = COALESCE(excluded.api_key_encrypted, ${tableName}.api_key_encrypted),
             base_url = excluded.base_url,
             model = excluded.model,
             effort = excluded.effort,
             extra_env = excluded.extra_env,
             updated_at = excluded.updated_at`,
          [id, scope_id, provider, api_key_encrypted || null, base_url || null, model || null, effort || null, extra_env || null]
        );

        return json({ success: true });
      }

      // 11. DELETE /v1/llm-keys: Delete LLM Key in CentralDB
      if (method === "DELETE" && url.pathname === "/v1/llm-keys") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { scope, scope_id, provider } = body;
        if (!scope || !scope_id || !provider) {
          return errResp("Missing scope, scope_id, or provider", 400);
        }

        const tableMap: Record<string, string> = {
          account: "account_llm_keys WHERE user_id = ? AND provider = ?",
          org: "org_llm_keys WHERE org_id = ? AND provider = ?",
          project: "project_llm_keys WHERE project_id = ? AND provider = ?",
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeRole(env, auth.userId, scope, String(scope_id), ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required", 403);
        }

        await executeTurso(env, `DELETE FROM ${target}`, [scope_id, provider]);
        return json({ success: true });
      }

      // 14. GET /v1/llm-keys: List LLM Keys from CentralDB
      if (method === "GET" && url.pathname === "/v1/llm-keys") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const scope = url.searchParams.get("scope");
        const scope_id = url.searchParams.get("scope_id");
        if (!scope || !scope_id) {
          return errResp("Missing scope or scope_id", 400);
        }

        const tableMap: Record<string, [string, string]> = {
          account: ["account_llm_keys", "user_id"],
          org: ["org_llm_keys", "org_id"],
          project: ["project_llm_keys", "project_id"],
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeAccess(env, auth.userId, scope, scope_id))) {
          return errResp("Forbidden: insufficient permissions for scope", 403);
        }
        const [tableName, idCol] = target;

        const rows = await queryTurso<{
          provider: string;
          api_key_encrypted: string | null;
          base_url: string | null;
          model: string | null;
          effort: string | null;
          extra_env: string | null;
          updated_at: string | null;
        }>(
          env,
          `SELECT provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at
           FROM ${tableName} WHERE ${idCol} = ? ORDER BY provider`,
          [scope_id]
        );

        return json({ keys: rows });
      }

      // 15. GET /v1/connectors: List Connectors from CentralDB
      if (method === "GET" && url.pathname === "/v1/connectors") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const scope = url.searchParams.get("scope");
        const scope_id = url.searchParams.get("scope_id");
        if (!scope || !scope_id) {
          return errResp("Missing scope or scope_id", 400);
        }

        const tableMap: Record<string, [string, string]> = {
          account: ["account_connectors", "user_id"],
          org: ["org_connectors", "org_id"],
          project: ["project_connectors", "project_id"],
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeAccess(env, auth.userId, scope, scope_id))) {
          return errResp("Forbidden: insufficient permissions for scope", 403);
        }
        const [tableName, idCol] = target;

        const rows = await queryTurso<{
          service: string;
          credentials_encrypted: string | null;
          status: string | null;
          updated_at: string | null;
        }>(
          env,
          `SELECT service, credentials_encrypted, status, updated_at
           FROM ${tableName} WHERE ${idCol} = ? ORDER BY service`,
          [scope_id]
        );

        return json({ connectors: rows });
      }

      // 16. GET /v1/projects: List user's projects from CentralDB (for workspace bootstrap)
      if (method === "GET" && url.pathname === "/v1/projects") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) return errResp("Unauthorized", 401);

        // Return all projects the user has access to via org_members or project_members
        const projects = await queryTurso<{ id: string; name: string; org_id: string }>(
          env,
          `SELECT DISTINCT p.id, p.name, p.org_id
           FROM projects p
           LEFT JOIN org_members m ON m.org_id = p.org_id AND m.user_id = ?
           LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
           WHERE m.user_id IS NOT NULL OR pm.user_id IS NOT NULL
           ORDER BY p.org_id, p.name`,
          [auth.userId, auth.userId]
        ).catch(() => [] as { id: string; name: string; org_id: string }[]);

        return json({ projects });
      }

      // 17b. GET /v1/sync/bootstrap: Batch sync — returns ALL llm-keys + connectors
      //      for account + all user orgs + all user projects in ONE relay call.
      //      Replaces N×2 per-project relay calls for llm-keys and connectors.
      if (method === "GET" && url.pathname === "/v1/sync/bootstrap") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) return errResp("Unauthorized", 401);

        const userId = auth.userId;

        // Fetch all orgs the user belongs to
        const orgRows = await queryTurso<{ org_id: string }>(
          env,
          `SELECT org_id FROM org_members WHERE user_id = ?`,
          [userId]
        ).catch(() => [] as { org_id: string }[]);
        const orgIds = orgRows.map(r => r.org_id);

        // Fetch all projects the user has access to (via org or direct project membership)
        const projectRows = await queryTurso<{ id: string; name: string; org_id: string }>(
          env,
          `SELECT DISTINCT p.id, p.name, p.org_id
           FROM projects p
           LEFT JOIN org_members m ON m.org_id = p.org_id AND m.user_id = ?
           LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
           WHERE m.user_id IS NOT NULL OR pm.user_id IS NOT NULL
           ORDER BY p.org_id, p.name`,
          [userId, userId]
        ).catch(() => [] as { id: string; name: string; org_id: string }[]);
        const projectIds = projectRows.map(r => r.id);

        // Helper: build parameterized IN clause
        const inClause = (ids: string[]) => ids.map(() => "?").join(",");

        // LLM keys: account
        const accountLlmKeys = await queryTurso<{
          provider: string; api_key_encrypted: string | null;
          base_url: string | null; model: string | null;
          effort: string | null; extra_env: string | null;
        }>(env,
          `SELECT provider, api_key_encrypted, base_url, model, effort, extra_env
           FROM account_llm_keys WHERE user_id = ?`,
          [userId]
        ).catch(() => []);

        // LLM keys: orgs (one query, all orgs)
        const orgLlmKeys = orgIds.length > 0 ? await queryTurso<{
          org_id: string; provider: string; api_key_encrypted: string | null;
          base_url: string | null; model: string | null;
          effort: string | null; extra_env: string | null;
        }>(env,
          `SELECT org_id, provider, api_key_encrypted, base_url, model, effort, extra_env
           FROM org_llm_keys WHERE org_id IN (${inClause(orgIds)})`,
          orgIds
        ).catch(() => []) : [];

        // LLM keys: projects (one query, all projects)
        const projectLlmKeys = projectIds.length > 0 ? await queryTurso<{
          project_id: string; provider: string; api_key_encrypted: string | null;
          base_url: string | null; model: string | null;
          effort: string | null; extra_env: string | null;
        }>(env,
          `SELECT project_id, provider, api_key_encrypted, base_url, model, effort, extra_env
           FROM project_llm_keys WHERE project_id IN (${inClause(projectIds)})`,
          projectIds
        ).catch(() => []) : [];

        // Connectors: account
        const accountConnectors = await queryTurso<{
          service: string; credentials_encrypted: string | null; status: string | null;
        }>(env,
          `SELECT service, credentials_encrypted, status FROM account_connectors WHERE user_id = ?`,
          [userId]
        ).catch(() => []);

        // Connectors: orgs (one query)
        const orgConnectors = orgIds.length > 0 ? await queryTurso<{
          org_id: string; service: string; credentials_encrypted: string | null; status: string | null;
        }>(env,
          `SELECT org_id, service, credentials_encrypted, status
           FROM org_connectors WHERE org_id IN (${inClause(orgIds)})`,
          orgIds
        ).catch(() => []) : [];

        // Connectors: projects (one query)
        const projectConnectors = projectIds.length > 0 ? await queryTurso<{
          project_id: string; service: string; credentials_encrypted: string | null; status: string | null;
        }>(env,
          `SELECT project_id, service, credentials_encrypted, status
           FROM project_connectors WHERE project_id IN (${inClause(projectIds)})`,
          projectIds
        ).catch(() => []) : [];

        return json({
          projects: projectRows,
          account_llm_keys:  accountLlmKeys,
          org_llm_keys:      orgLlmKeys,
          project_llm_keys:  projectLlmKeys,
          account_connectors: accountConnectors,
          org_connectors:     orgConnectors,
          project_connectors: projectConnectors,
        });
      }

      // 17. GET /v1/catalog/agents: List Public Catalog Agents
      if (method === "GET" && url.pathname === "/v1/catalog/agents") {
        try {
          const rows = await queryTurso<{
            id: string;
            name: string;
            description: string;
            category: string;
            image_url: string;
            skills: string;
            connectors: string;
            tags: string;
            version: number;
          }>(
            env,
            "SELECT id, name, description, category, image_url, skills, connectors, tags, version FROM agent_catalog ORDER BY name",
            []
          );
          return json({ agents: rows });
        } catch {
          return json({ agents: [] });
        }
      }

      // 17. GET /v1/org/members: List Organization Members & Invitations
      if (method === "GET" && url.pathname === "/v1/org/members") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const org_id = url.searchParams.get("org_id");
        if (!org_id) {
          return errResp("Missing org_id", 400);
        }
        if (!(await authorizeScopeRole(env, auth.userId, "org", org_id, ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required to view org members", 403);
        }

        const members = await queryTurso<{
          id: string;
          email: string;
          name: string | null;
          role: string;
        }>(
          env,
          "SELECT u.id, u.email, u.name, m.role FROM org_members m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.email",
          [org_id]
        );

        let invitations: { email: string; role: string }[] = [];
        try {
          invitations = await queryTurso<{ email: string; role: string }>(
            env,
            "SELECT email, role FROM org_invitations WHERE org_id = ? AND status = 'pending' ORDER BY email",
            [org_id]
          );
        } catch {
          // org_invitations might not be queried if table doesn't exist
        }

        const out = [
          ...members.map((m) => ({
            user_id: m.id,
            email: m.email,
            name: m.name,
            role: m.role,
            status: "active",
          })),
          ...invitations.map((inv) => ({
            user_id: null,
            email: inv.email,
            name: null,
            role: inv.role,
            status: "invited",
          })),
        ];

        return json({ members: out });
      }

      // 12. POST /v1/connectors: Save/Update Connector in CentralDB
      if (method === "POST" && url.pathname === "/v1/connectors") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { scope, scope_id, service, credentials_encrypted, config, is_active } = body;
        if (!scope || !scope_id || !service) {
          return errResp("Missing scope, scope_id, or service", 400);
        }

        const tableMap: Record<string, [string, string]> = {
          account: ["account_connectors", "user_id"],
          org: ["org_connectors", "org_id"],
          project: ["project_connectors", "project_id"],
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeRole(env, auth.userId, scope, String(scope_id), ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required", 403);
        }
        const [tableName, idCol] = target;

        const id = body.id || `conn_${crypto.randomUUID().replace(/-/g, "")}`;
        await executeTurso(
          env,
          `INSERT INTO ${tableName} (id, ${idCol}, service, credentials_encrypted, config, is_active, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
           ON CONFLICT(${idCol}, service) DO UPDATE SET
             credentials_encrypted = COALESCE(excluded.credentials_encrypted, ${tableName}.credentials_encrypted),
             config = excluded.config,
             is_active = excluded.is_active,
             updated_at = excluded.updated_at`,
          [id, scope_id, service, credentials_encrypted || null, config || "{}", is_active ? 1 : 0]
        );

        return json({ success: true });
      }

      // 13. DELETE /v1/connectors: Delete Connector in CentralDB
      if (method === "DELETE" && url.pathname === "/v1/connectors") {
        const auth = await authenticateDeviceToken(env, request.headers.get("Authorization"));
        if (!auth) {
          return errResp("Unauthorized", 401);
        }

        const body: any = await request.json().catch(() => ({}));
        const { scope, scope_id, service } = body;
        if (!scope || !scope_id || !service) {
          return errResp("Missing scope, scope_id, or service", 400);
        }

        const tableMap: Record<string, string> = {
          account: "account_connectors WHERE user_id = ? AND service = ?",
          org: "org_connectors WHERE org_id = ? AND service = ?",
          project: "project_connectors WHERE project_id = ? AND service = ?",
        };

        const target = tableMap[scope];
        if (!target) {
          return errResp("Invalid scope", 400);
        }
        if (!(await authorizeScopeRole(env, auth.userId, scope, String(scope_id), ["owner", "admin"]))) {
          return errResp("Forbidden: owner or admin role required", 403);
        }

        await executeTurso(env, `DELETE FROM ${target}`, [scope_id, service]);
        return json({ success: true });
      }

      return errResp("Not Found", 404);
    } catch (err: any) {
      console.error("[superconsole-relay] unhandled error:", err);
      return errResp("Internal Relay Error", 500);
    }
}

export default {
  fetch: handleRelayRequest,
};
