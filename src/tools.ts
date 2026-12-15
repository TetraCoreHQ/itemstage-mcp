/**
 * Tool table: one MCP tool per ItemStage REST API operation.
 *
 * Each tool names the HTTP method and path template of the API call it makes.
 * Input fields that appear in the path as `{name}` are substituted; fields
 * listed in `query` go on the query string; everything else is the JSON body.
 * The server never invents behaviour: it validates, calls the API, and
 * returns what the API said (including its error messages verbatim).
 */
import { z } from 'zod';

export type Scope = 'read' | 'write' | 'admin';

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  scope: Scope;
  input: z.ZodRawShape;
  /** Input keys sent as query-string parameters. */
  query?: string[];
  /** Response is not JSON (CSV export). */
  text?: boolean;
  /** Hints for clients (MCP tool annotations). */
  readOnly?: boolean;
  destructive?: boolean;
  idempotent?: boolean;
}

const uuid = (what: string) => z.string().uuid().describe(what);
const paging = {
  limit: z.number().int().min(1).max(200).optional().describe('Page size, max 200 (default 50)'),
  offset: z.number().int().min(0).optional().describe('Rows to skip'),
};
const questionType = z.enum(['yes_no', 'single_choice', 'multi_choice', 'text', 'photo', 'file', 'number', 'signature']);
const stageId = z.number().int().min(1).max(8);
const answerValue = z.union([z.boolean(), z.string(), z.number(), z.array(z.string())])
  .describe('true/false for yes_no, text for text/single_choice, a number for number questions, string[] for multi_choice, or "N/A" where the question allows it');
const numberRules = z.object({
  kind: z.enum(['integer', 'decimal']).nullable().optional().describe('Whole numbers only when integer (default decimal)'),
  min: z.number().nullable().optional(),
  max: z.number().nullable().optional(),
  unit: z.string().max(12).nullable().optional().describe('Short unit label shown after the value, e.g. in, lb, pcs'),
}).nullable().describe('Rules for a number question; null = any number');
const requiredWhen = z.object({
  question_id: z.string().uuid().describe('The parent question (same job, or same template for template questions)'),
  op: z.enum(['answered', 'equals', 'in']),
  value: z.union([z.string(), z.number(), z.boolean()]).optional().describe('For equals; true/false for a yes_no parent'),
  values: z.array(z.union([z.string(), z.number(), z.boolean()])).optional().describe('For in: options the parent answer may be'),
}).nullable().describe('Make the question required only while the parent question\'s answer matches. Ignored when is_required is true. null = no rule');

const questionFields = {
  question_text: z.string().min(1),
  question_type: questionType,
  options: z.array(z.string()).optional().describe('Choices for single_choice / multi_choice'),
  validation: numberRules.optional(),
  required_when: requiredWhen.optional(),
  is_required: z.boolean().optional().describe('Required answers block leaving the stage (or the location, for location-bound questions)'),
  allow_na: z.boolean().optional().describe('Let techs answer "N/A"'),
  display_order: z.number().int().optional(),
  stage_id: stageId.nullable().optional().describe('Ask only at this stage (1-4). Needs stage questions enabled on the workspace'),
};

const t = (d: ToolDef): ToolDef => d;

/** Plan 3.3: vault coordinates on a location. */
const vaultFields = {
  aisle: z.string().max(40).nullable().optional().describe('Vault aisle (free text, e.g. A or 12); null clears'),
  bay: z.string().max(40).nullable().optional().describe('Bay within the aisle'),
  shelf: z.string().max(40).nullable().optional().describe('Shelf or level within the bay'),
  bin: z.string().max(40).nullable().optional().describe('Bin or slot on the shelf'),
  capacity: z.number().int().min(1).max(100000).nullable().optional().describe('Units the location holds; a container counts as one'),
};

/** Plan 3.2: valuation fields. Values are entered or imported, never computed. */
const valuationFields = {
  quantity: z.number().int().min(1).max(1000000).optional().describe('How many of this item the line covers (default 1)'),
  age_years: z.number().min(0).max(1000).nullable().optional().describe('Age in years'),
  rcv_cents: z.number().int().min(0).nullable().optional().describe('Replacement cost value of the line in cents, as given by the user or a document. Never estimate it'),
  acv_cents: z.number().int().min(0).nullable().optional().describe('Actual cash value of the line in cents, as given by the user or a document. Never estimate it'),
  lkq_note: z.string().max(2000).nullable().optional().describe('Like kind and quality note: the comparable item behind the value'),
  total_loss: z.boolean().optional().describe('The item is a total loss (it goes on the non-salvage list)'),
  valuation_source: z.enum(['manual', 'import', 'partner']).nullable().optional().describe('Where the values came from; defaults to manual when a value changes'),
};

/** Plan 3.10: carrier program fields. */
const programFields = {
  notes: z.string().max(4000).nullable().optional(),
  photo_minimums: z.record(z.string().regex(/^[1-8]$/), z.number().int().min(0).max(50)).optional().describe('Minimum photos per stage, e.g. {"1": 4, "3": 2}'),
  required_questions: z.array(z.object({
    text: z.string().min(1).max(500),
    stage: stageId.nullable().optional().describe('Stage it must be answered at before the item leaves; empty = every stage'),
    type: z.enum(['yes_no', 'text', 'number', 'photo', 'signature']).optional().describe('Question type used when the question is added to a job (default yes_no)'),
  })).max(50).optional().describe('Questions every linked job must answer'),
  is_active: z.boolean().optional().describe('false archives the program'),
};

/** Shared filters of the /reports routes. */
const reportRange = {
  job_id: z.string().uuid().optional().describe('One job (default: every job except sample jobs)'),
  from: z.string().optional().describe('ISO time (default 30 days before to)'),
  to: z.string().optional().describe('ISO time (default now)'),
};

/** Shared input for the tools whose API route takes dry_run. */
const dryRun = z.boolean().optional().describe('true: run the whole request, report what would change (and what would be refused), then roll it back. Nothing is written');
/** Appended to bulk tools so assistants rehearse large changes first. */
const BULK_RULE = ' For more than 20 items, call it with dry_run: true first, show the user what would change and what would be skipped, and only then repeat it without dry_run.';

