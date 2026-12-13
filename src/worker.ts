/**
 * Cloudflare Worker entry.
 *
 *   mcp.itemstage.com/mcp   streamable-HTTP MCP endpoint (stateless; one
 *                           server per request, authenticated by the same
 *                           `isk_live_…` key the REST API uses)
 *   api.itemstage.com/*     transparent proxy to the Supabase edge function
 *                           (so the public API has a stable hostname)
 *   api.itemstage.com/docs  developer guide; /docs/reference = interactive
 *                           reference rendered from /v1/openapi.json
 */
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createServer, bearerFrom, API_KEY_RE, SERVER_NAME, SERVER_VERSION } from './server.js';
import { UPSTREAM_TIMEOUT_MS, isAbortError, timeoutMessage } from './client.js';
import { docsHtml, referenceHtml } from './docs.js';

export interface Env {
  API_BASE: string;
  PUBLIC_URL: string;
  /** Workers Rate Limiting binding ([[ratelimits]] in wrangler.toml). Absent in tests and in `wrangler dev` without it: then nothing is limited. */
  RATE_LIMITER?: RateLimit;
}

/** Matches `simple.limit` / `simple.period` on the binding in wrangler.toml. */
export const RATE_LIMIT_PER_MINUTE = 120;
/** How long one isolate trusts the `mcp_enabled` flag it last read from GET /v1/. */
export const MCP_FLAG_TTL_MS = 30_000;
export const MCP_PAUSED_MESSAGE = 'ItemStage MCP is paused for maintenance.';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version, accept',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-expose-headers': 'mcp-session-id, x-request-id',
  'access-control-max-age': '86400',
};

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
}

function html(body: string): Response {
  return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

function unauthorized(url: URL, message: string): Response {
  // Header values are ByteStrings: keep the JSON message as written, ASCII-fy the header copy.
  const ascii = message.replace(/"/g, "'").replace(/…/g, '...').replace(/→/g, '->').replace(/[^\x20-\x7e]/g, '');
  return json(401, { error: { code: 'unauthorized', message } }, {
    'www-authenticate': `Bearer realm="${url.host}", error="invalid_token", error_description="${ascii}"`,
  });
}

async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Rate-limit bucket: a hash of the bearer key (the key itself never leaves the request), else the caller's IP. */
export async function rateLimitKey(req: Request): Promise<string> {
  const token = bearerFrom(req.headers.get('authorization'));
  if (token) return `key:${await sha256Hex(token)}`;
  return `ip:${req.headers.get('cf-connecting-ip') ?? 'unknown'}`;
}

/** 429 when the caller is over the limit; null to carry on. Fails open when the binding is missing or errors. */
async function rateLimited(req: Request, env: Env): Promise<Response | null> {
  if (!env.RATE_LIMITER) return null;
  let success = true;
  try {
    ({ success } = await env.RATE_LIMITER.limit({ key: await rateLimitKey(req) }));
  } catch {
    return null;
  }
  if (success) return null;
  return json(429, {
    error: { code: 'rate_limited', message: `Too many requests. The limit is ${RATE_LIMIT_PER_MINUTE} per minute per API key. Wait 60 seconds and try again.` },
  }, { 'retry-after': '60' });
}

let mcpFlag: { enabled: boolean; expires: number } | undefined;

/** `mcp_enabled` from GET /v1/, cached per isolate for MCP_FLAG_TTL_MS. Fails open: an error or a missing field counts as enabled. */
async function mcpEnabled(env: Env): Promise<boolean> {
  const now = Date.now();
  if (mcpFlag && mcpFlag.expires > now) return mcpFlag.enabled;
  let enabled = true;
  try {
    const res = await fetch(`${env.API_BASE.replace(/\/+$/, '')}/`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5_000) });
    if (res.ok) {
      const body = await res.json() as { mcp_enabled?: unknown };
      if (typeof body.mcp_enabled === 'boolean') enabled = body.mcp_enabled;
    }
  } catch { /* fail open */ }
  mcpFlag = { enabled, expires: now + MCP_FLAG_TTL_MS };
  return enabled;
}

