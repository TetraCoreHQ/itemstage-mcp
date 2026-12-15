import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { TOOLS, buildRequest } from '../src/tools.js';
import { annotationsFor, INSTRUCTIONS, dryRunConfirmed } from '../src/server.js';
import { ApiClient, CLIENT_HEADER } from '../src/client.js';
import { docsHtml } from '../src/docs.js';

const DRY_RUN_TOOLS = ['move_items', 'pack_items', 'apply_job_template', 'answer_item_questions', 'update_pack_back', 'import_items',
  'create_carrier_program', 'update_carrier_program', 'set_job_carrier_program', 'transfer_item'];

/** Non-DELETE tools that still take something away: the transfer removes the item from the sending facility. */
const DESTRUCTIVE_WRITES = ['transfer_item'];

describe('tool annotations (plan 2.18)', () => {
  it('every tool gets all four hints and openWorldHint is always false', () => {
    for (const t of TOOLS) {
      const a = annotationsFor(t);
      expect(a.title, t.name).toBe(t.title);
      for (const k of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint'] as const) {
        expect(typeof a[k], `${t.name}.${k}`).toBe('boolean');
      }
      expect(a.openWorldHint, t.name).toBe(false);
    }
  });

  it('reads are read-only, idempotent and never destructive', () => {
    for (const t of TOOLS.filter(t => t.method === 'GET')) {
      expect(annotationsFor(t), t.name).toMatchObject({ readOnlyHint: true, destructiveHint: false, idempotentHint: true });
    }
  });

  it('every DELETE tool is destructive, and otherwise only the listed removals are', () => {
    for (const t of TOOLS) {
      expect(annotationsFor(t).destructiveHint, t.name).toBe(t.method === 'DELETE' || DESTRUCTIVE_WRITES.includes(t.name));
    }
  });

  it('PUT and PATCH tools are idempotent; creates and moves are not', () => {
    for (const t of TOOLS.filter(t => t.method === 'PUT' || t.method === 'PATCH')) {
      expect(annotationsFor(t).idempotentHint, t.name).toBe(true);
    }
    for (const name of ['create_item', 'create_job', 'move_item', 'move_items', 'advance_item', 'pack_items', 'upload_item_photo']) {
      expect(annotationsFor(TOOLS.find(t => t.name === name)!).idempotentHint, name).toBe(false);
    }
  });
});

describe('dry runs (plan 2.18)', () => {
  it('the bulk tools and pack-back scheduling take dry_run and send it in the body', () => {
    for (const name of DRY_RUN_TOOLS) {
      const t = TOOLS.find(x => x.name === name)!;
      expect(t.input, name).toHaveProperty('dry_run');
      const parsed = z.object(t.input).partial().safeParse({ dry_run: true });
      expect(parsed.success, name).toBe(true);
      const r = buildRequest(t, { id: 'x', dry_run: true });
      expect(r.body, name).toMatchObject({ dry_run: true });
      expect(r.query, name).not.toHaveProperty('dry_run');
    }
  });

  it('no other tool offers dry_run (the API would refuse it)', () => {
    for (const t of TOOLS.filter(t => !DRY_RUN_TOOLS.includes(t.name))) {
      expect(t.input, t.name).not.toHaveProperty('dry_run');
    }
  });

  it('bulk tools and the server instructions ask for a dry run over 20 items', () => {
    for (const name of ['move_items', 'pack_items', 'answer_item_questions']) {
      expect(TOOLS.find(t => t.name === name)!.description, name).toMatch(/more than 20 items.*dry_run: true|dry_run: true.*more than 20/s);
    }
    expect(INSTRUCTIONS).toMatch(/over 20 items/);
    expect(INSTRUCTIONS).toMatch(/dry_run: true/);
  });
});

describe('dry-run confirmation', () => {
  it('only a dry_run: true answer counts as confirmed', () => {
    expect(dryRunConfirmed({ dry_run: true, moved_count: 2 })).toBe(true);
    expect(dryRunConfirmed({ moved_count: 2 })).toBe(false);
    expect(dryRunConfirmed({ dry_run: 'true' })).toBe(false);
    expect(dryRunConfirmed(null)).toBe(false);
    expect(dryRunConfirmed('ok')).toBe(false);
  });
});

describe('soft delete and restore tools', () => {
  it('delete_item and delete_photo send reason on the query string', () => {
    for (const name of ['delete_item', 'delete_photo']) {
      const t = TOOLS.find(x => x.name === name)!;
      const r = buildRequest(t, { id: 'x', reason: 'duplicate' });
      expect(r.query, name).toEqual({ reason: 'duplicate' });
      expect(r.body, name).toBeUndefined();
    }
  });
  it('restore tools are idempotent writes; get_item_events is read-only', () => {
    for (const name of ['restore_item', 'restore_photo']) {
      const t = TOOLS.find(x => x.name === name)!;
      expect([t.method, t.scope], name).toEqual(['POST', 'write']);
      expect(annotationsFor(t), name).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
    }
    const ev = TOOLS.find(x => x.name === 'get_item_events')!;
    expect([ev.method, ev.path]).toEqual(['GET', '/items/{id}/events']);
    expect(annotationsFor(ev).readOnlyHint).toBe(true);
  });
});

