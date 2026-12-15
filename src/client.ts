/**
 * Thin client for the ItemStage REST API. One instance per request (the key
 * comes from the MCP caller), no caching, errors surfaced verbatim.
 */
export interface ApiErrorBody { error: { code: string; message: string; request_id?: string; details?: unknown } }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public requestId?: string, public details?: unknown) {
    super(message);
  }
}

/**
 * Sent on every API call. The API uses it to apply the workspace setting
 * "assistants may not delete"; it can only ever remove permissions.
 */
export const CLIENT_HEADER = 'x-itemstage-client';
export const CLIENT_NAME = 'mcp';

/**
 * Sent on every write. The API stores the answer to a write for 24 hours per
 * key, so the one automatic retry below (after a dropped connection) can never
 * apply a change twice: the API replays the first answer instead.
 */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** How long one upstream call (headers and body) may take before it is abandoned. */
export const UPSTREAM_TIMEOUT_MS = 30_000;

/** Creates are not idempotent, so the caller must look before retrying one. */
export function timeoutMessage(ms: number = UPSTREAM_TIMEOUT_MS): string {
  return `ItemStage API did not respond within ${Math.round(ms / 1000)} seconds. List before you retry a create.`;
}

/** Thrown when the upstream API did not answer in time. Not an ApiError: there is no status or request id to quote. */
export class ApiTimeoutError extends Error {
  constructor(ms: number = UPSTREAM_TIMEOUT_MS) {
    super(timeoutMessage(ms));
    this.name = 'ApiTimeoutError';
  }
}

/** True for the error fetch throws when its AbortSignal fires (AbortSignal.timeout gives a TimeoutError). */
export function isAbortError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && 'name' in e && ((e as { name: unknown }).name === 'AbortError' || (e as { name: unknown }).name === 'TimeoutError');
}

export interface ApiClientOptions {
  baseUrl: string;
  apiKey: string;
  fetch?: typeof fetch;
  userAgent?: string;
  /** Per-call deadline in milliseconds (default UPSTREAM_TIMEOUT_MS). */
  timeoutMs?: number;
}

export class ApiClient {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  constructor(private readonly opts: ApiClientOptions) {
    this.base = opts.baseUrl.replace(/\/+$/, '');
    this.fetchFn = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  }

  async call(method: string, path: string, query: Record<string, string> = {}, body?: Record<string, unknown>, text = false): Promise<unknown> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.opts.apiKey}`,
      accept: text ? 'text/csv, text/html, application/json' : 'application/json',
      'user-agent': this.opts.userAgent ?? 'itemstage-mcp',
      [CLIENT_HEADER]: CLIENT_NAME,
    };
    const isWrite = WRITE_METHODS.has(method.toUpperCase());
    if (isWrite) headers[IDEMPOTENCY_HEADER] = `mcp-${crypto.randomUUID()}`;
    // The signal covers the whole exchange, body included, so a stalled stream cannot hang the tool call.
    const init: RequestInit = { method, headers, signal: AbortSignal.timeout(this.timeoutMs) };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    let res: Response;
    let raw: string;
    try {
      try {
        res = await this.fetchFn(url.toString(), init);
      } catch (e) {
        // A connection that failed before any answer: try once more with the
        // same Idempotency-Key (reads are safe to repeat anyway). A timeout
        // is not retried: the request may still be running.
        if (isAbortError(e)) throw e;
        res = await this.fetchFn(url.toString(), { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
      }
      if (res.status === 204) return { ok: true };
      raw = await res.text();
    } catch (e) {
      if (isAbortError(e)) throw new ApiTimeoutError(this.timeoutMs);
      throw e;
    }
    const requestId = res.headers.get('x-request-id') ?? undefined;
    if (!res.ok) {
      let parsed: ApiErrorBody | undefined;
      try { parsed = JSON.parse(raw) as ApiErrorBody; } catch { /* non-JSON error */ }
      const e = parsed?.error;
      throw new ApiError(res.status, e?.code ?? `http_${res.status}`, e?.message ?? (raw.slice(0, 300) || res.statusText), e?.request_id ?? requestId, e?.details);
    }
    if (text) return raw;
    try { return JSON.parse(raw); } catch { return raw; }
  }
}