async function handleMcp(req: Request, env: Env, url: URL): Promise<Response> {
  if (!(await mcpEnabled(env))) return json(503, { error: { code: 'mcp_paused', message: MCP_PAUSED_MESSAGE } }, { 'retry-after': '60' });

  const token = bearerFrom(req.headers.get('authorization'));
  if (!token) return unauthorized(url, 'Send your ItemStage API key as "Authorization: Bearer isk_live_…" (Settings → API keys in the app)');
  if (!API_KEY_RE.test(token)) return unauthorized(url, 'That does not look like an ItemStage API key');

  const server = createServer({ apiKey: token, apiBase: env.API_BASE });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: every request stands alone
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(req);
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  } finally {
    // Close after the response is produced; the body has already been read for JSON responses.
    void transport.close().catch(() => {});
  }
}

/** Largest request body the proxy forwards. Photo uploads are base64 JSON and sit well under this. */
export const MAX_BODY_BYTES = 10 * 1024 * 1024;

function payloadTooLarge(): Response {
  return json(413, { error: { code: 'payload_too_large', message: `Request body is over the ${MAX_BODY_BYTES / 1024 / 1024} MB limit.` } });
}

/** Read a body of unknown length, giving up (and cancelling the stream) as soon as it passes `limit`. */
async function readCapped(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.byteLength; }
  return out;
}

async function proxyApi(req: Request, env: Env, url: URL): Promise<Response> {
  // https://api.itemstage.com/v1/jobs → {API_BASE minus /v1}/v1/jobs
  const upstreamRoot = env.API_BASE.replace(/\/v1\/?$/, '');
  const target = new URL(upstreamRoot + url.pathname + url.search);
  const headers = new Headers(req.headers);
  headers.delete('host');
  headers.set('x-forwarded-host', url.host);

  // Body cap. A declared length over the cap is refused outright; an undeclared
  // (chunked) body is read with a running count and refused once it passes the cap.
  let body: BodyInit | undefined;
  if (!['GET', 'HEAD'].includes(req.method) && req.body) {
    const declared = req.headers.get('content-length');
    if (declared !== null && /^\d+$/.test(declared)) {
      if (Number(declared) > MAX_BODY_BYTES) return payloadTooLarge();
      body = req.body;
    } else {
      const buffered = await readCapped(req.body, MAX_BODY_BYTES);
      if (buffered === null) return payloadTooLarge();
      body = buffered;
      headers.delete('content-length');
      headers.delete('transfer-encoding');
    }
  }

  let res: Response;
  try {
    res = await fetch(target.toString(), {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    if (isAbortError(e)) return json(504, { error: { code: 'upstream_timeout', message: timeoutMessage() } });
    throw e;
  }
  const h = new Headers(res.headers);
  if (!h.has('cache-control')) h.set('cache-control', 'private, no-store, max-age=0');
  return new Response(res.body, { status: res.status, headers: h });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    // Public API hostname: docs are served here, everything else is proxied to the edge function.
    if (url.hostname.startsWith('api.')) {
      const publicApi = `https://${url.host}/v1`;
      if (url.pathname === '/' || url.pathname === '') return Response.redirect(`${url.origin}/docs`, 302);
      if (url.pathname === '/docs' || url.pathname === '/docs/') return html(docsHtml(publicApi, env.PUBLIC_URL));
      if (url.pathname === '/docs/reference' || url.pathname === '/docs/reference/') return html(referenceHtml());
      return (await rateLimited(req, env)) ?? proxyApi(req, env, url);
    }
    if (url.pathname === '/docs' || url.pathname === '/docs/') {
      return Response.redirect(`https://${url.hostname.replace(/^mcp\./, 'api.')}/docs#mcp`, 302);
    }

    if (url.pathname === '/mcp') return (await rateLimited(req, env)) ?? handleMcp(req, env, url);
    if (url.pathname === '/health') return json(200, { status: 'ok', name: SERVER_NAME, version: SERVER_VERSION });
    if (url.pathname === '/' || url.pathname === '') {
      return json(200, {
        name: 'ItemStage MCP server',
        version: SERVER_VERSION,
        transport: 'streamable-http',
        endpoint: env.PUBLIC_URL,
        authentication: 'Authorization: Bearer isk_live_… (create a key under Settings → API keys in the ItemStage app)',
        api: env.API_BASE,
        docs: 'https://github.com/TetraCoreHQ/itemstage/blob/main/docs/API.md',
        claude_code: `claude mcp add --transport http itemstage ${env.PUBLIC_URL} --header "Authorization: Bearer isk_live_…"`,
      });
    }
    return json(404, { error: { code: 'not_found', message: 'Use /mcp' } });
  },
};