describe('client identification', () => {
  it('marks every API call as coming from the MCP server', async () => {
    let seen: Record<string, string> | undefined;
    const f = (async (_url: string, init: RequestInit) => { seen = init.headers as Record<string, string>; return new Response('{}'); }) as unknown as typeof fetch;
    await new ApiClient({ baseUrl: 'https://api.test/v1', apiKey: 'k', fetch: f }).call('DELETE', '/photos/x');
    expect(CLIENT_HEADER).toBe('x-itemstage-client');
    expect(seen![CLIENT_HEADER]).toBe('mcp');
  });
});

describe('docs page', () => {
  const html = docsHtml('https://api.itemstage.com/v1', 'https://mcp.itemstage.com/mcp');
  it('carries the versioning policy, limits and assistant guardrails', () => {
    expect(html).toContain('id="versioning"');
    expect(html).toContain('90 days');
    expect(html).toContain('Sunset');
    expect(html).toContain('id="changelog"');
    expect(html).toContain('300 requests per minute');
    expect(html).toContain('daily_mutation_cap');
    expect(html).toContain('assistant_delete_disabled');
    expect(html).toContain('dry_run');
  });
});

describe('organisation, transfer and compliance archive tools (plans 4.7, 4.8)', () => {
  const tool = (n: string) => TOOLS.find(t => t.name === n)!;
  const ID = '11111111-1111-4111-8111-111111111111';
  const DEST = '22222222-2222-4222-8222-222222222222';

  it('maps each tool to its route and scope', () => {
    const want: Record<string, [string, string, string]> = {
      list_organizations: ['GET', '/organizations', 'read'],
      get_organization: ['GET', '/organizations/{id}', 'read'],
      get_organization_rollup: ['GET', '/organizations/{id}/rollup', 'read'],
      transfer_item: ['POST', '/items/{id}/transfer', 'write'],
      request_compliance_archive: ['POST', '/compliance/archives', 'write'],
      list_compliance_archives: ['GET', '/compliance/archives', 'read'],
      get_compliance_archive: ['GET', '/compliance/archives/{id}', 'read'],
    };
    for (const [n, [method, path, scope]] of Object.entries(want)) {
      expect([tool(n).method, tool(n).path, tool(n).scope], n).toEqual([method, path, scope]);
    }
  });

  it('the rollup sends its filters on the query string', () => {
    const t = tool('get_organization_rollup');
    const parsed = z.object(t.input).parse({ id: ID, facility_id: DEST, from: '2026-10-01', to: '2026-12-01', stuck_hours: 48 });
    const r = buildRequest(t, parsed);
    expect(r.path).toBe(`/organizations/${ID}/rollup`);
    expect(r.query).toEqual({ facility_id: DEST, from: '2026-10-01', to: '2026-12-01', stuck_hours: '48' });
    expect(r.body).toBeUndefined();
    expect(z.object(t.input).safeParse({ id: ID, facility_id: 'nope' }).success).toBe(false);
  });

  it('transfer_item sends destination, location, note and dry_run in the body', () => {
    const t = tool('transfer_item');
    const r = buildRequest(t, { id: ID, destination_job_id: DEST, note: 'Moving to the north site', dry_run: true });
    expect(r.path).toBe(`/items/${ID}/transfer`);
    expect(r.body).toEqual({ destination_job_id: DEST, note: 'Moving to the north site', dry_run: true });
    const schema = z.object(t.input);
    expect(schema.safeParse({ id: ID }).success).toBe(false);
    expect(schema.safeParse({ id: ID, destination_job_id: DEST, note: 'x'.repeat(1001) }).success).toBe(false);
    expect(t.description).toMatch(/R2v3/);
    expect(t.description).toMatch(/Multi-site/);
    expect(t.description).toMatch(/owner or admin in both/);
  });

  it('transfer_item is a destructive, non-idempotent write; the archive request is a plain write', () => {
    expect(annotationsFor(tool('transfer_item'))).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: false });
    expect(annotationsFor(tool('request_compliance_archive'))).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: false });
    expect(buildRequest(tool('request_compliance_archive'), {}).body).toEqual({});
  });

  it('the archive detail mentions the one-hour download link', () => {
    expect(tool('get_compliance_archive').description).toMatch(/download_url.*one hour/);
    expect(buildRequest(tool('get_compliance_archive'), { id: ID }).path).toBe(`/compliance/archives/${ID}`);
  });
});
