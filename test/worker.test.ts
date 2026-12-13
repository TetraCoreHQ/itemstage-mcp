import { describe, it, expect, vi, afterEach } from 'vitest';
import worker, { MAX_BODY_BYTES, MCP_FLAG_TTL_MS, MCP_PAUSED_MESSAGE, rateLimitKey, type Env } from '../src/worker.js';

const env: Env = { API_BASE: 'https://upstream.test/functions/v1/api/v1', PUBLIC_URL: 'https://mcp.itemstage.com/mcp' };
const KEY = 'isk_live_' + 'a'.repeat(48);

/** Stand in for the upstream edge function. */
function stubUpstream(impl: (url: string, init: RequestInit) => Promise<Response> | Response) {
  const spy = vi.fn(impl);
  vi.stubGlobal('fetch', spy);
  return spy;
}

const timeoutError = () => new DOMException('The operation was aborted due to timeout', 'TimeoutError');

afterEach(() => vi.unstubAllGlobals());

describe('api.itemstage.com proxy', () => {
  it('forwards to the upstream root with a deadline', async () => {
    const spy = stubUpstream(() => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }));
    const res = await worker.fetch(new Request('https://api.itemstage.com/v1/jobs?limit=1', { headers: { authorization: `Bearer ${KEY}` } }), env);
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://upstream.test/functions/v1/api/v1/jobs?limit=1');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(res.headers.get('cache-control')).toBe('private, no-store, max-age=0');
  });

  it('answers 504 with the retry-safely message when the upstream times out', async () => {
    stubUpstream(() => Promise.reject(timeoutError()));
    const res = await worker.fetch(new Request('https://api.itemstage.com/v1/jobs', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }), env);
    expect(res.status).toBe(504);
    const body = await res.json() as { error: { code: string; message: string } };
    expect(body.error.code).toBe('upstream_timeout');
    expect(body.error.message).toBe('ItemStage API did not respond within 30 seconds. List before you retry a create.');
  });
});

describe('proxy body cap', () => {
  const post = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request('https://api.itemstage.com/v1/items', { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers }, ...({ duplex: 'half' } as object) });

  it('refuses a declared length over 10 MB without calling upstream', async () => {
    const spy = stubUpstream(() => new Response('{}'));
    const res = await worker.fetch(post('{}', { 'content-length': String(MAX_BODY_BYTES + 1) }), env);
    expect(res.status).toBe(413);
    expect((await res.json() as { error: { code: string } }).error.code).toBe('payload_too_large');
    expect(spy).not.toHaveBeenCalled();
  });

  it('counts an undeclared body and stops at 10 MB', async () => {
    const spy = stubUpstream(() => new Response('{}'));
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(chunk); sent += chunk.byteLength; },
    });
    const res = await worker.fetch(post(stream), env);
    expect(res.status).toBe(413);
    expect(spy).not.toHaveBeenCalled();
    expect(sent).toBeLessThan(MAX_BODY_BYTES + 3 * chunk.byteLength); // cancelled soon after the cap, not drained
  });

  it('forwards an undeclared body under the cap intact', async () => {
    let upstreamBody = '';
    const spy = stubUpstream(async (_url, init) => { upstreamBody = await new Response(init.body as BodyInit).text(); return new Response('{"id":"x"}', { status: 201 }); });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode('{"name":')); controller.enqueue(new TextEncoder().encode('"n"}')); controller.close(); },
    });
    const res = await worker.fetch(post(stream), env);
    expect(res.status).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(upstreamBody).toBe('{"name":"n"}');
  });
});

describe('rate limit', () => {
  const limiter = (success: boolean) => ({ limit: vi.fn(async (_o: { key: string }) => ({ success })) });
  const mcpPost = (headers: Record<string, string> = {}) =>
    new Request('https://mcp.itemstage.com/mcp', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers } });

  it('is off when the binding is absent', async () => {
    stubUpstream(() => new Response('{}'));
    const res = await worker.fetch(new Request('https://api.itemstage.com/v1/me'), env);
    expect(res.status).toBe(200);
  });

  it('answers 429 with Retry-After when over the limit', async () => {
    const spy = stubUpstream(() => new Response('{}'));
    const rl = limiter(false);
    const res = await worker.fetch(new Request('https://api.itemstage.com/v1/me', { headers: { authorization: `Bearer ${KEY}` } }), { ...env, RATE_LIMITER: rl });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect((await res.json() as { error: { code: string; message: string } }).error).toMatchObject({ code: 'rate_limited' });
    expect(spy).not.toHaveBeenCalled();
    const mcp = await worker.fetch(mcpPost({ authorization: `Bearer ${KEY}` }), { ...env, RATE_LIMITER: rl });
    expect(mcp.status).toBe(429);
  });

  it('buckets by a SHA-256 of the key, never the raw key, and by IP without one', async () => {
    stubUpstream(() => new Response('{}'));
    const rl = limiter(true);
    await worker.fetch(new Request('https://api.itemstage.com/v1/me', { headers: { authorization: `Bearer ${KEY}`, 'cf-connecting-ip': '203.0.113.9' } }), { ...env, RATE_LIMITER: rl });
    const { key } = rl.limit.mock.calls[0][0];
    expect(key).toMatch(/^key:[0-9a-f]{64}$/);
    expect(key).not.toContain(KEY);
    expect(key).toBe(await rateLimitKey(new Request('https://x.test', { headers: { authorization: `Bearer ${KEY}` } })));
    await worker.fetch(new Request('https://api.itemstage.com/v1/me', { headers: { 'cf-connecting-ip': '203.0.113.9' } }), { ...env, RATE_LIMITER: rl });
    expect(rl.limit.mock.calls[1][0].key).toBe('ip:203.0.113.9');
  });

  it('fails open when the binding throws', async () => {
    stubUpstream(() => new Response('{}'));
    const rl = { limit: vi.fn(async () => { throw new Error('binding down'); }) };
    const res = await worker.fetch(new Request('https://api.itemstage.com/v1/me'), { ...env, RATE_LIMITER: rl });
    expect(res.status).toBe(200);
  });
});

describe('mcp_enabled pause', () => {
  const mcpGet = () => new Request('https://mcp.itemstage.com/mcp', { headers: { accept: 'text/event-stream' } });
  const rootUrl = `${env.API_BASE}/`;
  let clock = new Date('2026-12-12T12:00:00Z').getTime();
  const freshCache = () => { clock += MCP_FLAG_TTL_MS + 1; vi.setSystemTime(clock); };

  it('returns 503 while the API says MCP is off, and caches the answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    freshCache();
    const spy = stubUpstream((url) => new Response(url === rootUrl ? '{"mcp_enabled":false}' : '{}'));
    const first = await worker.fetch(mcpGet(), env);
    expect(first.status).toBe(503);
    expect((await first.json() as { error: { message: string } }).error.message).toBe(MCP_PAUSED_MESSAGE);
    const second = await worker.fetch(mcpGet(), env);
    expect(second.status).toBe(503);
    expect(spy.mock.calls.filter(([u]) => u === rootUrl)).toHaveLength(1);
    vi.useRealTimers();
  });

  it('lets requests through when the flag is true, absent, or the lookup fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const upstream of [
      () => new Response('{"mcp_enabled":true}'),
      () => new Response('{"name":"ItemStage API"}'),
      () => Promise.reject(new Error('network')),
      () => new Response('nope', { status: 500 }),
    ]) {
      freshCache();
      stubUpstream(upstream);
      const res = await worker.fetch(mcpGet(), env);
      expect(res.status).toBe(401); // past the pause check, stopped by auth
    }
    vi.useRealTimers();
  });
});
