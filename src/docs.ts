/**
 * Developer documentation served on api.itemstage.com:
 *   /docs            written guide (this file)
 *   /docs/reference  interactive reference rendered from /v1/openapi.json
 */

const CSS = `
:root{--bg:#ffffff;--fg:#1a1d23;--muted:#5b6472;--line:#e3e6ea;--card:#f6f7f9;--accent:#1d6fd6;--code:#f1f3f5;--ok:#1f7a4d;--warn:#9a6700}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--fg:#e6e8eb;--muted:#9aa3ad;--line:#262b33;--card:#161a20;--accent:#6ea8ff;--code:#1b2027;--ok:#5bc48a;--warn:#e3b341}}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
header{border-bottom:1px solid var(--line);padding:14px 16px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header strong{font-size:17px}header nav a{margin-right:14px;color:var(--muted)}header nav a.cta{color:var(--accent);font-weight:600}
.wrap{max-width:1180px;margin:0 auto;padding:0 16px;display:grid;grid-template-columns:230px 1fr;gap:40px}
aside{position:sticky;top:0;align-self:start;max-height:100vh;overflow:auto;padding:24px 0;font-size:14px}
aside a{display:block;color:var(--muted);padding:4px 0}aside a.sub{padding-left:14px;font-size:13px}
main{padding:24px 0 80px;min-width:0}
h1{font-size:30px;margin:12px 0 6px}h2{font-size:22px;margin:44px 0 10px;padding-top:10px;border-top:1px solid var(--line)}h3{font-size:17px;margin:26px 0 8px}
p,li{max-width:76ch}.lead{font-size:18px;color:var(--muted)}
code{font:13.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--code);padding:1px 5px;border-radius:4px}
pre{background:var(--code);border:1px solid var(--line);border-radius:8px;padding:14px 16px;overflow:auto}pre code{background:none;padding:0}
table{border-collapse:collapse;width:100%;font-size:14.5px;margin:10px 0}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:600}
td code{white-space:nowrap}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:14px 0}
.pill{display:inline-block;font-size:12px;font-weight:600;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);margin-right:4px}
.m{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;font-weight:700;padding:1px 6px;border-radius:4px;color:#fff;background:var(--muted)}
.m.get{background:#1f7a4d}.m.post{background:#1d6fd6}.m.patch,.m.put{background:#9a6700}.m.delete{background:#b42318}
footer{border-top:1px solid var(--line);color:var(--muted);font-size:13px;padding:18px 16px;text-align:center}
@media (max-width:860px){.wrap{grid-template-columns:1fr;gap:0}aside{position:static;max-height:none;padding-bottom:0;border-bottom:1px solid var(--line)}}
`;

function head(title: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="How to use the ItemStage REST API and MCP server: keys, scopes, endpoints, examples.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%231d6fd6'/%3E%3Cpath d='M9 11h14M9 16h14M9 21h9' stroke='%23fff' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<style>${CSS}</style></head>`;
}

function header(active: 'guide' | 'reference'): string {
  return `<header><strong>ItemStage API</strong><nav>
<a href="/docs"${active === 'guide' ? ' style="color:var(--fg)"' : ''}>Guide</a>
<a href="/docs/reference"${active === 'reference' ? ' style="color:var(--fg)"' : ''}>Reference</a>
<a href="/v1/openapi.json">openapi.json</a>
<a href="https://app.itemstage.com" class="cta">Open the app</a></nav></header>`;
}

