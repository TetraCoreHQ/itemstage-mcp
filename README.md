# ItemStage MCP server

Lets an AI assistant work inside an ItemStage workspace: list and create jobs,
set up areas and racks, register items, move them between locations and
stages, answer process questions, upload photos, export CSVs and manage
workflow settings. Every tool is a thin wrapper over one operation of the
[ItemStage REST API v1](https://api.itemstage.com/docs),
so the same permissions and workflow gates apply as in the app.

Product: <https://itemstage.com> · Developers: <https://itemstage.com/developers> · API reference: <https://api.itemstage.com/docs>

- **Hosted endpoint:** `https://mcp.itemstage.com/mcp` (streamable HTTP)
- **Auth:** `Authorization: Bearer isk_live_…`. Create a key in the ItemStage
  app under **Settings → API keys** (owner or admin). A user key acts as the
  person who created it; a service key acts as the workspace and keeps working
  when that person leaves.
- **Plans:** included on every ItemStage plan.
- **Tools:** 119, one per API operation. Names are plain verbs: `list_jobs`,
  `create_item`, `move_item`, `advance_item`, `answer_item_questions`,
  `upload_item_photo`, `export_job_csv`, …
- **Multi-site and compliance:** `list_organizations`, `get_organization`,
  `get_organization_rollup` and `transfer_item` for organisations of
  facilities on the Multi-site plan (user keys only for the organisation
  tools); `request_compliance_archive`, `list_compliance_archives` and
  `get_compliance_archive` for the owner of an R2v3 workspace.

## Connect

**Claude Code**

```bash
claude mcp add --transport http itemstage https://mcp.itemstage.com/mcp \
  --header "Authorization: Bearer isk_live_…"
```

**Claude Desktop / Cursor / anything that speaks stdio** (package [`@itemstage/mcp`](https://www.npmjs.com/package/@itemstage/mcp))

```json
{
  "mcpServers": {
    "itemstage": {
      "command": "npx",
      "args": ["-y", "@itemstage/mcp"],
      "env": { "ITEMSTAGE_API_KEY": "isk_live_…" }
    }
  }
}
```

**Any client that supports remote MCP with a bearer header:** point it at the
hosted endpoint and send the key as `Authorization: Bearer …`.

## What a session looks like

1. `get_me` tells the assistant which workspace it is in and what the key may do.
2. `list_jobs` → `list_job_locations` → `list_items` to find things.
3. `create_item`, `move_item`, `answer_item_questions`, `upload_item_photo`,
   `advance_item` to do work. A refused move explains what is missing
   (unanswered required question, photo minimum, disposition) so the assistant
   can fix it and retry.
4. `export_job_csv` for a report.

## Guardrails

- **Tool hints.** Every tool carries MCP annotations: `readOnlyHint` on reads,
  `destructiveHint` on the `delete_*`, `remove_*`, `revoke_*` and `reset_*`
  tools and on `transfer_item` (the item leaves the sending facility), `idempotentHint` where repeating a call changes nothing more, and
  `openWorldHint: false` on all of them.
- **Dry runs.** `move_items`, `pack_items`, `apply_job_template`,
  `answer_item_questions` and `transfer_item` take `dry_run: true`: the API runs the request,
  reports what would change and what would be skipped, and rolls it back.
  Their descriptions and the server instructions tell assistants to dry-run
  any bulk change over 20 items and show the user the result first.
- **Assistants may not delete.** A workspace owner or admin can switch this on
  in the app (Settings, API keys). The API then refuses deletes that come
  through this server with `assistant_delete_disabled`; the server marks its
  calls with `x-itemstage-client: mcp`.
- **Safe retries.** Every write carries a fresh `Idempotency-Key`; if the
  connection drops before the API answers, the server retries once with the
  same key, so the change cannot be applied twice.
- **Daily write cap.** The API allows 2,000 writes per key per UTC day by
  default (`daily_mutation_cap` after that); reads keep working.

## API changes

The REST API's versioning and deprecation policy and its dated changelog are
on the docs site: https://api.itemstage.com/docs#versioning, with the dated
changelog at https://api.itemstage.com/docs#changelog. Breaking changes get at
least 90 days' notice and `Deprecation` / `Sunset` headers.

## Hosting

One Cloudflare Worker serves two hostnames:

| Host | Role |
|---|---|
| `mcp.itemstage.com` | this MCP server (`/mcp`, `/health`, `/`) |
| `api.itemstage.com` | transparent proxy to the Supabase edge function that runs the REST API |

Stateless: each request authenticates, builds a server, handles the message
and tears down. No sessions, no Durable Objects, no stored keys.

### Limits

- **Rate limit:** 120 requests per minute per API key, on both hostnames.
  The bucket is a SHA-256 of the key (the key itself is never stored); calls
  without a key share a bucket per client IP. Over the limit you get `429`
  with `Retry-After: 60` and a JSON error body (`rate_limited`).
- **Timeout:** every call to the ItemStage API is given 30 seconds. After that
  a tool returns the error "ItemStage API did not respond within 30 seconds.
  List before you retry a create." and the proxy returns `504`
  (`upstream_timeout`). Creates are not idempotent, so list first.
- **Body size:** the proxy refuses request bodies over 10 MB with `413`
  (`payload_too_large`).
- **Maintenance:** when the API reports `mcp_enabled: false`, `/mcp` answers
  `503` "ItemStage MCP is paused for maintenance." (checked every 30 seconds;
  the REST proxy is unaffected).

## Develop

```bash
npm install
npm run typecheck
npm test                 # tool table ⊇ OpenAPI ops, request building, client, auth
npm run dev              # wrangler dev → http://localhost:8787/mcp
npm run deploy           # wrangler deploy (needs Cloudflare auth)
```

`test/fixtures/openapi.json` is a copy of the live `GET /v1/openapi.json`;
refresh it when the API gains operations so the coverage test stays honest.

Local stdio build: `npm run build && ITEMSTAGE_API_KEY=… node dist/bin.js`.

Release: bump `version` in `package.json` and `server.json` together, then
push a `v*` tag; the Publish workflow handles npm and the registry.

## Try it on Glama

[![ItemStage MCP server](https://glama.ai/mcp/servers/TetraCoreHQ/itemstage-mcp/badges/score.svg)](https://glama.ai/mcp/servers/TetraCoreHQ/itemstage-mcp)

The [Glama listing](https://glama.ai/mcp/servers/TetraCoreHQ/itemstage-mcp) lets you browse the server's tools and check its quality score before you install it, and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector).

## License

MIT.

## Status

- 2026-11-25: **live.** Deployed to Cloudflare Workers with custom domains
  `mcp.itemstage.com` and `api.itemstage.com`; see the private deployment
  runbook for how to deploy.
- 2026-11-26: repo public; `@itemstage/mcp@0.1.0` on npm; listed in the
  official MCP registry as `io.github.TetraCoreHQ/itemstage-mcp` (published by
  `.github/workflows/publish.yml` through GitHub OIDC, the only way the org
  namespace is accepted). Releases: bump both versions, push a `v*` tag.
