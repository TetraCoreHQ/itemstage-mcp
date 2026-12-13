import { describe, it, expect, vi, afterEach } from 'vitest';
import worker, { MAX_BODY_BYTES, type Env } from '../src/worker.js';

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