export function docsHtml(apiBase: string, mcpUrl: string): string {
  const row = (m: string, p: string, scope: string, what: string) =>
    `<tr><td><span class="m ${m.toLowerCase()}">${m}</span></td><td><code>${p}</code></td><td>${scope}</td><td>${what}</td></tr>`;
  const table = (rows: string) => `<table><thead><tr><th style="width:70px"></th><th>Path</th><th style="width:70px">Scope</th><th>What it does</th></tr></thead><tbody>${rows}</tbody></table>`;

  return `${head('ItemStage API docs')}<body>${header('guide')}
<div class="wrap">
<aside>
<a href="#start">Start here</a>
<a href="#keys">API keys and scopes</a>
<a href="#conventions">Conventions</a>
<a href="#errors" class="sub">Errors</a>
<a href="#model">How ItemStage is organised</a>
<a href="#walkthrough">Walkthrough</a>
<a href="#endpoints">Endpoints</a>
<a href="#ep-workspace" class="sub">Workspace</a>
<a href="#ep-jobs" class="sub">Jobs, locations, team, questions</a>
<a href="#ep-templates" class="sub">Templates</a>
<a href="#ep-items" class="sub">Items, moves, answers, photos</a>
<a href="#ep-webhooks" class="sub">Webhooks</a>
<a href="#webhooks">Webhooks</a>
<a href="#wh-verify" class="sub">Verifying signatures</a>
<a href="#service-keys">Service keys</a>
<a href="#idempotency">Idempotency-Key</a>
<a href="#custody">Chain-of-custody reports</a>
<a href="#mcp">MCP server for AI assistants</a>
<a href="#notes">Notes for integrators</a>
<a href="#limits">Rate limits and caps</a>
<a href="#assistants">Guardrails for AI assistants</a>
<a href="#versioning">Versioning and deprecation</a>
</aside>
<main>
<h1>ItemStage REST API</h1>
<p class="lead">Everything the ItemStage app can do with jobs, locations, items, stage and location moves, questions and answers, dispositions, photos, templates and workflow settings, over plain HTTPS and JSON.</p>

<div class="card">
<div><span class="pill">Base URL</span> <code>${apiBase}</code></div>
<div style="margin-top:6px"><span class="pill">Auth</span> <code>Authorization: Bearer isk_live_…</code></div>
<div style="margin-top:6px"><span class="pill">Spec</span> <a href="/v1/openapi.json">OpenAPI 3.1</a> · <a href="/docs/reference">interactive reference</a></div>
<div style="margin-top:6px"><span class="pill">MCP</span> <code>${mcpUrl}</code></div>
<div style="margin-top:6px"><span class="pill">More</span> <a href="https://itemstage.com/developers">API overview</a> · <a href="https://itemstage.com/developers/mcp">MCP server page</a> · <a href="https://itemstage.com/changelog">changelog</a></div>
</div>

<h2 id="start">Start here</h2>
<ol>
<li>Sign in to the ItemStage app as a workspace owner or admin and open <strong>Settings → API keys</strong>.</li>
<li>Create a key. Give it a name you will recognise later and pick its scopes. The secret is shown once, so copy it straight away.</li>
<li>Call <code>GET /me</code> with the key. If it comes back with your workspace name, you are set.</li>
</ol>
<pre><code>curl ${apiBase}/me \\
  -H "Authorization: Bearer isk_live_…"</code></pre>

<h2 id="keys">API keys and scopes</h2>
<p>A key belongs to one workspace and <strong>acts as the person who created it</strong>. Every request runs under that person's permissions and under the same workflow rules the app enforces: required questions, photo minimums, the disposition rule, location-bound questions. A key can never do more than its creator can, and audit fields on every record name a real person.</p>
<table><thead><tr><th>Scope</th><th>Allows</th></tr></thead><tbody>
<tr><td><code>read</code></td><td>All <code>GET</code> endpoints</td></tr>
<tr><td><code>write</code></td><td>Create, update and delete; moves, answers, photos</td></tr>
<tr><td><code>admin</code></td><td>API keys, workflow settings, stage names, dispositions. Only the workspace owner can grant it.</td></tr>
</tbody></table>
<p><code>admin</code> includes <code>write</code>, which includes <code>read</code>. The workspace role still applies underneath: an admin-scoped key held by a member cannot do owner-only things.</p>
<p>Revoke a key any time in the app or with <code>DELETE /api-keys/{id}</code>. Revocation is immediate.</p>
<p>A key for a server or an integration that should not depend on one person can be a <a href="#service-keys">service key</a> instead.</p>

<h2 id="conventions">Conventions</h2>
<ul>
<li>IDs are UUIDs. Timestamps are ISO 8601 in UTC.</li>
<li>Send JSON with <code>Content-Type: application/json</code>. Responses are JSON, except the CSV export.</li>
<li>Lists return <code>{ "data": [...], "meta": { "limit", "offset", "total" } }</code>. <code>limit</code> defaults to 50, maximum 200.</li>
<li><code>PATCH</code> accepts only the fields listed for that endpoint. Unknown fields are refused with a message that names them and, where there is a better endpoint, points to it.</li>
<li>Every response carries an <code>x-request-id</code> header. Quote it when you report a problem.</li>
<li>Nothing is cached. Responses are <code>no-store</code>.</li>
</ul>

<h3 id="errors">Errors</h3>
<pre><code>{ "error": { "code": "workflow_gate", "message": "Please answer all required process questions before moving to the next stage", "request_id": "3a04df26" } }</code></pre>
<table><thead><tr><th>Status</th><th>Code</th><th>Meaning</th></tr></thead><tbody>
<tr><td>400</td><td><code>bad_request</code></td><td>Malformed input or an unknown field.</td></tr>
<tr><td>401</td><td><code>unauthorized</code></td><td>Missing, unknown, revoked or expired key.</td></tr>
<tr><td>403</td><td><code>forbidden</code></td><td>The key lacks the scope, or the workspace role does not allow it.</td></tr>
<tr><td>403</td><td><code>assistant_delete_disabled</code></td><td>A delete sent through the MCP server in a workspace where assistants may not delete.</td></tr>
<tr><td>404</td><td><code>not_found</code></td><td>No such record in this workspace.</td></tr>
<tr><td>409</td><td><code>conflict</code></td><td>Duplicate, for example the same serial and model already in the job.</td></tr>
<tr><td>409</td><td><code>idempotency_key_reused</code></td><td>The <code>Idempotency-Key</code> was already used for a different request.</td></tr>
<tr><td>409</td><td><code>idempotency_in_progress</code></td><td>A request with the same <code>Idempotency-Key</code> is still running. Retry in a moment.</td></tr>
<tr><td>422</td><td><code>workflow_gate</code></td><td>A workflow rule refused the move. The message is the one technicians see in the app.</td></tr>
<tr><td>422</td><td><code>unprocessable</code></td><td>Validation: unknown disposition, option not in the list, bad image.</td></tr>
<tr><td>429</td><td><code>rate_limited</code></td><td>Too many requests this minute from the key or the workspace. See <a href="#limits">Rate limits</a>.</td></tr>
<tr><td>429</td><td><code>daily_mutation_cap</code></td><td>The key has used its writes for the day (2,000 by default). Reads still work.</td></tr>
</tbody></table>

<h2 id="model">How ItemStage is organised</h2>
<p>A <strong>workspace</strong> is one company. It has four <strong>stages</strong> that you can rename, a list of <strong>dispositions</strong>, members, and <strong>jobs</strong>.</p>
<p>A <strong>job</strong> (a loss, a client, a project) holds <strong>locations</strong>, a <strong>team</strong>, <strong>process questions</strong> and <strong>items</strong>. Locations can be nested one level: an <em>area</em> such as a warehouse bay with <em>positions</em> such as racks inside it. Questions can be global, tied to a stage, or tied to a location or area.</p>
<p>An <strong>item</strong> is one physical thing. It sits at a location and in a stage, carries answers and photos, and moves forward with <code>/advance</code> and around with <code>/move</code>. Both moves are checked against the workspace's rules on the server, and a refusal says exactly what is missing.</p>
<p><strong>Templates</strong> are reusable sets of locations, team and questions that you can apply to a new job.</p>

<h2 id="walkthrough">Walkthrough</h2>
<pre><code>API=${apiBase}
KEY=isk_live_…
H='Authorization: Bearer '$KEY
J='Content-Type: application/json'

# A job with an area and a rack inside it
JOB=$(curl -s -X POST -H "$H" -H "$J" -d '{"name":"Smith residence","loss_type":"Water"}' $API/jobs | jq -r .id)
AREA=$(curl -s -X POST -H "$H" -H "$J" -d '{"name":"Warehouse B","location_type":"area"}' $API/jobs/$JOB/locations | jq -r .id)
RACK=$(curl -s -X POST -H "$H" -H "$J" -d "{\\"name\\":\\"Rack 3\\",\\"parent_id\\":\\"$AREA\\"}" $API/jobs/$JOB/locations | jq -r .id)

# An item, moved to the rack
ITEM=$(curl -s -X POST -H "$H" -H "$J" -d "{\\"job_id\\":\\"$JOB\\",\\"model_number\\":\\"Sofa\\"}" $API/items | jq -r .id)
curl -s -X POST -H "$H" -H "$J" -d "{\\"location_id\\":\\"$RACK\\",\\"notes\\":\\"Moved for drying\\"}" $API/items/$ITEM/move

# What is still open, then answer and advance
curl -s -H "$H" $API/items/$ITEM/questions
curl -s -X PUT -H "$H" -H "$J" -d '{"answers":[{"question_id":"…","value":true}]}' $API/items/$ITEM/answers
curl -s -X POST -H "$H" $API/items/$ITEM/advance

# A photo (data URI or bare base64; JPEG, PNG or WebP up to 10 MB)
curl -s -X POST -H "$H" -H "$J" -d "{\\"image_base64\\":\\"data:image/jpeg;base64,$(base64 -w0 photo.jpg)\\"}" $API/items/$ITEM/photos

# Export the job
curl -s -H "$H" $API/jobs/$JOB/export -o smith.csv</code></pre>

<h2 id="endpoints">Endpoints</h2>
<p>Every endpoint below is documented field by field in the <a href="/docs/reference">interactive reference</a>, which is generated from the same route table the server runs.</p>

<h3 id="ep-workspace">Workspace</h3>
${table(
  row('GET', '/me', 'read', 'Workspace, acting user, role, key scopes and workflow flags') +
  row('GET', '/settings', 'read', 'Workflow settings') +
  row('PATCH', '/settings', 'admin', '<code>stage_questions_enabled</code>, <code>require_disposition</code>, <code>moves_require_scan</code>, <code>delivery_destinations</code>, <code>stage_count</code> (owner only)') +
  row('GET', '/stages', 'read', 'The workspace\'s stages (3 to 8) with its names, colours, photo minimums and roles') +
  row('PUT', '/stages/{order}', 'admin', 'Rename a stage, set description, colour, minimum photos, role') +
  row('DELETE', '/stages/{order}', 'admin', 'Back to the default name') +
  row('GET', '/dispositions', 'read', 'List dispositions (<code>?include_inactive=true</code>)') +
  row('POST', '/dispositions', 'admin', 'Add a disposition') +
  row('PATCH', '/dispositions/{id}', 'admin', 'Edit, reorder, retire') +
  row('DELETE', '/dispositions/{id}', 'admin', 'Delete') +
  row('GET', '/users', 'read', 'Members and roles') +
  row('GET', '/api-keys', 'admin', 'List keys (never the secrets)') +
  row('POST', '/api-keys', 'admin', 'Create a key; the secret is in the response once. <code>principal_type: "service"</code> makes a service key') +
  row('POST', '/api-keys/{id}/convert-to-service', 'admin', 'Turn a user key into a service key; it keeps its secret') +
  row('DELETE', '/api-keys/{id}', 'admin', 'Revoke'),
)}

<h3 id="ep-jobs">Jobs, locations, team, questions</h3>
${table(
  row('GET', '/jobs', 'read', 'List jobs (<code>?include_inactive</code>, <code>?search</code>, paging)') +
  row('POST', '/jobs', 'write', 'Create a job; <code>template_id</code> applies a template') +
  row('GET', '/jobs/{id}', 'read', 'Detail with item counts per stage') +
  row('PATCH', '/jobs/{id}', 'write', 'Name, description, loss type, active flag, serial settings') +
  row('DELETE', '/jobs/{id}', 'write', 'Delete (refused while it has items)') +
  row('POST', '/jobs/{id}/apply-template', 'write', 'Copy a template into the job') +
  row('GET', '/jobs/{id}/export', 'read', 'CSV of every item with current answers; one column per stage where a question was answered at several. <code>?format=html</code> or <code>?format=pdf</code> for the chain-of-custody report; <code>?format=xlsx</code> for the contents spreadsheet (with RCV and ACV), <code>?format=xlsx_zip</code> for it with the photos; <code>?format=nonsalvage_csv</code> or <code>nonsalvage_xlsx</code> for the non-salvage list (files from the REST API; the MCP tools return the CSVs)') +
  row('GET', '/jobs/{id}/valuation', 'read', 'RCV and ACV sums (cents) for total-loss items and the whole non-salvage list. Entered values only; nothing is priced') +
  row('GET', '/jobs/{id}/non-salvage', 'read', 'Total-loss and negative-disposition items with quantity, age, RCV, ACV, LKQ note, plus totals') +
  row('PUT', '/jobs/{id}/carrier-program', 'write', 'Link a carrier program (<code>{ "program_id" }</code>, null unlinks; owner or admin). Adds its questions to the job; takes <code>dry_run</code>') +
  row('GET', '/carrier-programs', 'read', 'Carrier / TPA programs: photo minimums per stage and required questions') +
  row('POST', '/carrier-programs', 'admin', 'Add a program; takes <code>dry_run</code>') +
  row('GET', '/carrier-programs/{id}', 'read', 'Program detail with linked jobs') +
  row('PATCH', '/carrier-programs/{id}', 'admin', 'Change or archive (<code>is_active: false</code>); takes <code>dry_run</code>') +
  row('DELETE', '/carrier-programs/{id}', 'admin', 'Delete a program') +
  row('POST', '/jobs/{id}/import', 'write', 'Create items from a CSV (owner or admin); takes <code>dry_run</code>') +
  row('GET', '/reports/technician-throughput', 'read', 'Items per active hour per person (owner or admin); <code>?job_id</code>, <code>?from</code>, <code>?to</code>') +
  row('GET', '/reports/stage-aging', 'read', 'Items longest in their current stage (owner or admin)') +
  row('GET', '/reports/stuck-items', 'read', 'Items over the hours threshold for their stage; <code>?thresholds=1:48,2:72</code>, <code>?default_hours</code>') +
  row('GET', '/reports/stage-bottlenecks', 'read', 'Median and 90th percentile hours per stage, and what is there now (owner or admin)') +
  row('GET', '/jobs/{id}/storage-days', 'read', 'Days each item spent at the chosen locations, <code>?location_ids=&amp;from=&amp;to=</code>; the storage invoice backing. Rows carry vault <code>aisle</code>/<code>bay</code>/<code>shelf</code>/<code>bin</code>; <code>aisle_bay_groups</code> totals them') +
  row('GET', '/vault', 'read', 'Every location with coordinates, capacity and what is there now (a container counts as one), with capacity warnings; <code>?job_id</code>') +
  row('GET', '/jobs/{id}/locations', 'read', 'Locations with their path') +
  row('POST', '/jobs/{id}/locations', 'write', 'Add a location; <code>parent_id</code> nests it in an area; <code>asks_destination</code> asks "Delivered to" on arrival; vault <code>aisle</code>, <code>bay</code>, <code>shelf</code>, <code>bin</code>, <code>capacity</code>') +
  row('GET', '/jobs/{id}/scan', 'read', '<code>?payload=</code> a scanned serial or location label; returns the item or the location') +
  row('GET', '/locations/{id}', 'read', 'Location detail with its label <code>code</code> and <code>scan_payload</code>') +
  row('PATCH', '/locations/{id}', 'write', 'Edit, move under another area, toggle <code>asks_destination</code>, set vault coordinates and capacity') +
  row('DELETE', '/locations/{id}', 'write', 'Delete (refused while in use)') +
  row('GET', '/jobs/{id}/team', 'read', 'Team records') +
  row('POST', '/jobs/{id}/team', 'write', 'Add a team member') +
  row('PATCH', '/team/{id}', 'write', 'Edit a team member') +
  row('DELETE', '/team/{id}', 'write', 'Remove a team member') +
  row('GET', '/jobs/{id}/questions', 'read', 'Job and global questions (<code>?include_global=false</code>)') +
  row('POST', '/jobs/{id}/questions', 'write', 'Add a question; <code>stage_id</code>, <code>location_id</code>, <code>allow_na</code>') +
  row('GET', '/questions/{id}', 'read', 'Question detail') +
  row('PATCH', '/questions/{id}', 'write', 'Edit a question') +
  row('DELETE', '/questions/{id}', 'write', 'Delete a question') +
  row('PUT', '/jobs/{id}/questions/order', 'write', 'Reorder: <code>{ "ids": [...] }</code>'),
)}

<h3 id="ep-templates">Templates</h3>
${table(
  row('GET', '/templates', 'read', 'List templates') +
  row('POST', '/templates', 'write', 'Create a template') +
  row('GET', '/templates/{id}', 'read', 'Detail with locations, team and questions') +
  row('PATCH', '/templates/{id}', 'write', 'Edit a template') +
  row('DELETE', '/templates/{id}', 'write', 'Delete a template') +
  row('POST', '/templates/{id}/locations', 'write', 'Add a template location (shared label code, asks_destination)') +
  row('PATCH', '/template-locations/{id}', 'write', 'Edit') +
  row('DELETE', '/template-locations/{id}', 'write', 'Delete') +
  row('POST', '/templates/{id}/team', 'write', 'Add a template team member') +
  row('PATCH', '/template-team/{id}', 'write', 'Edit') +
  row('DELETE', '/template-team/{id}', 'write', 'Delete') +
  row('POST', '/templates/{id}/questions', 'write', 'Add a template question') +
  row('PATCH', '/template-questions/{id}', 'write', 'Edit') +
  row('DELETE', '/template-questions/{id}', 'write', 'Delete'),
)}

<h3 id="ep-items">Items, moves, answers, photos</h3>
${table(
  row('GET', '/items', 'read', 'List with filters: <code>job_id</code>, <code>stage</code>, <code>disposition</code>, <code>location_id</code>, <code>search</code>, <code>created_after</code>, <code>created_before</code>, <code>updated_after</code>') +
  row('POST', '/items', 'write', 'Create; <code>serial_number</code> is assigned from the job\'s settings when omitted') +
  row('GET', '/items/{id}', 'read', 'Detail with stage, job, location path, photo counts') +
  row('PATCH', '/items/{id}', 'write', 'Edit fields (stage and location change through the two endpoints below)') +
  row('DELETE', '/items/{id}', 'write', 'Delete an item and its photos (owner or admin)') +
  row('POST', '/items/{id}/advance', 'write', 'Next stage, checked against the workspace rules and the carrier program of the job') +
  row('GET', '/items/{id}/program-check', 'read', 'What the carrier program still needs at the current stage: <code>photos_missing</code>, <code>questions_missing</code>') +
  row('POST', '/items/{id}/move', 'write', '<code>{ location_id | location_code, notes?, photo_id?, destination? }</code>, logged in history') +
  row('POST', '/items/move', 'write', 'Many items, one location, one transaction: <code>{ item_ids | serials + job_id, location_id | location_code, notes?, destination? }</code>; refusals come back in <code>skipped</code>') +
  row('GET', '/items/{id}/contents', 'read', 'Items directly inside this item (any item can be a container); each row carries its own <code>child_count</code>') +
  row('PUT', '/items/{id}/container', 'write', '<code>{ container_id | container_serial, notes? }</code> puts the item in a container and moves it there; <code>container_id: null</code> takes it out') +
  row('POST', '/items/{id}/contents', 'write', 'Pack many items into this container in one transaction: <code>{ item_ids | serials, notes? }</code>; refusals come back in <code>skipped</code>') +
  row('POST', '/items/{id}/disposition', 'write', '<code>{ disposition }</code>; must be an active disposition; <code>null</code> clears') +
  row('GET', '/items/{id}/history', 'read', 'Stage transitions and location moves; <code>recorded_at</code> is when it happened on the device, <code>received_at</code> when the server got it (later after offline work)') +
  row('GET', '/items/{id}/location-time', 'read', 'Current stay and total days at every location') +
  row('GET', '/items/{id}/questions', 'read', 'Questions that apply right now with current answers; <code>?all=true</code> for every question') +
  row('PUT', '/items/{id}/answers', 'write', '<code>{ answers: [{ question_id, value }] }</code>; <code>"N/A"</code> where allowed; changes supersede') +
  row('GET', '/items/{id}/photos', 'read', 'Signed URLs valid one hour (<code>?stage</code>, <code>?question_id</code>)') +
  row('POST', '/items/{id}/photos', 'write', 'Upload <code>{ image_base64, stage_id?, question_id?, captured_at? }</code>') +
  row('GET', '/photos/{id}', 'read', 'One photo with a fresh signed URL') +
  row('DELETE', '/photos/{id}', 'write', 'Remove a photo (kept 30 days; <code>?reason=</code>)') +
  row('POST', '/photos/{id}/restore', 'write', 'Restore a photo removed in the last 30 days') +
  row('POST', '/items/{id}/restore', 'write', 'Restore an item removed in the last 30 days') +
  row('GET', '/items/{id}/events', 'read', 'Everything recorded for an item, oldest first') +
  row('GET / POST', '/jobs/{id}/shares', 'read / write', 'Share links of a job; create a read-only link (the url is in the response once)') +
  row('DELETE', '/jobs/{id}/shares/{share_id}', 'write', 'Revoke a share link (owner or admin)') +
  row('GET', '/jobs/{id}/events', 'read', 'Job-level journal: share links, signed and voided documents, pack-back') +
  row('GET', '/jobs/{id}/documents', 'read', 'Signed job documents; ?include_void=true adds voided ones') +
  row('GET / PATCH', '/jobs/{id}/pack-back', 'read / write', 'Pack-back schedule and pick list; set the schedule') +
  row('GET', '/jobs/{id}/removed', 'read', 'Items and photos removed from a job, and until when they can be restored (owner or admin)') +
  row('GET', '/items/{id}/custody.html', 'read', 'The item\'s chain-of-custody report as print-ready HTML') +
  row('GET', '/items/{id}/custody.pdf', 'read', 'The same report as a PDF'),
)}

<h3 id="ep-webhooks">Webhooks</h3>
${table(
  row('GET', '/webhooks/events', 'read', 'The event types a webhook can subscribe to') +
  row('GET', '/webhooks', 'admin', 'List webhooks (never the secrets)') +
  row('POST', '/webhooks', 'admin', '<code>{ url, events, description? }</code>; the signing secret is in the response once') +
  row('GET', '/webhooks/{id}', 'admin', 'One webhook') +
  row('PATCH', '/webhooks/{id}', 'admin', '<code>url</code>, <code>events</code>, <code>active</code>, <code>description</code>') +
  row('DELETE', '/webhooks/{id}', 'admin', 'Delete the webhook and its delivery log') +
  row('POST', '/webhooks/{id}/rotate-secret', 'admin', 'New signing secret, shown once; the old one stops at once') +
  row('POST', '/webhooks/{id}/test', 'admin', 'Queue a <code>webhook.test</code> event') +
  row('GET', '/webhooks/{id}/deliveries', 'admin', 'Recent deliveries: state, attempts, last status and error (<code>?state=</code>, paging)') +
  row('POST', '/webhook-deliveries/{id}/redeliver', 'admin', 'Send a delivery again with the same event id and payload'),
)}

<h3 id="ep-organizations">Organisations and transfers</h3>
<p>An organisation groups the facilities (workspaces) of one Multi-site customer. Organisation routes need a user API key; service keys get <code>403</code>.</p>
${table(
  row('GET', '/organizations', 'read', 'Organisations you belong to, with your role, <code>facility_count</code> and <code>member_count</code>') +
  row('GET', '/organizations/{id}', 'read', 'Its facilities and members') +
  row('GET', '/organizations/{id}/rollup', 'read', 'Per facility and combined: live items by stage, weekly throughput, aging and stuck items, storage days, and valuation totals of entered values (cents). <code>?facility_id</code>, <code>?from</code>, <code>?to</code> (default the last 12 weeks, at most 366 days), <code>?stuck_hours</code> (default 72). Org owners and viewers') +
  row('POST', '/items/{id}/transfer', 'write', '<code>{ destination_job_id, location_id?, note? }</code>: moves the item, and anything packed inside it, to a job in another facility of the same organisation. The sending facility no longer has it; photos are copied (<code>photos_copied</code>, <code>photo_copy_failures</code>). Both facilities need the Multi-site plan (<code>403 plan_upgrade_required</code>) and you must be owner or admin in both (<code>403 forbidden</code>). Compliance (R2v3) items are never transferred (<code>409 transfer_refused</code>). Takes <code>dry_run</code>'),
)}

<h3 id="ep-compliance-archive">Compliance archive</h3>
<p>For the owner of an R2v3 workspace: one ZIP with every certificate, the sanitisation, sampling, verification, vendor and shipment records, items, chain of custody and the event journal with its hash-chain check. <code>manifest.json</code> lists each file with its SHA-256. Anyone else gets <code>403</code>.</p>
${table(
  row('POST', '/compliance/archives', 'write', 'Queue an archive; answers <code>202</code> with it (or with the one already queued or running)') +
  row('GET', '/compliance/archives', 'read', 'Archives with <code>status</code> (queued, running, completed, failed), size, SHA-256 and journal verification') +
  row('GET', '/compliance/archives/{id}', 'read', 'One archive; once completed it carries <code>download_url</code>, a signed link valid for one hour'),
)}

<h2 id="webhooks">Webhooks</h2>
<p>A webhook sends an HTTPS <code>POST</code> to your URL when something happens in the workspace, so you do not have to poll. Owners and admins manage them in the app under <strong>Settings → Integrations</strong> or with the endpoints above. Webhooks are available on the Operator plan and above.</p>
<table><thead><tr><th>Event</th><th>Sent when</th></tr></thead><tbody>
<tr><td><code>item.created</code></td><td>An item is created</td></tr>
<tr><td><code>item.moved</code></td><td>An item changes stage</td></tr>
<tr><td><code>item.located</code></td><td>An item moves to another location</td></tr>
<tr><td><code>item.completed</code></td><td>An item reaches the final stage</td></tr>
<tr><td><code>item.removed</code></td><td>An item is removed</td></tr>
<tr><td><code>item.restored</code></td><td>A removed item is restored</td></tr>
<tr><td><code>photo.added</code></td><td>A photo is added to an item</td></tr>
<tr><td><code>signature.captured</code></td><td>A signature question is answered</td></tr>
<tr><td><code>job.created</code></td><td>A job is created</td></tr>
<tr><td><code>job.closed</code></td><td>A job is made inactive</td></tr>
<tr><td><code>job.document_signed</code></td><td>A job document (authorization, release) is signed; <code>data.document</code> has its id, kind, title, signer and hashes</td></tr>
<tr><td><code>job.packback_completed</code></td><td>Pack-back of a job is completed; <code>data.packback</code> has the release id and delivered counts</td></tr>
</tbody></table>
<p><code>webhook.test</code> is sent only by "Send test event" and cannot be subscribed to.</p>
<h3>What arrives</h3>
<pre><code>POST /your/endpoint
Content-Type: application/json
User-Agent: ItemStage-Webhooks/1
ItemStage-Event: item.moved
ItemStage-Delivery: 7c0e…
ItemStage-Event-Id: 3f9a…
ItemStage-Signature: t=1765843200,v1=5d41…

{
  "id": "3f9a…",
  "type": "item.moved",
  "created_at": "2026-12-15T14:03:11.204Z",
  "workspace_id": "80e0…",
  "sequence": 48211,
  "data": {
    "item": { "id": "…", "serial_number": "SM-0042", "model_number": "Sofa", "job_id": "…", "current_stage": 3, "location_id": "…", "disposition": null, "status": "In Progress", "deleted_at": null },
    "changes": { "before": { "current_stage": 2 }, "after": { "current_stage": 3 } },
    "actor": { "kind": "user", "user_id": "…", "api_key_id": null }
  }
}</code></pre>
<p><code>data.item</code> and <code>data.changes</code> come with the item events. <code>photo.added</code> adds <code>data.photo</code> (<code>id</code>, <code>kind</code>, <code>stage_id</code>, <code>captured_at</code>, <code>sha256</code>), <code>signature.captured</code> adds <code>data.answer</code> (<code>answer_id</code>, <code>question_id</code>, <code>question</code>, <code>stage_id</code>), and the job events carry <code>data.job</code> (<code>id</code>, <code>name</code>, <code>description</code>, <code>is_active</code>, <code>created_at</code>). <code>actor.kind</code> is <code>user</code>, <code>api_key</code>, <code>mcp</code> or <code>system</code>.</p>
<ul>
<li><strong>Answer with any 2xx</strong> within 10 seconds. Anything else, a timeout or a refused address counts as a failed attempt. Do the real work after you answer.</li>
<li><strong>Retries.</strong> Up to 8 attempts in total, waiting 1 minute, 5 minutes, 30 minutes, 1 hour, 2 hours, 4 hours and 8 hours between them (about 16 hours). After that the delivery is marked <code>failed</code>; you can send it again from the app or with <code>POST /webhook-deliveries/{id}/redeliver</code>.</li>
<li><strong>Switched off after 3 days of failures.</strong> A webhook that has failed for 3 days in a row without one success is turned off and shows why. Turn it back on once the endpoint works.</li>
<li><strong>Duplicates and order.</strong> A delivery can arrive more than once, and a retry can arrive after later events. De-duplicate on <code>id</code> (the event id, also in <code>ItemStage-Event-Id</code>) and order item events by <code>sequence</code>.</li>
<li><strong>Addresses.</strong> The URL must be <code>https</code> on port 443. Hostnames that resolve to private, loopback, link-local or other reserved addresses are refused, and redirects are not followed. Bodies are at most 256 KB.</li>
</ul>
<h3 id="wh-verify">Verifying signatures</h3>
<p><code>ItemStage-Signature</code> is <code>t=&lt;unix seconds&gt;,v1=&lt;hex&gt;</code>, where <code>v1</code> is HMAC-SHA256 with the webhook's secret over the string <code>&lt;t&gt;.&lt;raw body&gt;</code>. Check it against the raw bytes you received, before any JSON parsing, compare in constant time, and refuse timestamps more than 5 minutes away from your clock.</p>
<p><strong>Node</strong></p>
<pre><code>import crypto from 'node:crypto';

// rawBody: the request body exactly as received (string or Buffer)
export function verifyItemStage(rawBody, header, secret, toleranceSeconds = 300) {
  const parts = Object.fromEntries(header.split(',').map(p =&gt; p.split('=', 2)));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) &gt; toleranceSeconds) return false;
  const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + rawBody).digest();
  const given = Buffer.from(parts.v1 ?? '', 'hex');
  return given.length === expected.length &amp;&amp; crypto.timingSafeEqual(given, expected);
}</code></pre>
<p><strong>Python</strong></p>
<pre><code>import hashlib, hmac, time

def verify_itemstage(raw_body: bytes, header: str, secret: str, tolerance: int = 300) -&gt; bool:
    parts = dict(p.split("=", 1) for p in header.split(",") if "=" in p)
    try:
        t = int(parts["t"])
    except (KeyError, ValueError):
        return False
    if abs(time.time() - t) &gt; tolerance:
        return False
    expected = hmac.new(secret.encode(), parts["t"].encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts.get("v1", ""))</code></pre>
<p>Rotating the secret (<code>POST /webhooks/{id}/rotate-secret</code>) takes effect at once, so update your receiver straight after.</p>

<h2 id="service-keys">Service keys</h2>
<p>A normal key acts as the person who created it and stops working if that person leaves the workspace. A <strong>service key</strong> acts as the workspace itself. Use one for servers and integrations.</p>
<ul>
<li>Create one in the app (Settings → API keys) or with <code>POST /api-keys</code> and <code>"principal_type": "service"</code>. Owners and admins can create them; only the owner can give one the <code>admin</code> scope.</li>
<li>A service key with the <code>admin</code> scope works with admin rights; one with <code>read</code> or <code>write</code> works as a member who can see every job. It can never do owner-only things and can never sign in to the app.</li>
<li>History and the item journal show its changes as <code>actor_kind: "api_key"</code> with the key's name.</li>
<li>To keep a user key working after its creator leaves, an owner or admin can convert it with <strong>Convert to service key</strong> or <code>POST /api-keys/{id}/convert-to-service</code>. It keeps its secret and id.</li>
</ul>
<p>Every request, whichever kind of key sends it, is bound to the key's workspace: it cannot read or change another workspace, even when the person behind the key belongs to several.</p>

<h2 id="idempotency">Idempotency-Key</h2>
<p>Send an <code>Idempotency-Key</code> header (1 to 255 printable ASCII characters, a UUID works well) on any <code>POST</code>, <code>PUT</code>, <code>PATCH</code> or <code>DELETE</code> so a retry after a timeout or a dropped connection cannot apply the change twice.</p>
<ul>
<li>A successful response is stored for 24 hours per key. The same key with the same method, path and body gets that response again, with <code>Idempotent-Replayed: true</code>.</li>
<li>The same key with a different request gets <code>409 idempotency_key_reused</code>. While the first request is still running, a second one gets <code>409 idempotency_in_progress</code>.</li>
<li>Errors are not stored: retrying after a 4xx or 5xx runs the request again.</li>
</ul>
<pre><code>curl -X POST $API/items -H "$H" -H "$J" \\
  -H "Idempotency-Key: 6b1f0c2e-5d1a-4c55-9a43-0f7d1e2a9b10" \\
  -d '{"job_id":"…","model_number":"Sofa"}'</code></pre>
<p>The MCP server sends a fresh key with every write and, if the connection drops before an answer, retries once with the same key.</p>

<h2 id="custody">Chain-of-custody reports</h2>
<p>The report the app prints, from the API: stage and location history with who and when, answers and signatures, photo fingerprints, changes, removed items and the journal fingerprint.</p>
<ul>
<li><code>GET /items/{id}/custody.html</code> and <code>GET /items/{id}/custody.pdf</code>: one item.</li>
<li><code>GET /jobs/{id}/export?format=html</code> or <code>?format=pdf</code>: a whole job, up to 50 items. Without <code>format</code> the export is the CSV, as before.</li>
<li>The HTML is ready to print. If the PDF renderer is not available the PDF routes answer <code>501 pdf_unavailable</code>; the HTML routes still work.</li>
</ul>

<h2 id="mcp">MCP server for AI assistants</h2>
<p>The same API is available to Claude and other MCP clients as 119 tools, one per endpoint, at <code>${mcpUrl}</code>. Authentication is the same key, sent as a bearer token. The assistant sees the same refusals and messages a technician would, so it can fix what is missing and retry.</p>
<p><strong>Claude Code</strong></p>
<pre><code>claude mcp add --transport http itemstage ${mcpUrl} \\
  --header "Authorization: Bearer isk_live_…"</code></pre>
<p><strong>Claude Desktop, Cursor and other stdio clients</strong> (npm package <a href="https://www.npmjs.com/package/@itemstage/mcp">@itemstage/mcp</a>, source on <a href="https://github.com/TetraCoreHQ/itemstage-mcp">GitHub</a>)</p>
<pre><code>{
  "mcpServers": {
    "itemstage": {
      "command": "npx",
      "args": ["-y", "@itemstage/mcp"],
      "env": { "ITEMSTAGE_API_KEY": "isk_live_…" }
    }
  }
}</code></pre>
<p>Clients that support remote MCP with a custom header can point straight at the endpoint above.</p>

<h2 id="notes">Notes for integrators</h2>
<ul>
<li><strong>Stage-aware workspaces.</strong> When a workspace asks questions per stage, answers are stamped with the item's stage and "current" means per question and stage. Otherwise answers carry no stage, exactly as in the app.</li>
<li><strong>Location-bound questions.</strong> A question with <code>location_id</code> applies while the item is at that position or anywhere inside that area. The move endpoint refuses to leave while such a required question is open, and names it.</li>
<li><strong>Number questions.</strong> <code>question_type: "number"</code> stores a JSON number. Optional <code>validation</code> <code>{ kind: "integer" | "decimal", min, max, unit }</code> is enforced on every answer, so totals in the CSV add up.</li>
<li><strong>Conditional requirements.</strong> <code>required_when</code> <code>{ question_id, op: "answered" | "equals" | "in", value?, values? }</code> makes a question required only while another question's current answer matches, for example dimensions when the item type is art or rugs. <code>is_required: true</code> always wins. <code>GET /items/{id}/questions</code> reports <code>required_now</code> per question, and both move endpoints apply the same rule. On a template the parent is a template question; applying the template points the rule at the job copy.</li>
<li><strong>Scan to move.</strong> Every location has a short code printed on its label as <code>ISL-&lt;code&gt;</code>. <code>GET /jobs/{id}/scan?payload=</code> tells an item serial from a location label, <code>POST /items/move</code> moves a whole dolly in one transaction and reports anything it had to skip, and both move endpoints accept <code>location_code</code> instead of an id. Locations flagged <code>asks_destination</code> take a <code>destination</code> ("Delivered to") that shows in history and the CSV. Workspaces with <code>moves_require_scan</code> hide the location picker from techs in the apps; the API is unaffected.</li>
<li><strong>Shared location codes.</strong> A template location has a <code>code</code>, and every job location created or synced from it carries the same code, so one printed rack label (<code>ISL-&lt;code&gt;</code>) resolves in any job. The scan endpoint and both move endpoints accept a template code the job does not have yet: the location (and its area) is added to the job from the template and the scan result says <code>added: true</code>. <code>asks_destination</code> on a template location is copied to each job.</li>
<li><strong>Signatures.</strong> A <code>signature</code> question is answered in two steps: upload the drawing as a PNG with <code>POST /items/{id}/photos</code> (<code>kind: "signature"</code>, the <code>question_id</code>), then answer with <code>{ image_id, signer, signed_at }</code>. Signatures never count towards a stage's photo minimum and are listed with <code>?kind=signature</code>.</li>
<li><strong>Containers.</strong> Any item can hold others: a box, a pallet, a truck. <code>parent_item_id</code> names the container an item sits in and <code>child_count</code> says how many are directly inside. <code>GET /items/{id}/contents</code> lists them, <code>PUT /items/{id}/container</code> puts an item in or takes it out, <code>POST /items/{id}/contents</code> packs many at once. Moving a container moves everything inside it; moving an item somewhere its container is not takes it out. Container labels scan like any item label.</li>
<li><strong>Stage roles.</strong> Each stage position has a <code>role</code>: <code>intake</code>, <code>in_process</code>, <code>holding</code> or <code>complete</code>. Defaults by position: first intake, last complete, the rest in_process. Nothing is required to leave a holding stage (no required-question check, no photo minimum). A disposition is required to enter a complete stage when the workspace asks for one, and items at a complete stage count as completed. Set a role with <code>PUT /stages/{order}</code>; compliance workspaces keep the defaults.</li>
<li><strong>Stage count.</strong> A workspace has 3 to 8 stages (<code>stage_count</code> on <code>/settings</code>, default 4). Stage positions are the integers 1..N and <code>current_stage</code> is the item's position; the final stage is N, the disposition gate (when on) fires on the way into N. Adding a stage appends it; the count cannot drop below a stage that still holds items or questions. Compliance workspaces stay at four.</li>
<li><strong>Time in location.</strong> Every item carries <code>location_since</code> (when it arrived where it is) and lists add <code>days_in_location</code>; the CSV has <code>Location Since</code> and <code>Days In Location</code> columns. <code>GET /jobs/{id}/storage-days</code> totals the days each item spent at chosen locations inside a billing window, with <code>billable_days</code> as whole days rounded to the nearest (at least one per stay) and <code>days</code> exact. Stays are derived from the move history; an open stay counts to now.</li>
<li><strong>Photos.</strong> Uploads land in private storage and get the same record the app writes. URLs are signed for one hour; fetch again when they expire.</li>
<li><strong>Serial numbers.</strong> Omit <code>serial_number</code> on create to take the next number from the job's prefix and padding, the way the app does.</li>
<li><strong>Rate limits.</strong> See <a href="#limits">Rate limits and caps</a>. Batch where the API allows it: <code>/answers</code> and <code>/items/move</code> take many at once.</li>
<li><strong>Timeouts and body size.</strong> A request to the API is given 30 seconds; after that you get <code>504 upstream_timeout</code>. Request bodies over 10 MB are refused with <code>413</code>.</li>
<li><strong>Idempotency.</strong> Creates are not idempotent on their own. Send an <a href="#idempotency"><code>Idempotency-Key</code></a> and a retry is safe; without one, list before you retry.</li>
</ul>

<h2 id="limits">Rate limits and caps</h2>
<ul>
<li><strong>Per key:</strong> 60 requests per minute. <strong>Per workspace:</strong> 300 requests per minute across all its keys. Windows are fixed and reset on the minute. Over either limit the answer is <code>429 rate_limited</code> with <code>Retry-After</code>; the message says whether the key or the workspace hit its limit. <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> and <code>X-RateLimit-Reset</code> describe whichever window is closer to running out.</li>
<li><strong>At the edge:</strong> api.itemstage.com and mcp.itemstage.com also allow at most 120 requests per minute per key (per client IP without a key) before a request reaches the API.</li>
<li><strong>Daily writes:</strong> 2,000 <code>POST</code>, <code>PUT</code>, <code>PATCH</code> and <code>DELETE</code> requests per key per UTC day. Dry runs do not count. Past the cap, writes get <code>429 daily_mutation_cap</code> until midnight UTC and reads keep working. Write responses carry <code>X-Daily-Write-Limit</code>, <code>X-Daily-Write-Remaining</code> and <code>X-Daily-Write-Reset</code>. If a key needs more, email support with the key prefix.</li>
</ul>

<h2 id="assistants">Guardrails for AI assistants</h2>
<p>Assistants act with the key of the person who connected them, so every permission and workflow rule above applies. Three more guardrails are there for them.</p>
<ul>
<li><strong>Dry runs.</strong> <code>POST /items/move</code>, <code>POST /items/{id}/contents</code>, <code>POST /jobs/{id}/apply-template</code>, <code>PUT /items/{id}/answers</code> and <code>POST /items/{id}/transfer</code> take <code>dry_run: true</code>. The request runs in full and is then rolled back. The answer is what the real call would return (moved and skipped items with reasons, rows a template would add, answers that would change) plus <code>"dry_run": true</code>. Nothing is written. Other routes refuse <code>dry_run</code> with <code>400</code>. The MCP tools ask assistants to dry-run any bulk change over 20 items and show the result first.</li>
<li><strong>Assistants may not delete.</strong> An owner or admin can turn this on in the app under Settings, API keys (or <code>PATCH /settings</code> with <code>assistants_may_not_delete</code>). While it is on, deletes sent through the MCP server are refused with <code>403 assistant_delete_disabled</code>. An assistant cannot change the setting itself.</li>
<li><strong>Daily write cap.</strong> 2,000 writes per key per day, as above, so a runaway loop cannot rewrite a workspace.</li>
</ul>
<p>Every MCP tool also carries the standard hints: <code>readOnlyHint</code> on reads, <code>destructiveHint</code> on deletes, revokes and item transfers, <code>idempotentHint</code> where repeating a call changes nothing more, and <code>openWorldHint: false</code> (tools only touch your workspace).</p>

<h2 id="versioning">Versioning and deprecation</h2>
<p>The path carries the major version, <code>/v1</code>. Within v1 we keep existing integrations working.</p>
<p><strong>Breaking changes</strong> are announced at least <strong>90 days</strong> before they take effect. A change is breaking when a client written against these docs could stop working: removing or renaming an endpoint, field or parameter; changing a field's type or meaning; making a parameter required; refusing requests that work today; changing an error code or status a client may branch on; or changing the scope or role a route needs. Security fixes that protect customer data can ship at once, with the reason in the changelog.</p>
<p><strong>Additive changes</strong> ship without notice: new endpoints, optional parameters, response fields, headers, and new values in open-ended fields such as a skipped item's <code>reason</code>. Ignore fields you do not know.</p>
<p><strong>Deprecated routes</strong> answer with a <code>Deprecation</code> header (<a href="https://www.rfc-editor.org/rfc/rfc9745">RFC 9745</a>), a <code>Sunset</code> header with the date after which they may stop working (<a href="https://www.rfc-editor.org/rfc/rfc8594">RFC 8594</a>), and a <code>Link</code> to this section with <code>rel="deprecation"</code>. Nothing is deprecated today.</p>
<p><strong>A new major version</strong> (<code>/v2</code>) is only for a redesign that cannot be made additively, and v1 keeps running alongside it for at least the notice period. Every change, additive ones included, is listed by date in the <a href="#changelog">changelog</a> below.</p>
<p>Compliance and ITAD endpoints (sanitisation events, sampling, certificates, downstream vendors), and user invites are planned for v1.1.</p>

<h3 id="changelog">Changelog</h3>
<ul>
<li><strong>2026-12-18.</strong> Added: <a href="#ep-organizations">organisations</a> (<code>/organizations</code>, <code>/organizations/{id}</code>, <code>/organizations/{id}/rollup</code>) and <code>POST /items/{id}/transfer</code> for Multi-site customers; the <a href="#ep-compliance-archive">compliance archive</a> (<code>/compliance/archives</code>) for R2v3 workspaces. No breaking changes.</li>
<li><strong>2026-12-17.</strong> Added: valuation fields on items (<code>quantity</code>, <code>age_years</code>, <code>rcv_cents</code>, <code>acv_cents</code>, <code>lkq_note</code>, <code>total_loss</code>, <code>valuation_source</code>), <code>/jobs/{id}/valuation</code>, <code>/jobs/{id}/non-salvage</code> and the <code>nonsalvage_csv</code> / <code>nonsalvage_xlsx</code> export formats; vault coordinates and capacity on locations and <code>/vault</code>; carrier programs (<code>/carrier-programs</code>, <code>PUT /jobs/{id}/carrier-program</code>, <code>/items/{id}/program-check</code>). Advancing an item in a job with a carrier program can now be refused for the program's photos or answers. No breaking changes.</li>
<li><strong>2026-12-15.</strong> Added: <a href="#webhooks">webhooks</a> (<code>/webhooks</code>, signed deliveries with retries); <a href="#service-keys">service keys</a> (<code>principal_type</code> on <code>POST /api-keys</code>, <code>POST /api-keys/{id}/convert-to-service</code>); the <a href="#idempotency"><code>Idempotency-Key</code></a> header; chain-of-custody reports as HTML and PDF (<code>/items/{id}/custody.html</code>, <code>/items/{id}/custody.pdf</code>, <code>format</code> on <code>GET /jobs/{id}/export</code>). Every request is now bound to its key's workspace.</li>
<li><strong>2026-12-15.</strong> Added: a workspace limit of 300 requests per minute across all keys; a daily cap of 2,000 writes per key (<code>429 daily_mutation_cap</code>); <code>dry_run</code> on <code>POST /items/move</code>, <code>POST /items/{id}/contents</code>, <code>POST /jobs/{id}/apply-template</code> and <code>PUT /items/{id}/answers</code>; the <code>assistants_may_not_delete</code> setting (<code>403 assistant_delete_disabled</code>); this versioning policy. No breaking changes.</li>
</ul>
<p>Questions or a bug: <a href="mailto:support@itemstage.com">support@itemstage.com</a>. Include the <code>x-request-id</code>.</p>
</main>
</div>
<footer>ItemStage · <a href="/docs">Guide</a> · <a href="/docs/reference">Reference</a> · <a href="/v1/openapi.json">OpenAPI</a></footer>
</body></html>`;
}

export function referenceHtml(): string {
  return `${head('ItemStage API reference')}<body style="margin:0">${header('reference')}
<div id="app"></div>
<script id="api-reference" data-url="/v1/openapi.json" data-configuration='{"theme":"default","hideModels":false,"authentication":{"preferredSecurityScheme":"apiKey"},"defaultHttpClient":{"targetKey":"shell","clientKey":"curl"}}'></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body></html>`;
}