export const TOOLS: ToolDef[] = [
  // ── Workspace ────────────────────────────────────────────────────────────
  t({ name: 'get_me', title: 'Who am I', description: 'The workspace this key belongs to, the user it acts as, their role, the key scopes and workflow flags. Call this first.', method: 'GET', path: '/me', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'get_settings', title: 'Workflow settings', description: 'Workspace workflow settings: stage_questions_enabled, require_disposition, compliance profile.', method: 'GET', path: '/settings', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'update_settings', title: 'Change workflow settings', description: 'Change workflow settings. Workspace owner only.', method: 'PATCH', path: '/settings', scope: 'admin', input: {
    stage_questions_enabled: z.boolean().optional().describe('Ask questions per stage and show the stage picker'),
    require_disposition: z.boolean().optional().describe('Require a disposition before an item can finish'),
    moves_require_scan: z.boolean().optional().describe('Techs move items by scanning the item and location labels only; owners/admins keep a manual move'),
    delivery_destinations: z.array(z.string().min(1).max(120)).max(50).optional().describe('"Delivered to" choices offered when an item arrives at a location that asks for a destination'),
    stage_count: z.number().int().min(3).max(8).optional().describe('How many stages items move through (3 to 8, default 4). Refused while an item or question sits past the new count; compliance workspaces stay at 4'),
  }, idempotent: true }),
  t({ name: 'list_stages', title: 'Stages', description: 'This workspace\'s workflow stages (3 to 8, default 4) with its names, descriptions, colours, minimum photo counts and roles (intake | in_process | holding | complete).', method: 'GET', path: '/stages', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'set_stage', title: 'Rename or configure a stage', description: 'Rename a stage (1 to the workspace stage count), set its description, colour, the minimum number of photos required before an item can leave it, or its role. Roles: intake; in_process; holding (nothing is required to leave it); complete (a disposition is needed to enter it, items there count as completed). role null = the default for the position (first intake, last complete, rest in_process).', method: 'PUT', path: '/stages/{order}', scope: 'admin', input: {
    order: stageId.describe('Stage position (1 to the workspace stage count)'),
    name: z.string().optional(), description: z.string().optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('#rrggbb'),
    role: z.enum(['intake', 'in_process', 'holding', 'complete']).nullable().optional().describe('Stage role; null resets to the position default'),
    min_photos: z.number().int().min(0).max(20).optional(),
  }, idempotent: true }),
  t({ name: 'reset_stage', title: 'Reset a stage name', description: 'Put a stage back to its default name, description and colour. The custom name, description and colour are lost.', method: 'DELETE', path: '/stages/{order}', scope: 'admin', input: { order: stageId }, destructive: true, idempotent: true }),
  t({ name: 'list_dispositions', title: 'Dispositions', description: 'Disposition values items can be given (e.g. Restored, Total loss). Pass include_inactive to see retired ones.', method: 'GET', path: '/dispositions', scope: 'read', input: { include_inactive: z.boolean().optional() }, query: ['include_inactive'], readOnly: true }),
  t({ name: 'create_disposition', title: 'Add a disposition', description: 'Add a disposition value.', method: 'POST', path: '/dispositions', scope: 'admin', input: {
    name: z.string().min(1), is_positive: z.boolean().optional().describe('Counts as a good outcome (default true)'), display_order: z.number().int().optional(),
  } }),
  t({ name: 'update_disposition', title: 'Edit a disposition', description: 'Rename, reorder, retire or reactivate a disposition.', method: 'PATCH', path: '/dispositions/{id}', scope: 'admin', input: {
    id: uuid('Disposition id'), name: z.string().optional(), is_positive: z.boolean().optional(), display_order: z.number().int().optional(), is_active: z.boolean().optional(),
  }, idempotent: true }),
  t({ name: 'delete_disposition', title: 'Delete a disposition', description: 'Delete a disposition. Prefer update_disposition with is_active=false when items already use it.', method: 'DELETE', path: '/dispositions/{id}', scope: 'admin', input: { id: uuid('Disposition id') }, destructive: true }),
  t({ name: 'list_users', title: 'Workspace members', description: 'People in the workspace with their roles and approval status.', method: 'GET', path: '/users', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'list_api_keys', title: 'API keys', description: 'API keys in the workspace (prefix, scopes, principal_type user or service, who created it, last used, revoked). Secrets are never returned.', method: 'GET', path: '/api-keys', scope: 'admin', input: {}, readOnly: true }),
  t({ name: 'create_api_key', title: 'Create an API key', description: 'Create an API key. The secret is in the response once; show it to the user once and do not repeat it later. Admin scope can only be granted by the workspace owner. principal_type service makes a service key: it acts as the workspace itself rather than as you, so it keeps working if you leave the workspace.', method: 'POST', path: '/api-keys', scope: 'admin', input: {
    name: z.string().min(1), scopes: z.array(z.enum(['read', 'write', 'admin'])).optional().describe('Default read + write'), expires_at: z.string().datetime().optional(),
    principal_type: z.enum(['user', 'service']).optional().describe('user (default): acts as the person who creates it. service: acts as the workspace and survives member removal'),
  } }),
  t({ name: 'convert_api_key_to_service', title: 'Convert a key to a service key', description: 'Turn a user key into a service key. It keeps its secret and id, and from then on acts as the workspace instead of the person who created it, so it keeps working after that person leaves. A key with the admin scope needs the workspace owner. Ask the user first.', method: 'POST', path: '/api-keys/{id}/convert-to-service', scope: 'admin', input: { id: uuid('Key id') }, idempotent: true }),
  t({ name: 'revoke_api_key', title: 'Revoke an API key', description: 'Revoke an API key immediately. Cannot be undone.', method: 'DELETE', path: '/api-keys/{id}', scope: 'admin', input: { id: uuid('Key id') }, destructive: true }),

  // ── Webhooks ─────────────────────────────────────────────────────────────
  t({ name: 'list_webhook_event_types', title: 'Webhook event types', description: 'The event types a webhook can subscribe to, with what each one means.', method: 'GET', path: '/webhooks/events', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'list_webhooks', title: 'Webhooks', description: 'Webhooks in the workspace: URL, events, active, and whether deliveries are failing (failing_since, disabled_reason). Secrets are never returned.', method: 'GET', path: '/webhooks', scope: 'admin', input: {}, readOnly: true }),
  t({ name: 'get_webhook', title: 'Webhook detail', description: 'One webhook (no secret).', method: 'GET', path: '/webhooks/{id}', scope: 'admin', input: { id: uuid('Webhook id') }, readOnly: true }),
  t({ name: 'create_webhook', title: 'Create a webhook', description: 'Send ItemStage events to an https URL. The response holds the signing secret once: show it to the user once so they can store it, and do not repeat it later. Not available on the Starter plan.', method: 'POST', path: '/webhooks', scope: 'admin', input: {
    url: z.string().url().describe('https URL that receives the POSTs (port 443)'),
    events: z.array(z.string().min(1)).min(1).describe('Event types from list_webhook_event_types, e.g. item.created, item.moved'),
    description: z.string().max(200).optional().describe('A note for people reading the list'),
  } }),
  t({ name: 'update_webhook', title: 'Change a webhook', description: 'Change the URL, events or description, or switch it off and on (active). Switching it off cancels deliveries still waiting; switching it on again clears a failure shutdown.', method: 'PATCH', path: '/webhooks/{id}', scope: 'admin', input: {
    id: uuid('Webhook id'), url: z.string().url().optional(), events: z.array(z.string().min(1)).min(1).optional(), active: z.boolean().optional(), description: z.string().max(200).optional(),
  }, idempotent: true }),
  t({ name: 'delete_webhook', title: 'Delete a webhook', description: 'Delete a webhook and its delivery log. Cannot be undone. Ask the user first.', method: 'DELETE', path: '/webhooks/{id}', scope: 'admin', input: { id: uuid('Webhook id') }, destructive: true }),
  t({ name: 'rotate_webhook_secret', title: 'Rotate a webhook secret', description: 'Replace the signing secret. The old one stops working at once. The new secret is in the response once: show it to the user once.', method: 'POST', path: '/webhooks/{id}/rotate-secret', scope: 'admin', input: { id: uuid('Webhook id') } }),
  t({ name: 'send_test_webhook', title: 'Send a test event', description: 'Queue a webhook.test event to the webhook. It goes out within about a minute; check list_webhook_deliveries for the result.', method: 'POST', path: '/webhooks/{id}/test', scope: 'admin', input: { id: uuid('Webhook id') } }),
  t({ name: 'list_webhook_deliveries', title: 'Webhook deliveries', description: 'Recent deliveries for a webhook, newest first: event type, state (pending, delivered, failed, canceled), attempts, last HTTP status and error.', method: 'GET', path: '/webhooks/{id}/deliveries', scope: 'admin', input: {
    id: uuid('Webhook id'), state: z.enum(['pending', 'delivered', 'failed', 'canceled']).optional(), ...paging,
  }, query: ['state', 'limit', 'offset'], readOnly: true }),
  t({ name: 'redeliver_webhook_delivery', title: 'Send a delivery again', description: 'Send a past delivery again as a new delivery with the same event id and payload, so a receiver that de-duplicates on the event id treats it as the same event.', method: 'POST', path: '/webhook-deliveries/{id}/redeliver', scope: 'admin', input: { id: uuid('Delivery id') } }),

  // ── Jobs ─────────────────────────────────────────────────────────────────
  t({ name: 'list_jobs', title: 'Jobs', description: 'List jobs (projects) in the workspace, newest first. Inactive jobs are hidden unless include_inactive is true.', method: 'GET', path: '/jobs', scope: 'read', input: {
    include_inactive: z.boolean().optional(), search: z.string().optional().describe('Name contains'), ...paging,
  }, query: ['include_inactive', 'search', 'limit', 'offset'], readOnly: true }),
  t({ name: 'get_job', title: 'Job detail', description: 'A job with item counts per stage and its serial-number settings.', method: 'GET', path: '/jobs/{id}', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'create_job', title: 'Create a job', description: 'Create a job. Pass template_id to copy a template\'s locations, team and questions into it.', method: 'POST', path: '/jobs', scope: 'write', input: {
    name: z.string().min(1), description: z.string().optional(),
    loss_type: z.string().optional().describe('Fire, Water, Mold, Storm, Other or free text'),
    serial_prefix: z.string().optional(), serial_padding: z.number().int().min(1).max(10).optional(),
    template_id: uuid('Template to apply').optional(),
  } }),
  t({ name: 'update_job', title: 'Update a job', description: 'Edit a job\'s name, description, loss type, active flag or serial-number settings.', method: 'PATCH', path: '/jobs/{id}', scope: 'write', input: {
    id: uuid('Job id'), name: z.string().optional(), description: z.string().optional(), loss_type: z.string().optional(), is_active: z.boolean().optional(),
    serial_prefix: z.string().optional(), serial_next_number: z.number().int().optional(), serial_padding: z.number().int().optional(),
  }, idempotent: true }),
  t({ name: 'delete_job', title: 'Delete a job', description: 'Delete a job. Refused while it still has items; deactivate with update_job instead to hide it.', method: 'DELETE', path: '/jobs/{id}', scope: 'write', input: { id: uuid('Job id') }, destructive: true }),
  t({ name: 'apply_job_template', title: 'Apply a template to a job', description: 'Copy a template\'s areas, positions, team and questions into an existing job. Call with dry_run: true first to see what it would add.', method: 'POST', path: '/jobs/{id}/apply-template', scope: 'write', input: { id: uuid('Job id'), template_id: uuid('Template id'), dry_run: dryRun } }),
  t({ name: 'export_job_custody_report', title: 'Chain-of-custody report for a job', description: 'The job\'s chain-of-custody report as print-ready HTML (up to 50 items; use get_item_custody_report for one item). Returns the HTML text. For a PDF file, call the REST API with format=pdf.', method: 'GET', path: '/jobs/{id}/export', scope: 'read', input: { id: uuid('Job id'), format: z.enum(['html']).default('html').describe('html') }, query: ['format'], text: true, readOnly: true }),
  t({ name: 'import_items', title: 'Import items from a CSV', description: 'Create items in a job from CSV text (owner or admin). Items start in the first stage. Without a mapping, common headers are matched (Serial, Model or Description, Location or Room, Notes, Disposition, Make or Brand, and question texts). Missing locations are added unless create_locations is false. Sending the same file again creates nothing new. Up to 5,000 rows.' + BULK_RULE, method: 'POST', path: '/jobs/{id}/import', scope: 'write', input: {
    id: uuid('Job id'),
    csv: z.string().min(1).describe('The CSV file as text, header row first'),
    mapping: z.object({
      fields: z.record(z.string(), z.string()).optional().describe('serial, model, location, notes, disposition or make -> CSV header'),
      answers: z.record(z.string(), z.string()).optional().describe('question id -> CSV header'),
    }).optional().describe('Which CSV columns go where; omit to match headers by name'),
    create_locations: z.boolean().optional().describe('Add missing locations to the job (default true)'),
    dry_run: dryRun,
  } }),
  t({ name: 'export_job_csv', title: 'Export a job as CSV', description: 'CSV of every item in the job with current answers, same columns as the app export. A question answered at more than one stage gets one column per stage, headed "Question (Stage)". Returns the CSV text. The contents spreadsheet (format=xlsx) and the spreadsheet with photos (format=xlsx_zip) are files: get them from the REST API, GET /jobs/{id}/export?format=xlsx.', method: 'GET', path: '/jobs/{id}/export', scope: 'read', input: { id: uuid('Job id') }, text: true, readOnly: true }),
  t({ name: 'storage_days_report', title: 'Storage days for a job', description: 'How long each item sat at the chosen locations of a job (default: every location), clipped to a billing window. Per item: days (exact) and billable_days (whole days rounded to the nearest, at least 1 per stay), with the location\'s vault aisle, bay, shelf and bin; plus job totals and aisle_bay_groups (totals per aisle and bay). Open stays count to now. The backing for a storage invoice.', method: 'GET', path: '/jobs/{id}/storage-days', scope: 'read', input: {
    id: uuid('Job id'), location_ids: z.string().optional().describe('Comma-separated location ids; omit for all'),
    from: z.string().optional().describe('ISO start of the billing window, inclusive'), to: z.string().optional().describe('ISO end of the window, exclusive'),
  }, query: ['location_ids', 'from', 'to'], readOnly: true }),

  // ── Locations ────────────────────────────────────────────────────────────
  t({ name: 'list_job_locations', title: 'Locations in a job', description: 'Areas and positions in a job, with a readable path (e.g. "Warehouse B / Rack 3").', method: 'GET', path: '/jobs/{id}/locations', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'create_location', title: 'Add a location', description: 'Add a location to a job. Set parent_id to nest it inside an area (one level only).', method: 'POST', path: '/jobs/{id}/locations', scope: 'write', input: {
    id: uuid('Job id'), name: z.string().min(1), location_type: z.string().optional().describe('general, area, rack, shelf, trailer… (default general)'),
    description: z.string().optional(), parent_id: uuid('Area to nest inside').optional(),
    asks_destination: z.boolean().optional().describe('Ask "Delivered to" when an item arrives here'),
    ...vaultFields,
  } }),
  t({ name: 'get_location', title: 'Location detail', description: 'One location with its parent area, its label code and the barcode payload (ISL-<code>) printed on its label.', method: 'GET', path: '/locations/{id}', scope: 'read', input: { id: uuid('Location id') }, readOnly: true }),
  t({ name: 'resolve_scan', title: 'Resolve a scanned barcode', description: 'Turn a scanned payload into an item (by serial) or a location (by its ISL- label code) within a job. A shared template label the job does not have yet is added to the job (added: true). Returns kind: item | location | unknown | unknown_location | location_other_job | ambiguous_item.', method: 'GET', path: '/jobs/{id}/scan', scope: 'read', input: { id: uuid('Job id'), payload: z.string().min(1).max(200).describe('The scanned text') }, query: ['payload'], readOnly: true }),
  t({ name: 'update_location', title: 'Edit a location', description: 'Rename a location, change its type or description, move it under another area (parent_id null = top level), or set its vault aisle, bay, shelf, bin and capacity.', method: 'PATCH', path: '/locations/{id}', scope: 'write', input: {
    id: uuid('Location id'), name: z.string().optional(), location_type: z.string().optional(), description: z.string().optional(), parent_id: z.string().uuid().nullable().optional(),
    asks_destination: z.boolean().optional().describe('Ask "Delivered to" when an item arrives here'),
    ...vaultFields,
  }, idempotent: true }),
  t({ name: 'get_vault', title: 'Vault view', description: 'Every location with its aisle, bay, shelf, bin and capacity, and what is there now: units (a container counts as one), containers, contents_count (items inside those containers), over_capacity and near_capacity (90% or more). job_id limits it to one job.', method: 'GET', path: '/vault', scope: 'read', input: { job_id: uuid('Job id').optional() }, query: ['job_id'], readOnly: true }),
  t({ name: 'delete_location', title: 'Delete a location', description: 'Delete a location. Refused while items are at it or positions are nested in it.', method: 'DELETE', path: '/locations/{id}', scope: 'write', input: { id: uuid('Location id') }, destructive: true }),

  // ── Team ─────────────────────────────────────────────────────────────────
  t({ name: 'list_job_team', title: 'Team on a job', description: 'Team member records on a job (name, role, contact, optional linked login).', method: 'GET', path: '/jobs/{id}/team', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'add_team_member', title: 'Add a team member', description: 'Add a team member record to a job.', method: 'POST', path: '/jobs/{id}/team', scope: 'write', input: {
    id: uuid('Job id'), name: z.string().min(1), role: z.string().min(1), email: z.string().optional(), phone: z.string().optional(), user_id: uuid('Workspace login to link').optional(),
  } }),
  t({ name: 'update_team_member', title: 'Edit a team member', description: 'Edit a team member record.', method: 'PATCH', path: '/team/{id}', scope: 'write', input: {
    id: uuid('Team member id'), name: z.string().optional(), role: z.string().optional(), email: z.string().optional(), phone: z.string().optional(), user_id: z.string().uuid().nullable().optional(),
  }, idempotent: true }),
  t({ name: 'remove_team_member', title: 'Remove a team member', description: 'Remove a team member record from a job.', method: 'DELETE', path: '/team/{id}', scope: 'write', input: { id: uuid('Team member id') }, destructive: true }),

  // ── Questions ────────────────────────────────────────────────────────────
  t({ name: 'list_job_questions', title: 'Questions on a job', description: 'Process questions for a job, in display order. include_global=false hides workspace-wide questions.', method: 'GET', path: '/jobs/{id}/questions', scope: 'read', input: { id: uuid('Job id'), include_global: z.boolean().optional() }, query: ['include_global'], readOnly: true }),
  t({ name: 'create_question', title: 'Add a question', description: 'Add a process question to a job. Use stage_id to ask it at one stage, location_id to ask it only while the item is at that location or inside that area.', method: 'POST', path: '/jobs/{id}/questions', scope: 'write', input: {
    id: uuid('Job id'), ...questionFields, location_id: z.string().uuid().nullable().optional().describe('Ask only at this location/area'),
  } }),
  t({ name: 'get_question', title: 'Question detail', description: 'One process question.', method: 'GET', path: '/questions/{id}', scope: 'read', input: { id: uuid('Question id') }, readOnly: true }),
  t({ name: 'update_question', title: 'Edit a question', description: 'Edit a process question.', method: 'PATCH', path: '/questions/{id}', scope: 'write', input: {
    id: uuid('Question id'), question_text: z.string().optional(), question_type: questionType.optional(), options: z.array(z.string()).optional(), validation: numberRules.optional(), required_when: requiredWhen.optional(),
    is_required: z.boolean().optional(), allow_na: z.boolean().optional(), display_order: z.number().int().optional(),
    stage_id: stageId.nullable().optional(), location_id: z.string().uuid().nullable().optional(),
  }, idempotent: true }),
  t({ name: 'delete_question', title: 'Delete a question', description: 'Delete a process question. Existing answers are kept for history.', method: 'DELETE', path: '/questions/{id}', scope: 'write', input: { id: uuid('Question id') }, destructive: true }),
  t({ name: 'reorder_job_questions', title: 'Reorder questions', description: 'Set the display order of a job\'s questions: pass every question id in the desired order.', method: 'PUT', path: '/jobs/{id}/questions/order', scope: 'write', input: { id: uuid('Job id'), ids: z.array(z.string().uuid()).min(1) }, idempotent: true }),

  // ── Templates ────────────────────────────────────────────────────────────
  t({ name: 'list_templates', title: 'Job templates', description: 'Job templates (reusable sets of locations, team and questions).', method: 'GET', path: '/templates', scope: 'read', input: { include_inactive: z.boolean().optional() }, query: ['include_inactive'], readOnly: true }),
  t({ name: 'get_template', title: 'Template detail', description: 'A template with its locations, team and questions.', method: 'GET', path: '/templates/{id}', scope: 'read', input: { id: uuid('Template id') }, readOnly: true }),
  t({ name: 'create_template', title: 'Create a template', description: 'Create an empty job template; then add locations, team and questions to it.', method: 'POST', path: '/templates', scope: 'write', input: { name: z.string().min(1), description: z.string().optional() } }),
  t({ name: 'update_template', title: 'Edit a template', description: 'Rename, describe or deactivate a template.', method: 'PATCH', path: '/templates/{id}', scope: 'write', input: { id: uuid('Template id'), name: z.string().optional(), description: z.string().optional(), is_active: z.boolean().optional() }, idempotent: true }),
  t({ name: 'delete_template', title: 'Delete a template', description: 'Delete a template and its rows. Jobs already created from it are unaffected.', method: 'DELETE', path: '/templates/{id}', scope: 'write', input: { id: uuid('Template id') }, destructive: true }),
  t({ name: 'add_template_location', title: 'Add a template location', description: 'Add a location to a template; parent_id nests it in a template area. Its code is shared: every job location made from it carries the same label code, so one printed label resolves in any job.', method: 'POST', path: '/templates/{id}/locations', scope: 'write', input: {
    id: uuid('Template id'), name: z.string().min(1), location_type: z.string().optional(), description: z.string().optional(), parent_id: uuid('Template area').optional(),
    asks_destination: z.boolean().optional().describe('Ask "Delivered to" when an item arrives here (copied to every job)'),
    code: z.string().regex(/^[A-Za-z0-9-]{3,12}$/).optional().describe('Label code, 3-12 letters/digits; generated when omitted'),
  } }),
  t({ name: 'update_template_location', title: 'Edit a template location', description: 'Edit a template location. A new code applies to jobs created or synced from now on.', method: 'PATCH', path: '/template-locations/{id}', scope: 'write', input: {
    id: uuid('Template location id'), name: z.string().optional(), location_type: z.string().optional(), description: z.string().optional(), parent_id: z.string().uuid().nullable().optional(),
    asks_destination: z.boolean().optional().describe('Ask "Delivered to" when an item arrives here'),
    code: z.string().regex(/^[A-Za-z0-9-]{3,12}$/).optional().describe('Label code, 3-12 letters/digits'),
  }, idempotent: true }),
  t({ name: 'delete_template_location', title: 'Delete a template location', description: 'Delete a template location.', method: 'DELETE', path: '/template-locations/{id}', scope: 'write', input: { id: uuid('Template location id') }, destructive: true }),
  t({ name: 'add_template_team_member', title: 'Add a template team member', description: 'Add a team member to a template.', method: 'POST', path: '/templates/{id}/team', scope: 'write', input: {
    id: uuid('Template id'), name: z.string().min(1), role: z.string().min(1), email: z.string().optional(), phone: z.string().optional(),
  } }),
  t({ name: 'update_template_team_member', title: 'Edit a template team member', description: 'Edit a template team member.', method: 'PATCH', path: '/template-team/{id}', scope: 'write', input: {
    id: uuid('Template team member id'), name: z.string().optional(), role: z.string().optional(), email: z.string().optional(), phone: z.string().optional(),
  }, idempotent: true }),
  t({ name: 'delete_template_team_member', title: 'Delete a template team member', description: 'Delete a template team member.', method: 'DELETE', path: '/template-team/{id}', scope: 'write', input: { id: uuid('Template team member id') }, destructive: true }),
  t({ name: 'add_template_question', title: 'Add a template question', description: 'Add a question to a template; template_location_id scopes it to a template location.', method: 'POST', path: '/templates/{id}/questions', scope: 'write', input: {
    id: uuid('Template id'), ...questionFields, template_location_id: z.string().uuid().nullable().optional(),
  } }),
  t({ name: 'update_template_question', title: 'Edit a template question', description: 'Edit a template question.', method: 'PATCH', path: '/template-questions/{id}', scope: 'write', input: {
    id: uuid('Template question id'), question_text: z.string().optional(), question_type: questionType.optional(), options: z.array(z.string()).optional(), validation: numberRules.optional(), required_when: requiredWhen.optional(),
    is_required: z.boolean().optional(), allow_na: z.boolean().optional(), display_order: z.number().int().optional(),
    stage_id: stageId.nullable().optional(), template_location_id: z.string().uuid().nullable().optional(),
  }, idempotent: true }),
  t({ name: 'delete_template_question', title: 'Delete a template question', description: 'Delete a template question.', method: 'DELETE', path: '/template-questions/{id}', scope: 'write', input: { id: uuid('Template question id') }, destructive: true }),

  // ── Items ────────────────────────────────────────────────────────────────
  t({ name: 'list_items', title: 'Items', description: 'List items across the workspace or in one job, with filters. Each item includes its stage, job, location path and photo count.', method: 'GET', path: '/items', scope: 'read', input: {
    job_id: uuid('Job id').optional(), stage: stageId.optional().describe('Current stage 1-4'), disposition: z.string().optional(),
    location_id: uuid('At this location').optional(), container_id: uuid('Directly inside this container item').optional(), search: z.string().optional().describe('Serial or model contains'),
    created_after: z.string().datetime().optional(), created_before: z.string().datetime().optional(), updated_after: z.string().datetime().optional(),
    ...paging,
  }, query: ['job_id', 'stage', 'disposition', 'location_id', 'container_id', 'search', 'created_after', 'created_before', 'updated_after', 'limit', 'offset'], readOnly: true }),
  t({ name: 'get_item', title: 'Item detail', description: 'One item with stage, job, location path, assignment, disposition, photo counts and valuation (quantity, age_years, rcv_cents, acv_cents, lkq_note, total_loss, valuation_source).', method: 'GET', path: '/items/{id}', scope: 'read', input: { id: uuid('Item id') }, readOnly: true }),
  t({ name: 'create_item', title: 'Create an item', description: 'Create an item in a job. Omit serial_number to take the next number from the job\'s serial settings.', method: 'POST', path: '/items', scope: 'write', input: {
    job_id: uuid('Job id'), serial_number: z.string().optional(), model_number: z.string().optional(), location_id: uuid('Starting location').optional(),
    assigned_to: uuid('Team member id').optional(), notes: z.string().optional(), make: z.string().optional(), media_type: z.string().optional(),
    capacity: z.string().optional(), lot_quantity: z.number().int().optional(),
  } }),
  t({ name: 'update_item', title: 'Update an item', description: 'Edit item fields, including valuation (quantity, age, RCV and ACV in cents, LKQ note, total loss, value source). Only record values the user or a document gave you; ItemStage does not price items, so never estimate RCV or ACV. Stage changes go through advance_item and location changes through move_item.', method: 'PATCH', path: '/items/{id}', scope: 'write', input: {
    id: uuid('Item id'), serial_number: z.string().optional(), model_number: z.string().optional(), notes: z.string().optional(),
    assigned_to: z.string().uuid().nullable().optional(), disposition: z.string().nullable().optional(), status: z.string().optional(),
    make: z.string().optional(), media_type: z.string().optional(), capacity: z.string().optional(), lot_quantity: z.number().int().optional(),
    ...valuationFields,
  }, idempotent: true }),
  t({ name: 'get_job_valuation', title: 'Valuation totals for a job', description: 'Total-loss item count with their RCV and ACV sums (cents), how many have no value yet, and the same sums for the whole non-salvage list. Sums of entered values only.', method: 'GET', path: '/jobs/{id}/valuation', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'get_non_salvage_list', title: 'Non-salvage list', description: 'Total-loss items and items with a negative disposition (for example red tag), with quantity, age, RCV, ACV (cents), LKQ note and value source, plus totals. For the CSV use export_non_salvage_csv; the XLSX file is at GET /jobs/{id}/export?format=nonsalvage_xlsx in the REST API.', method: 'GET', path: '/jobs/{id}/non-salvage', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'export_non_salvage_csv', title: 'Export the non-salvage list as CSV', description: 'The non-salvage list of a job as CSV text, with RCV and ACV in dollars and a totals row. Returns the CSV text.', method: 'GET', path: '/jobs/{id}/export', scope: 'read', input: { id: uuid('Job id'), format: z.enum(['nonsalvage_csv']).default('nonsalvage_csv').describe('nonsalvage_csv') }, query: ['format'], text: true, readOnly: true }),

  // ── Carrier / TPA programs ──────────────────────────────────────────────
  t({ name: 'list_carrier_programs', title: 'Carrier programs', description: 'Carrier / TPA programs of the workspace with their photo minimums per stage, required questions and how many jobs use each. include_inactive lists archived ones too.', method: 'GET', path: '/carrier-programs', scope: 'read', input: { include_inactive: z.boolean().optional() }, query: ['include_inactive'], readOnly: true }),
  t({ name: 'get_carrier_program', title: 'Carrier program detail', description: 'One program and the jobs linked to it.', method: 'GET', path: '/carrier-programs/{id}', scope: 'read', input: { id: uuid('Program id') }, readOnly: true }),
  t({ name: 'create_carrier_program', title: 'Add a carrier program', description: 'Add a carrier / TPA program (owner or admin): photo minimums per stage and required questions. Jobs linked to it must meet them before an item leaves a stage.', method: 'POST', path: '/carrier-programs', scope: 'admin', input: {
    name: z.string().min(1).max(120), ...programFields, dry_run: dryRun,
  } }),
  t({ name: 'update_carrier_program', title: 'Change a carrier program', description: 'Change a program. New requirements apply to the next stage move in every linked job. Questions are copied into a job when it is linked, so link a job again to add new questions to it.', method: 'PATCH', path: '/carrier-programs/{id}', scope: 'admin', input: {
    id: uuid('Program id'), name: z.string().min(1).max(120).optional(), ...programFields, dry_run: dryRun,
  }, idempotent: true }),
  t({ name: 'delete_carrier_program', title: 'Delete a carrier program', description: 'Delete a program. Linked jobs keep their questions and lose the extra requirements. To keep it on record, archive it with update_carrier_program is_active=false. Ask the user first.', method: 'DELETE', path: '/carrier-programs/{id}', scope: 'admin', input: { id: uuid('Program id') }, destructive: true }),
  t({ name: 'set_job_carrier_program', title: 'Link a job to a carrier program', description: 'Link a job to a program (owner or admin), or unlink it with program_id null. Linking adds the program\'s questions the job does not have yet, as required questions.', method: 'PUT', path: '/jobs/{id}/carrier-program', scope: 'write', input: {
    id: uuid('Job id'), program_id: z.string().uuid().nullable().describe('Program id; null unlinks'), dry_run: dryRun,
  }, idempotent: true }),
  t({ name: 'get_item_program_check', title: 'What the carrier program still needs', description: 'Before advancing an item: the photos and answers its job\'s carrier program still needs at the current stage (photos_missing, questions_missing). null when the job has no program.', method: 'GET', path: '/items/{id}/program-check', scope: 'read', input: { id: uuid('Item id') }, readOnly: true }),
  t({ name: 'delete_item', title: 'Remove an item', description: 'Remove an item (owner or admin). It is hidden from lists and exports, its history is kept, and it can be restored for 30 days. Refused while it has items inside.', method: 'DELETE', path: '/items/{id}', scope: 'write', input: { id: uuid('Item id'), reason: z.string().max(500).optional().describe('Why it is being removed; kept in the item history') }, query: ['reason'], destructive: true }),
  t({ name: 'restore_item', title: 'Restore a removed item', description: 'Bring back an item removed in the last 30 days, with its history and photos.', method: 'POST', path: '/items/{id}/restore', scope: 'write', input: { id: uuid('Item id') }, idempotent: true }),
  // ── Organisations and transfers (plan 4.7) ─────────────────────────────
  t({ name: 'list_organizations', title: 'Organisations', description: 'Organisations the caller belongs to (an organisation groups the facilities of a Multi-site customer), with the caller\'s role, facility_count and member_count. Needs a user API key; service keys get 403.', method: 'GET', path: '/organizations', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'get_organization', title: 'Organisation detail', description: 'One organisation: its facilities (workspaces) and its members with their roles. User API keys only.', method: 'GET', path: '/organizations/{id}', scope: 'read', input: { id: uuid('Organisation id') }, readOnly: true }),
  t({ name: 'get_organization_rollup', title: 'Organisation rollup', description: 'Figures across the facilities of an organisation, per facility and combined: live items by stage, weekly throughput (advances, items advanced, completed, registered), aging (open items, median and 90th percentile hours in stage, the oldest) and stuck items over stuck_hours, storage days, and valuation totals (RCV and ACV in cents, total-loss and non-salvage). Valuation sums entered values only; nothing is priced. Default window is the last 12 weeks, at most 366 days. Org owners and viewers; user API keys only.', method: 'GET', path: '/organizations/{id}/rollup', scope: 'read', input: {
    id: uuid('Organisation id'), facility_id: uuid('One facility (workspace) of the organisation; omit for all').optional(),
    from: z.string().optional().describe('ISO start of the window, inclusive'), to: z.string().optional().describe('ISO end of the window, exclusive'),
    stuck_hours: z.number().positive().optional().describe('Hours in one stage before an item counts as stuck (default 72)'),
  }, query: ['facility_id', 'from', 'to', 'stuck_hours'], readOnly: true }),
  t({ name: 'transfer_item', title: 'Transfer an item to another facility', description: 'Move an item, with anything packed inside it, to a job in another facility of the same organisation. The item is removed from the sending facility and created in the destination job with its answers and history references; photos are copied (photos_copied, photo_copy_failures). Both facilities must be in the same organisation on the Multi-site plan (403 plan_upgrade_required otherwise), and the caller must be owner or admin in both (403 forbidden). Refused with 409 transfer_refused for compliance (R2v3) workspaces, a removed item, a sample job or the same facility. Call it with dry_run: true first, show the user what would happen, and ask before running it for real.', method: 'POST', path: '/items/{id}/transfer', scope: 'write', input: {
    id: uuid('Item id'), destination_job_id: uuid('Job in the other facility'),
    location_id: uuid('Location in the destination job').optional(), note: z.string().max(1000).optional().describe('Why it is being transferred; kept with the transfer'),
    dry_run: dryRun,
  }, destructive: true }),

  // ── Compliance archive (plan 4.8) ────────────────────────────────────────
  t({ name: 'request_compliance_archive', title: 'Request a compliance archive', description: 'Queue a full compliance archive of the workspace: one ZIP with certificates, sanitisation, sampling, verification, downstream vendors, shipments, items, chain of custody and the verified event journal, each file listed with its SHA-256 in manifest.json. Owner of an R2v3 workspace only. Returns the queued archive (or the one already queued or running); poll get_compliance_archive until it is completed or failed.', method: 'POST', path: '/compliance/archives', scope: 'write', input: {} }),
  t({ name: 'list_compliance_archives', title: 'Compliance archives', description: 'Compliance archives of the workspace with status (queued, running, completed, failed), size, SHA-256 and journal verification. Owner of an R2v3 workspace only.', method: 'GET', path: '/compliance/archives', scope: 'read', input: {}, readOnly: true }),
  t({ name: 'get_compliance_archive', title: 'Compliance archive detail', description: 'One compliance archive: status, timings, size_bytes, sha256, manifest, journal_verification (whether the event journal hash chain is intact) and error. Once completed it includes download_url, a signed link valid for one hour; call again for a fresh one. Owner of an R2v3 workspace only.', method: 'GET', path: '/compliance/archives/{id}', scope: 'read', input: { id: uuid('Archive id') }, readOnly: true }),
  // ── Reports (plan 2.13) ──────────────────────────────────────────────────
  t({ name: 'report_technician_throughput', title: 'Technician throughput', description: 'Items per hour per person (owner or admin): stage advances, distinct items advanced, active hours (clock hours with at least one advance) and items per active hour, from the stage history.', method: 'GET', path: '/reports/technician-throughput', scope: 'read', input: { ...reportRange }, query: ['job_id', 'from', 'to'], readOnly: true }),
  t({ name: 'report_stage_aging', title: 'Stage aging', description: 'Items longest in their current stage (owner or admin). Live items outside complete stages; from and to filter on when the item was registered.', method: 'GET', path: '/reports/stage-aging', scope: 'read', input: { ...reportRange, limit: z.number().int().min(1).max(500).optional().describe('Default 50') }, query: ['job_id', 'from', 'to', 'limit'], readOnly: true }),
  t({ name: 'report_stuck_items', title: 'Stuck items', description: 'Items over the hours threshold for their current stage (owner or admin).', method: 'GET', path: '/reports/stuck-items', scope: 'read', input: {
    ...reportRange,
    thresholds: z.string().regex(/^\d+:\d+(\.\d+)?(,\d+:\d+(\.\d+)?)*$/).optional().describe('Hours per stage as stage:hours pairs, e.g. 1:48,2:72'),
    default_hours: z.number().positive().optional().describe('Hours for stages not in thresholds (default 72)'),
    limit: z.number().int().min(1).max(500).optional().describe('Default 200'),
  }, query: ['job_id', 'from', 'to', 'thresholds', 'default_hours', 'limit'], readOnly: true }),
  t({ name: 'report_stage_bottlenecks', title: 'Stage bottlenecks', description: 'For each stage (owner or admin): stays that ended in the range with median and 90th percentile hours, and the items there now with their median hours so far.', method: 'GET', path: '/reports/stage-bottlenecks', scope: 'read', input: { ...reportRange }, query: ['job_id', 'from', 'to'], readOnly: true }),
  // ── Share links, job documents, pack-back (plans 2.2, 2.3, 2.12) ──────────
  t({ name: 'list_job_shares', title: 'Share links of a job', description: 'Read-only share links of a job, newest first, with status (active, expired, revoked), view count and last view. The link itself is never shown again after it is created.', method: 'GET', path: '/jobs/{id}/shares', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'create_job_share', title: 'Create a share link', description: 'Create a read-only link to a job (or some items, or one container and its contents) for an adjuster or homeowner. The response has the url once; show it to the user, it cannot be fetched again. Links stay open at most 90 days.', method: 'POST', path: '/jobs/{id}/shares', scope: 'write', input: {
    id: uuid('Job id'),
    label: z.string().min(1).max(120).describe('Who the link is for, e.g. "Adjuster, State Farm"'),
    expires_at: z.string().optional().describe('ISO time, at most 90 days ahead'),
    expires_in_days: z.number().int().min(1).max(90).optional().describe('Instead of expires_at'),
    scope: z.enum(['job', 'items', 'container']).optional().describe('job (default), items (item_ids) or container (container_id and everything inside it)'),
    item_ids: z.array(z.string().uuid()).min(1).max(500).optional().describe('For scope items'),
    container_id: z.string().uuid().optional().describe('For scope container'),
    include_photos: z.boolean().optional().describe('Default true'),
    include_signatures: z.boolean().optional().describe('Signatures and signed job documents; default true'),
    watermark: z.string().max(80).optional().describe('Default: the workspace name'),
  } }),
  t({ name: 'revoke_job_share', title: 'Revoke a share link', description: 'Stop a share link working at once (owner or admin).', method: 'DELETE', path: '/jobs/{id}/shares/{share_id}', scope: 'write', input: { id: uuid('Job id'), share_id: uuid('Share link id') }, destructive: true, idempotent: true }),
  t({ name: 'get_job_events', title: 'Job events', description: 'The job-level journal, oldest first: share links created, revoked and viewed, documents signed and voided, pack-back completed, with who and when.', method: 'GET', path: '/jobs/{id}/events', scope: 'read', input: { id: uuid('Job id'), ...paging }, query: ['limit', 'offset'], readOnly: true }),
  t({ name: 'list_job_documents', title: 'Signed job documents', description: 'Signed job documents (work authorization, non-salvage acknowledgement, pack-back release, custom), newest first.', method: 'GET', path: '/jobs/{id}/documents', scope: 'read', input: { id: uuid('Job id'), include_void: z.boolean().optional().describe('Also list voided documents') }, query: ['include_void'], readOnly: true }),
  t({ name: 'get_pack_back', title: 'Pack-back schedule and pick list', description: 'The pack-back schedule (date, window, address, customer) and the pick list: green-tag items not yet delivered, with location, room and container.', method: 'GET', path: '/jobs/{id}/pack-back', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'update_pack_back', title: 'Schedule pack-back', description: 'Set the pack-back date, time window, address and customer name. Completing a pack-back needs a signed release and is done in the apps.', method: 'PATCH', path: '/jobs/{id}/pack-back', scope: 'write', input: {
    id: uuid('Job id'),
    customer_name: z.string().max(200).nullable().optional(),
    scheduled_at: z.string().nullable().optional().describe('ISO time'),
    window: z.string().max(120).nullable().optional().describe('e.g. "8-10 am"'),
    address: z.string().max(500).nullable().optional(),
    dry_run: dryRun,
  }, idempotent: true }),
  t({ name: 'list_removed', title: 'Removed items and photos', description: 'Items and photos removed from a job, with who removed them, when, why, and until when they can be restored (owner or admin).', method: 'GET', path: '/jobs/{id}/removed', scope: 'read', input: { id: uuid('Job id') }, readOnly: true }),
  t({ name: 'get_item_events', title: 'Item events', description: 'Everything recorded for an item, oldest first: stage and location moves, answers, photos, removals and restores, with who and when.', method: 'GET', path: '/items/{id}/events', scope: 'read', input: { id: uuid('Item id') }, readOnly: true }),
  t({ name: 'advance_item', title: 'Advance to the next stage', description: 'Move an item to the next stage. The workspace\'s gates apply: required questions, photo minimums, disposition rule, and the job\'s carrier program when it has one. A refusal explains exactly what is missing.', method: 'POST', path: '/items/{id}/advance', scope: 'write', input: { id: uuid('Item id') } }),
  t({ name: 'move_item', title: 'Move to a location', description: 'Move an item to another location in the same job, logging who, when, notes and an optional photo. Name the location by id or by the code on its label. Refused while a required location-bound question is unanswered.', method: 'POST', path: '/items/{id}/move', scope: 'write', input: {
    id: uuid('Item id'), location_id: uuid('Destination location').optional(), location_code: z.string().optional().describe('Code on the location label, with or without the ISL- prefix'),
    notes: z.string().optional(), photo_id: uuid('Existing photo of this item').optional(),
    destination: z.string().max(120).optional().describe('"Delivered to", for locations that ask on arrival'),
  } }),
  t({ name: 'move_items', title: 'Move many items at once', description: 'Move several items to one location in one transaction (a dolly or a truck load). Items already there, in another job or blocked by a required question come back in `skipped` with a reason; the rest move. A container moves with everything inside it (contents scanned alongside it are skipped as with_container). Give item_ids, or serials with job_id.' + BULK_RULE, method: 'POST', path: '/items/move', scope: 'write', input: {
    item_ids: z.array(z.string().uuid()).min(1).max(500).optional(), serials: z.array(z.string().min(1)).min(1).max(500).optional(), job_id: uuid('Job (required with serials)').optional(),
    location_id: uuid('Destination location').optional(), location_code: z.string().optional().describe('Code on the location label, with or without the ISL- prefix'),
    notes: z.string().optional(), destination: z.string().max(120).optional().describe('"Delivered to", for locations that ask on arrival'),
    dry_run: dryRun,
  } }),
  t({ name: 'get_item_contents', title: 'What is inside a container', description: 'Items directly inside this item. Any item can be a container (a box, a pallet, a truck); each row has its own child_count for nesting. Moving a container moves its contents.', method: 'GET', path: '/items/{id}/contents', scope: 'read', input: { id: uuid('Container item id') }, readOnly: true }),
  t({ name: 'set_item_container', title: 'Put in / take out of a container', description: 'Put an item into a container (another item of the same job, by id or by the serial on its label) or take it out with container_id = null. Going in moves the item to wherever the container is and logs the move. Same job only, no cycles.', method: 'PUT', path: '/items/{id}/container', scope: 'write', input: {
    id: uuid('Item id'), container_id: z.string().uuid().nullable().optional().describe('Container item id; null takes the item out'), container_serial: z.string().optional().describe('Serial on the container label'),
    notes: z.string().optional().describe('On the move history row; default "Packed into <serial>"'),
  }, idempotent: true }),
  t({ name: 'pack_items', title: 'Pack many items into a container', description: 'Pack several items into one container in one transaction. Each one moves to where the container is. Items in another job, already inside, or that would nest a container inside its own contents come back in `skipped` with a reason.' + BULK_RULE, method: 'POST', path: '/items/{id}/contents', scope: 'write', input: {
    id: uuid('Container item id'), item_ids: z.array(z.string().uuid()).min(1).max(500).optional(), serials: z.array(z.string().min(1)).min(1).max(500).optional(), notes: z.string().optional(),
    dry_run: dryRun,
  } }),
  t({ name: 'set_item_disposition', title: 'Set disposition', description: 'Record or change an item\'s disposition (must be an active disposition value; null clears it).', method: 'POST', path: '/items/{id}/disposition', scope: 'write', input: { id: uuid('Item id'), disposition: z.string().nullable() }, idempotent: true }),
  t({ name: 'get_item_history', title: 'Item history', description: 'Stage transitions and location moves for an item, oldest first, with who and when. recorded_at is when it happened on the device; received_at is when the server got it, later when the phone worked offline.', method: 'GET', path: '/items/{id}/history', scope: 'read', input: { id: uuid('Item id') }, readOnly: true }),
  t({ name: 'get_item_location_time', title: 'Time in location', description: 'How long the item has been where it is now, and total days at every location it has ever been (from the move history), with each stay listed.', method: 'GET', path: '/items/{id}/location-time', scope: 'read', input: { id: uuid('Item id') }, readOnly: true }),
  t({ name: 'get_item_questions', title: 'Open questions for an item', description: 'Questions that apply to the item right now (its stage and location) with current answers and a pending flag. all=true lists every question in the job.', method: 'GET', path: '/items/{id}/questions', scope: 'read', input: { id: uuid('Item id'), all: z.boolean().optional() }, query: ['all'], readOnly: true }),
  t({ name: 'answer_item_questions', title: 'Answer questions', description: 'Answer one or more questions for an item. A changed answer supersedes the previous one (history is kept). Use "N/A" where the question allows it. A signature question takes { image_id, signer, signed_at } where image_id is an image uploaded with kind = signature. When you are answering the same questions across more than 20 items, dry-run the first call (dry_run: true) and confirm the answers with the user before writing.', method: 'PUT', path: '/items/{id}/answers', scope: 'write', input: {
    id: uuid('Item id'), answers: z.array(z.object({ question_id: z.string().uuid(), value: answerValue })).min(1),
    dry_run: dryRun,
  }, idempotent: true }),
  t({ name: 'list_item_photos', title: 'Item photos', description: 'Photos of an item with signed URLs valid for one hour. Filter by stage or question_id.', method: 'GET', path: '/items/{id}/photos', scope: 'read', input: { id: uuid('Item id'), stage: stageId.optional(), question_id: uuid('Photo-type question').optional(), kind: z.enum(['photo', 'signature']).optional() }, query: ['stage', 'question_id', 'kind'], readOnly: true }),
  t({ name: 'upload_item_photo', title: 'Upload a photo', description: 'Upload a JPEG, PNG or WebP (≤10 MB) for an item as a data URI or raw base64. Defaults to the item\'s current stage.', method: 'POST', path: '/items/{id}/photos', scope: 'write', input: {
    id: uuid('Item id'), image_base64: z.string().min(1), stage_id: stageId.optional(), question_id: uuid('Photo- or signature-type question').optional(), captured_at: z.string().datetime().optional(),
    kind: z.enum(['photo', 'signature']).optional().describe('signature: the drawn signature (PNG) for a signature-type question; answer it afterwards with { image_id, signer, signed_at }'),
  } }),
  t({ name: 'get_photo', title: 'Photo detail', description: 'One photo with a fresh signed URL.', method: 'GET', path: '/photos/{id}', scope: 'read', input: { id: uuid('Photo id') }, readOnly: true }),
  t({ name: 'delete_photo', title: 'Remove a photo', description: 'Remove a photo (owner or admin). The file is kept for 30 days and can be restored.', method: 'DELETE', path: '/photos/{id}', scope: 'write', input: { id: uuid('Photo id'), reason: z.string().max(500).optional().describe('Why it is being removed; kept in the item history') }, query: ['reason'], destructive: true }),
  t({ name: 'get_item_custody_report', title: 'Chain-of-custody report for an item', description: 'One item\'s chain-of-custody report as print-ready HTML: stage and location history, answers, photo fingerprints, changes and the journal fingerprint. Returns the HTML text. A PDF of the same report is at GET /items/{id}/custody.pdf in the REST API.', method: 'GET', path: '/items/{id}/custody.html', scope: 'read', input: { id: uuid('Item id') }, text: true, readOnly: true }),
  t({ name: 'restore_photo', title: 'Restore a removed photo', description: 'Bring back a photo removed in the last 30 days.', method: 'POST', path: '/photos/{id}/restore', scope: 'write', input: { id: uuid('Photo id') }, idempotent: true }),
];

/** Pure: split validated input into path, query and body parts for a tool. */
export function buildRequest(def: ToolDef, input: Record<string, unknown>): { path: string; query: Record<string, string>; body: Record<string, unknown> | undefined } {
  const pathKeys = [...def.path.matchAll(/\{([A-Za-z_]+)\}/g)].map(m => m[1]);
  let path = def.path;
  for (const k of pathKeys) {
    const v = input[k];
    if (v === undefined || v === null) throw new Error(`Missing path parameter "${k}"`);
    path = path.replace(`{${k}}`, encodeURIComponent(String(v)));
  }
  const query: Record<string, string> = {};
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (pathKeys.includes(k) || v === undefined) continue;
    if (def.query?.includes(k)) query[k] = String(v);
    else body[k] = v;
  }
  const hasBody = !['GET', 'DELETE'].includes(def.method);
  return { path, query, body: hasBody ? body : undefined };
}
