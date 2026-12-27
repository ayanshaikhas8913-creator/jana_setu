# JanaSetu | System architecture

### Photo analysis

POST /v1/citizen/vision checks consent, an active draft and the scanner before re-encoding a JPEG. POST /v1/staff/vision checks staff access and loads the original and requested evidence round by case ID. Only images reach the authenticated Cloudflare Worker. No case ID, coordinates, text or identity is included. Both endpoints are advisory, limited to six requests per minute per client and route, and return no arbitrary model text. Neither modifies case state.

### Cross-device access in the Indore pilot

Clients share one HTTPS deployment. POST /v1/citizen/link takes an existing reporter session to issue or cancel a code. A redemption exchanges the code for that same reporter session and its case tracking token. The database stores a unique digest and expiry in report_links, with one row per report. A conditional update consumes it atomically. Withdrawal invalidates pending codes. Devices retain the same permissions and vote identity, even on merged cases. The read-only tracking token cannot issue codes. Independent development databases do not sync.

Revision 0.1 · 16 December 2026 · **Gate A approved** · Synthetic P0 only. Live infrastructure pending. Read [decisions.md](decisions.md) for trade-offs and sign-off.

## 1. Product contract

A resident reports a civic issue through WhatsApp in their language, confirms what and where, then receives one shared tracking link. The responsible department sees an explainable queue. A human assigns work. Residents can dispute a repair. Every closure has a recorded basis.

| Research input | Design consequence |
|---|---|
| Untitled, Complete Solution Summary pp. 1–4 | Confirmation, departmental routing, report PDF, human assignment, 48 hours and verification |
| Technical Approach and Tech Stack pp. 3–13, 16 | Stack, thresholds, data boundaries, recurrence and safeguards |
| Feasibility and Implementation Plan pp. 5–6 | P0–P4 delivery gates |
| Innovation and Differentiation pp. 6–9 | Traceable decisions and measurable pilot outcomes |
| Impact and Benefits p. 1 | 200,000 reports/year as a planning scenario only |
| Problem and Solution | Image-based PDF, cover reviewed. Detailed requirements above use the text reports |

The linked Drive folder was unavailable. Reconcile additional blueprints before freezing requirements. Research choices are the baseline. Timing, thresholds and controls labelled proposed below or in the decision register need approval. Vendor prices, legal applicability and production capacity are unverified.

## 2. Boundaries and deployment

```mermaid
flowchart LR
  WA[WhatsApp Cloud API] --> H[Cloudflare Hono webhook]
  H -->|signed ingress| A[NestJS API · Mumbai]
  Browser[Tracking PWA and officer portal] --> W[Cloudflare WAF / Next.js]
  W -->|HTTPS| A
  W --> I[Keycloak OIDC]
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A -->|scoped upload| B[(Private quarantine)]
  P -->|outbox relay| Q[Pub/Sub and Cloud Tasks]
  Q --> J[Private Cloud Run workers]
  S[Scheduler] --> K[Cloud Run Jobs]
  K --> P
  J --> P
  J --> B
  J --> E[(Clean evidence and locked audit)]
  J -->|approved adapters| X[Messaging / maps / AI]
```

| Boundary | Owns | Must never own |
|---|---|---|
| Citizen | WhatsApp dialogue, signed private action, Next.js tracking and accessible feedback | Department tools, raw evidence, other reporters or votes |
| Officer | Same Next.js 15 TypeScript PWA, Tailwind and shadcn/ui, Leaflet, field capture, queue, reports and supervisor views | Policy decisions, secrets or trusted coordinates |
| Edge | Cloudflare Pages/Workers, Hono, TLS, WAF, request limits, signature checks, static assets | Persistent case state or sensitive response caching |
| Backend | NestJS TypeScript modular monolith in Docker. API, relay, workers and scheduled jobs share domain packages and release version | Direct I/O from domain rules, unrestricted provider access |
| Infrastructure | Terraform provisions isolated environments, network, identities, keys, storage, queues, monitoring, backup and recovery | Workflow rules or user permissions embedded in deployment scripts |

Serve static assets globally. Route sensitive API traffic to Mumbai via approved ingress only. Keep officer session handling in the regional API behind a same-origin proxy. Disable PWA caching of case pages, tokens, media and authenticated responses. Restrict origin access to authenticated ingress. Separate public webhook, web, worker and migration identities. Private database connectivity or verified TLS with restricted sources. Keep production payloads out of global edge logs. If processing at an edge is disallowed, terminate sensitive paths at approved regional ingress before pilot.

### External contracts and failure handling

| Dependency | Data exchanged and boundary | Failure path |
|---|---|---|
| Meta WhatsApp Business Cloud API direct | Signed inbound messages, remote media IDs, outgoing prompts, template and delivery IDs | Retry transient errors, preserve session, reconcile delivery before resending |
| MSG91 | Consent-based SMS fallback and OTP to verified number only | Delay, throttle, expire. Never downgrade identity checks |
| BHASHINI, Sarvam fallback | Approved speech recognition, translation and speech output | Ask for typed text or assisted review if processing unavailable |
| Gemini Flash, approved stronger model, embedding provider pending | Sanitized classification, verification, SOP advice and 768-dimensional vectors | Rules, human triage, pending verification. No silent positive result |
| OpenCV, malware scanner, media decoder, PDF renderer | Isolated bounded jobs on private objects | Quarantine unsafe input, request replacement, retry export separately |
| Leaflet, Ola Maps, self-hosted Nominatim, municipal GIS | General tiles, regional geocoding, versioned ward polygons, population estimates | Landmark confirmation and manual ward resolution. Avoid disclosing exact coordinates to tile providers |
| Keycloak with OIDC, TOTP | Staff identity and MFA assertion | Deny new staff access during outage |
| Supabase PostgreSQL 16 → Cloud SQL or self-hosted India | PostGIS, pgvector, pg_trgm, authoritative transactions | Verify extensions, pooling, region, backups and RLS on selected plan |
| Upstash Redis | Short-lived pseudonymous counters and cache | Database fallback for correctness, deny OTP if limits cannot be enforced |
| R2 → GCS Mumbai | Synthetic pilot objects on R2. Approved regional storage for real originals, derivatives, exports and separate retention-locked audit | Pause unsafe processing, reconcile incomplete objects |
| GCP Pub/Sub, Tasks, Scheduler, Jobs | Opaque IDs, delayed work, reconciliation | Outbox replay and overdue sweeps |
| Secret Manager, KMS, OpenTelemetry, Sentry, Grafana Cloud | Managed keys, redacted traces, metrics, errors | Regional buffering and alerts, no payload logging |

Provision sender, templates, quotas, keys, approved data-processing terms, languages, ward boundaries, department roster and escalation contacts before live intake. Free tiers are for synthetic data unless explicitly cleared. Flutter offline field app, government identity integration and warehouse are later scope. No Aadhaar collection.

## 3. Workflow and invariants

1. Verify provider signature on raw bytes, validate receiving number, persist unique inbox item and enqueue via outbox in one transaction. Return 200 only after durable acceptance. Resolve jurisdiction and session, request versioned consent before retaining report content. Drop unconsented content after minimal transient processing. Handle out-of-order replies by prompt ID and session revision.
2. Fetch media asynchronously into quarantine. Scan, decode with resource limits, re-encode clean derivatives and restrict originals. Parallelize speech, frame extraction and text processing. Rules and embeddings first, Gemini for ambiguity or media. Below 0.75 confidence try approved stronger model, then triage. Constrain output to nine approved classes plus Other. Confirm category and location separately. Corrections invalidate affected confirmations. GPS, pin, voice or landmark can supply location. Resolve ward with PostGIS. Route boundary ambiguity to a human.
3. Register once both confirmations and active consent exist. Persist original report, matching signals, membership, event and outbound tracking message atomically. Use first accepted registration as the 48-hour anchor. Route category + ward to department before scoring. Unmapped cases remain visible in triage with clock running.
4. Match within jurisdiction, 150 m and 21 days against active issues. Cosine ≥0.86 OR same category and trigram ≥0.70. Record pHash corroboration where available. Proposed interpretation requires review of conflicting categories, photos, ambiguous matches and chains beyond the radius. Lock sorted intersecting spatial cells and recheck before insert. Use union-find for accepted edges, preserve aliases, original memberships and reversible human split history. A duplicate adds a reporter, never resets the clock. Count distinct verified citizens separately from report volume.
5. Within department, score = sum of normalized factor × approved weight. Version normalizers, missing-value rules and weights summing to one. Factors include distinct reporters, population affected, severity, geographic impact and duration. Missing required inputs enter review. Recompute on membership or factor change and scheduled aging. Break ties by oldest registration then ID. Keep every snapshot. Authorized PDF includes category, private evidence references, coordinates, cluster, counts, impact, inputs, weights, score, department and timeline.
6. Suggest available officers or teams by workload, expertise, ward and resources. Filter exclusions first. Show advisory SOP and resolved-case references, equipment, staffing, cost and duration estimates. Record human decision. Every task inherits original deadline. Reasoned extension requires independent human approval, records old and new deadlines and preserves breach history. Escalate missed deadlines to supervisor. No automatic penalty.
7. Live capture obtains location and server challenge before camera. Check freshness, distance, timestamp, metadata, pHash, exposure, blur and before/after consistency. Gallery skips live geofence and records lower assurance. Run vision review on safe usable inputs even when location fails. Reject blank or dangerous files before external calls. Notes and video are permitted, insufficient proof remains inconclusive. Store verdict, confidence, reasons, flags and model version per attempt.
8. Create a verification round for current evidence. Send private prompts to linked citizens after positive checks. Accept authenticated feedback on tracking page too. Record spontaneous feedback for negative findings. Keep timer active through all reviews. Only the policy service can close, under row lock with current assignment, round and version checked.

| Case | Machine finding | Citizen response | Transition |
|---|---|---|---|
| 1 | Resolved | Yes, no dispute | Confirm at round end under proposed aggregation rule |
| 2 | Resolved | Any No | Reopen immediately, invite optional evidence, notify supervisor |
| 3 | Unresolved | Yes | Recheck once, require authorized policy review before flagged acceptance |
| 4 | Resolved | Silence | Only enabled policy after delivered prompt and elapsed window can close weakly |
| 5 | Unresolved | Silence | Remain open |
| Guard | Any | No | Block closure even if other votes say Yes |
| Guard | Inconclusive, stale or failed checks | Any | Request better proof or review, no closure |

Proposed 24-hour window starts after confirmed delivery to all eligible participants. Any failed delivery requires review. Snapshot participants when round opens, add new linked reporters while open and extend response opportunity without extending SLA. Unanimous Yes can close early. A late authenticated No opens review even after closure. Serialize votes and expiry. Recheck pending inbound replies before finalization. Reopening retains original deadline and records elapsed time. For multiple tasks require all current tasks verified and no active dispute.

Search closed history separately from the active match window. A matching repeat within 45 days of weak closure creates a new linked problem, flags prior closure, persists location-level officer exclusions and creates department review. Check exclusions against all team members. Other repeats go to human history review. Never auto-assign.

**State model** — intake draft → confirmed → registered → routed → prioritized → assigned → in progress → evidence submitted → verifying → awaiting citizen → resolved. Failed checks return to in progress. Disputes enter reopened → reassignment or in progress. Escalation is an independent flag. Classification precedes registration as a proposal confirmed by the citizen. Each transition appends a status event with actor, cause and timestamp.

## 4. Logical relational schema

PostgreSQL 16. Each tenant-owned row has UUID id, jurisdiction_id, created_at timestamptz UTC and unique (jurisdiction_id,id). All tenant references use composite foreign keys including jurisdiction. Below, *_id references the named entity, ? indicates optional, U indicates unique within tenant. Mutable aggregates carry integer version and updated_at. Use bounded text, checked state enums, numeric scores, integer counts, bytea encrypted fields, JSONB only for validated variable structures. Restrict cascading deletion of evidence, decisions and audit history.

| Owner | Relations and key constraints |
|---|---|
| Directory | jurisdictions(code U, timezone, locale), wards(boundary_version, polygon MultiPolygon 4326), departments(code U), categories(code U), routes(ward_id, category_id, department_id, effective_range). Prevent overlapping active mappings |
| Staff | officers(issuer, subject, active, capacity, skills, U issuer+subject), grants(officer_id, role, department_id?, ward_id?, valid_range), teams(department_id), team_members(team_id, officer_id, valid_range) |
| Privacy | citizens(phone_hmac U, phone_ciphertext, nonce, key_version, locale), consents(citizen_id, purpose, policy_version, action, at), privacy_requests(citizen_id, kind, state, due_at) |
| Intake | intake_sessions(citizen_id, state, draft_ref, category_id?, point?, category_confirmed_at?, location_confirmed_at?, prompt_id, expires_at). One active per citizen/channel. reports(session_id U, citizen_id, consent_id, category_id, point geography(Point,4326), encrypted_text, sanitized_text, embedding vector(768), model_version, registered_at). Immutable after registration |
| Media | media(object_key U, sha256, mime, bytes, scan_state, derivative_id?, phash, restricted_metadata, retention_until, hold), report_media(report_id, media_id, U pair), evidence_media(evidence_id, media_id, U pair) |
| Cases | problems(code U, ward_id?, category_id, department_id?, state, severity, registered_at, baseline_due_at, current_due_at, reporter_count, score?, snapshot_id?, escalated_at?, weakly_verified, closed_at?), problem_clusters(problem_id U, token_digest U, encrypted_token, revoked_at?), tracking_aliases(cluster_id, token_digest U, expires_at) |
| Matching | problem_reports(problem_id, report_id, linked_at, unlinked_at?, match_signals, algorithm_version, actor_id?). One active problem per report via partial unique index. cluster_changes(source_id, target_id, action, reason, reviewer_id). Preserve historical many-to-many membership |
| Ranking | priority_config(department_id, revision, weights, normalizers, effective_at, approved_by, U department+revision), priority_snapshots(problem_id, config_id, factors, contributions, score, calculated_at). Immutable |
| Work | tasks(problem_id, state, due_at), assignments(task_id, officer_id? XOR team_id?, assigned_by, started_at?, ended_at?, due_at), assignment_members(assignment_id, officer_id), extensions(task_id, requested_by, reason, proposed_due, prior_due, reviewed_by?, decision), escalations(task_id, due_at, level, state, U task+due+level). One active assignment per task |
| Proof | resolution_evidence(assignment_id, attempt, mode, challenge_id?, point?, captured_at?, notes?, checks, U assignment+attempt), assessments(evidence_id, model, revision, verdict, confidence, reasons, flags), capture_challenges(assignment_id, nonce_digest U, expires_at, used_at?) |
| Decision | verification_policy(revision U, window, case3_rule, case4_rule, effective_at), rounds(evidence_id, policy_id, state, expires_at?), participants(round_id, citizen_id, delivery_state, U pair), votes(participant_id, answer, media_id?, received_at, source_id U), verifications(round_id, assessment_id, case_no, result, weakly_verified, reason, decided_by, decided_at). One final outcome per round, append amendments separately |
| Recurrence | recurrence_links(previous_problem_id, new_problem_id, verification_id, signals, U problem pair), exclusions(recurrence_id, officer_id, location_key, valid_until?), reviews(problem_id, kind, state, owner_id?, resolution?) |
| Publication | publication_policy(revision, allowed_fields, effective_at), problem_status_events(problem_id, seq, actor_ref, kind, safe_summary, at, U problem+seq), exports(problem_id, snapshot_id, object_key, expires_at) |
| Integration | inbox(provider, external_id, kind, payload_ref, processed_at?, U provider+external_id+kind), outbox(event_id U, aggregate_id, seq, type, payload_ref, published_at?), receipts(consumer, event_id, U pair), notifications(recipient_ref, purpose, dedup_key U, provider_id?, status), idempotency(actor_ref, operation, key, request_hash, response_ref, expires_at, U actor+operation+key) |
| Security | sessions(principal_ref, scope, token_digest U, expires_at, revoked_at?), challenges(subject_ref, purpose, digest, attempts, expires_at, consumed_at?), audit_log(actor_ref, action, resource_ref, decision, reason, trace_id, at, integrity_hash). Append-only audit writer and separate export identity |

**Cardinality** — Citizen 1:N reports → N:1 active problem → 1:N tasks → 1:N assignment history → 1:N evidence attempts → 1:N assessments and rounds. Round N:M citizens through participants. Problem 1:1 current cluster, 1:N snapshots and events. Prior problem N:M subsequent problems through recurrence links. Prevent self-links and cycles. Verify vote membership, assessment/evidence consistency and current snapshot ownership with composite constraints and transactional guards.

**Access paths** — GiST report points and ward polygons, B-tree tenant/category/time, GIN trigram sanitized text. Start with exact cosine over spatial candidates, benchmark recall before approximate indexing. Never compare embeddings across incompatible versions. Index departmental queues by tenant, department, active state, score DESC, registered_at, id. Partial indexes for due open tasks, pending outbox, round expiry and active grants. Derive cached counts transactionally and reconcile nightly. Store binary content outside SQL. Partition large append-only histories only after measuring plans and preserving uniqueness.

## 5. HTTP contracts

HTTPS JSON under /v1 unless noted. UUID identifiers, RFC 3339 UTC timestamps, WGS84 {lat,lng}, locale tags. Caller scope from authenticated context. Validate types, limits, unknown fields and enums. Require Idempotency-Key on first-party commands and If-Match version on existing aggregate changes. Replay same principal/key/body returns original result, mismatched reuse 409, stale version 412. Proposed replay retention 72 hours plus permanent business uniqueness. GET lists return {items,nextCursor}, opaque keyset cursor bound to filters, default 25 and max 100. GET 200, create 201, queued 202, empty 204. Errors use application/problem+json {type,title,status,code,traceId,errors?}. 400 malformed, 401 unauthenticated, 403 forbidden, 404 hidden/missing, 409 transition conflict, 413 oversized, 422 validation, 429 limits, 503 unavailable with Retry-After where appropriate.

| Method and path | Caller and input → output |
|---|---|
| GET /webhooks/whatsapp | Meta subscription verification → plain challenge on valid token |
| POST /webhooks/whatsapp | Meta signed native messages/statuses → 200 receipt after durable inbox, provider dedup replaces request keys |
| GET /auth/login, GET /auth/callback, POST /auth/logout | Staff OIDC redirect, validated code exchange, revoke session. Protocol state and CSRF protection replace command keys |
| GET /me | Staff → permitted roles, departments, wards and session expiry |
| POST /tracking/resolve | Public {token} → {code,category,generalArea,status,department,officerLabel?,assignedAt?,dueAt,updates,verification,escalation,closedAt?}. Read-only, no request key |
| POST /citizen/challenges, POST /citizen/sessions | {problemCode,phone} → generic accepted. {challengeId,otp} or {privateActionToken} → scoped session cookie after membership check |
| GET /citizen/rounds/{id}, POST /citizen/rounds/{id}/votes | Linked citizen → own prompt and version. {answer:YES or NO,mediaId?,comment?} → receipt and review state |
| POST /citizen/privacy-requests | Verified citizen {kind,purpose?} → requestId and status |
| GET /problems, GET /problems/{id} | Scoped staff filters department, ward, state, cursor → ranked summaries or detail with timeline, factors, tasks and version |
| POST /problems/{id}/route, POST /problems/{id}/cluster-reviews | Dispatcher {departmentId,reason} or reviewer {action,reportIds,targetId?,reason} → updated case references |
| GET /problems/{id}/suggestions | Dispatcher → eligible staff, reasons, advisory plan and source references |
| POST /problems/{id}/assignments | Dispatcher {taskId?,officerId or teamId,reason} → taskId, assignmentId, dueAt, version |
| POST /assignments/{id}/start, POST /assignments/{id}/extensions | Assigned officer {} or {proposedDue,reason} → work state or requestId |
| POST /extensions/{id}/decision | Independent supervisor {approve,reason} → decision and effective deadline |
| POST /assignments/{id}/capture-challenges | Assigned officer {point,accuracy,capturedAt} → challengeId, expiresAt, geofence result |
| POST /media, POST /media/{id}/complete | Authorized assignment or participant {purpose,parentId,mime,bytes,sha256} → single-object upload URL, mediaId and expiry. Completion {} → scan pending |
| GET /media/{id} | Scoped reader → scan state and audited short-lived clean derivative access if allowed |
| POST /assignments/{id}/evidence | Assigned officer {mode,challengeId?,mediaIds,notes?} → 202 evidenceId and state. Require media or substantive notes |
| GET /reviews, POST /reviews/{id}/decision | Reviewer → scoped queue. {outcome,reason,expectedRoundId?} → allowed policy transition. No direct force-close |
| POST /problems/{id}/exports, GET /exports/{id} | Authorized staff {snapshotId} → exportId. Recheck access on retrieval → state or expiring download |
| POST /departments/{id}/priority-configs, POST /policies/{id}/approvals | Policy editor {weights,normalizers,effectiveAt} → draft revision. Independent approver {revision,reason} → scheduled version |
| GET /audit-events | Auditor {resourceId,from,to,cursor} query → redacted decision history |

WhatsApp replies and authenticated web actions invoke the same application commands. No anonymous registration or generic status mutation. Shared URL carries a random token in a fragment, exchanged by POST and cleared from browser history. Private actions use separate one-use credentials. Generate OpenAPI 3.1, event schemas and typed clients during implementation. Version breaking changes explicitly. Partner APIs require separate onboarding, scope and publication review.

### Asynchronous contracts

Emit {eventId,type,schemaVersion,jurisdictionId,aggregateId,aggregateVersion,occurredAt,correlationId,causationId,payloadRef}. Internal consumers authenticate by service identity and load only necessary data. Commands target one owner. Events describe committed facts.

| Producer → event | Consumer and consequence |
|---|---|
| Ingress → MessageAccepted | Intake resolves session, fetches media, processes confirmation or vote |
| Intake → ReportConfirmed | Matching registers or links, routing ranks, notifications send tracking link |
| Cases → ProblemRouted / MembershipChanged | Priority recalculates and records snapshot |
| Work → AssignmentCreated / DeadlineChanged | Notifications and versioned Cloud Tasks reminders |
| Proof → EvidenceSubmitted / AssessmentRecorded | Verification evaluates guards and opens round |
| Verification → VoteRecorded / RoundExpired | Policy reevaluates under lock, emits ProblemResolved or ProblemReopened |
| Cases → RecurrenceDetected | Department review and exclusion check before assignment |

At-least-once delivery. Relay claims bounded batches with skip-locked leases. Insert consumer receipt with domain changes, acknowledge after commit. Ignore stale tasks, retry missing prerequisite versions, reconcile gaps from source. External sends use durable intent and provider receipt checks, uncertain outcomes enter reconciliation. Exponential backoff with jitter and capped attempts, dead-letter queue with audited replay. Scheduler scans overdue tasks and rounds every minute independently of delayed delivery. No provider call inside a database transaction.

## 6. Authentication, authorization and privacy

- Staff use Keycloak OIDC authorization code + PKCE S256, exact redirect allowlist, state, nonce and mandatory TOTP. Validate issuer, audience, expiry, signature and MFA claims. Regional backend holds tokens. Use rotating opaque Secure HttpOnly SameSite cookies, origin checks and CSRF tokens. Proposed 15-minute idle and 8-hour absolute lifetime, revoke on logout or grant removal. Step up for policy, export and emergency actions. Follow [OAuth security BCP](https://www.rfc-editor.org/rfc/rfc9700.html).
- Citizens prove control through a signed inbound WhatsApp context or OTP. Bind private signed action to citizen, purpose, problem, round, expiry and single-use nonce. Proposed 5-minute OTP, five attempts, resend cooldown and per-phone/IP limits. Never infer legal identity from phone possession. Shared link grants only limited read access. Rotate and revoke leaked links and aliases. No third-party tracking scripts.
- Deny by default. Evaluate active grant, jurisdiction, department, ward, assignment and resource state on every operation including downloads and background work. Apply [PostgreSQL row security](https://www.postgresql.org/docs/16/ddl-rowsecurity.html) with FORCE RLS, transaction-local context, non-owner runtime roles without BYPASSRLS, separate migrator. Test pooled connection reuse. Restrict public projection to allowlisted fields and coarse location. Two-person, expiring emergency access with reason and review.

| Principal | Allowed scope | Explicit restriction |
|---|---|---|
| Public / linked citizen | Published timeline / own feedback and privacy requests | No evidence browsing or third-party identity |
| Officer | Assigned work and necessary clean evidence | No self-assignment, extension approval or closure |
| Dispatcher | Department queue, routing within grants, assignment | No policy editing or bypass of exclusions |
| Supervisor / reviewer | Scoped extensions, disputes, cluster review, escalation | No approval of own requests or overriding active No |
| Policy admin / approver | Draft / independently publish versioned configuration | No implicit case access |
| Auditor | Redacted read-only logs | No operational writes |
| Worker | Narrow service-specific commands with audience-checked identity | No staff impersonation or AI database credentials |

- Verify webhook HMAC over original bytes with constant-time comparison. Limit request sizes, per-origin rates and outbound destinations. Use TLS, CSP, HSTS, strict CORS and no-referrer. Follow [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). Require type and signature checks, resource caps, random object names, sandboxing and scanning. Never serve originals inline. Log evidence access without signed URLs.
- Encrypt phone with AES-256-GCM, fresh nonce and tenant-bound associated data. Separate versioned HMAC lookup keys and encryption keys in KMS. Rotate through dual lookup and controlled re-encryption. Encrypt storage and backups. Keep names, phone numbers, precise location, faces, plates, tokens, EXIF and staff identifiers out of AI payloads and telemetry. One sanitizer for text and media. If redaction cannot be verified, use approved regional processing or manual review. Treat external content as untrusted data. Models have no tools, write access or authority.
- Version purpose, notice language and consent. Process withdrawal, correction and deletion with verified ownership, hold checks, downstream purge and restore-time deletion replay. Configure separate expiry for drafts, originals, embeddings, exports, transcripts, backups and audit before live traffic. Keep audit metadata minimal, hash and export to locked India storage. Research proposes 180-day ICT logs and a six-hour incident procedure. Treat these as planning inputs pending applicable legal review. Record incident discovery time, contain, preserve evidence, escalate immediately to security and designated authority, assess notification obligations, recover and review. Confirm clock synchronization, accessibility and privacy obligations with contracting body.

## 7. Capacity, speed and reliability

Proposed pilot acceptance targets, pending measurement. 200,000 reports/year averages about 548/day. At 10 messages per report that is only 0.063 inbound messages/s on average. Test bursts separately. At 5 MB original media per report, budget about 1 TB/year before derivatives, backups and retention. A single problem with 10,000 reporters can dominate fan-out.

| Measure | Target and response |
|---|---|
| Durable webhook acknowledgement | p95 ≤500 ms at 20 messages/s for 15 minutes, no accepted message lost. Shed load before acceptance if persistence fails |
| Tracking and queue | p95 API ≤300 ms public and ≤500 ms staff at 100 reads/s, excluding object transfer. Test cold starts separately |
| First useful prompt | p95 ≤30 s for ordinary text under healthy dependencies. Send receipt and queue delayed media |
| Availability | 99.9% monthly for core intake and tracking, monitor provider delivery separately |
| Deadline detection | p99 ≤2 minutes late, page if sweep heartbeat missing or oldest overdue exceeds target |
| Recovery | Proposed regional RPO ≤5 min, RTO ≤60 min. Require measured restore before claiming readiness |

Use bounded per-instance pools. Reserve connections for jobs and recovery. Require sum(max instances × pool size) across services and rolling revisions below usable database limit. Separate CPU-heavy scans from API concurrency. Limit workers by provider quota and queue age. Keep warm API instances if measured cold starts require it. Paginate reads, cache public static content only, batch fan-out, coalesce repeated score work and isolate tenant budgets. Route critical reads to primary. Add replicas for stale-tolerant analytics after saturation tests.

Use regional HA for live database, encrypted PITR and independent snapshots. Verify backup and object inventories, retention and approved secondary India location. Quarterly restore drills into isolation. During outage freeze writes, promote or restore one primary, verify counts, audit continuity and object references, replay outbox and overdue sweeps, reconcile external sends, then reopen traffic. Region-wide targets require funded standby and tested failover. Never silently change SLA timestamps.

Monitor latency, errors, saturation, pool waits, oldest outbox age, dead letters, deadline lag, delivery failures, verification backlog, disagreement, false merges, reopening, model cost and audit export delay. Trace by random correlation ID. Page on sustained error-budget burn, missing audit exports or stalled queues. Assign on-call ownership before release.

## 8. Repository and design patterns

Proposed TypeScript monorepo. Paths below are a plan only.

```text
apps/
  web/             Next.js public, citizen, officer, supervisor routes
  webhook/         Hono edge adapter
  api/             NestJS HTTP composition root
  worker/          queue consumers and outbox relay
  jobs/            sweeps, reconciliation, exports, retention
packages/
  modules/         directory, identity, consent, intake, media, matching,
                   cases, priority, work, verification, recurrence,
                   notifications, publication, audit
  contracts/       OpenAPI, events, DTO schemas and generated clients
  adapters/        providers, persistence, queue, identity and storage
  ui/              accessible components and translations
  observability/   telemetry filters and instrumentation
db/                migrations, RLS policies, synthetic fixtures
infra/             Terraform modules and isolated environment roots
tests/             contracts, integration, e2e, load, resilience, AI evaluation
docs/              runbooks, data dictionary and threat model
.github/workflows/ CI, promotion and rollback
```

Each module separates domain rules, application commands and queries, inbound interfaces and outbound ports. Only the owner writes its tables. Cross-module invariants use an application coordinator and shared transaction. State machines enforce transitions, strategies handle versioned decisions, adapters isolate vendors, repository interfaces bound persistence. Use read projections for tracking and ranking. Avoid independent services until measured scaling or isolation justifies a split.

## 9. Tests, release gates and delivery

| Layer | Required proof |
|---|---|
| Unit and property | Five cases, conflicting votes, no early registration, deadline arithmetic, extensions, deterministic scores, exclusions and correction loops |
| Database integration | Real PostgreSQL extensions, RLS across tenants and departments, migrations, concurrent duplicate reports, expiry versus No, repeated worker execution |
| Contracts | OpenAPI compatibility, signed webhook fixtures, callback retries, provider timeouts, malformed model output, expired media links |
| End-to-end | Hindi pothole → confirmed location → shared link → ranked assignment → blank proof rejected → valid repair → citizen No → rework → Yes. Also weak closure → repeat → different officer |
| Privacy and accessibility | Role matrix, key rotation, log redaction, withdrawal and restore replay. Keyboard, screen reader, axe, low bandwidth, tagged PDF and WCAG 2.1 AA target |
| AI evaluation | Consent-cleared labelled samples by language, category and capture mode. Track precision/recall, false merges, false-positive repairs, abstention and drift. Gate automation on approved thresholds |
| Load and resilience | Burst and hot-cluster tests, worker termination after commit, Redis loss, database failover, provider outage, replay and restore drills |

**GitHub Actions → staged deployment**

1. Pull request checks formatting, type safety, module boundaries, tests, schema compatibility, secrets, dependencies, container and Terraform scans. Review permissions, destructive migration plans and policy changes separately.
2. On protected merge, build immutable Docker images and web/edge bundles once. Generate SBOM, sign digests, store artifacts. Use short-lived federated CI identity, separate environments and protected production approval. No production secrets in PR jobs.
3. Apply reviewed Terraform plan, run backward-compatible expand migrations once using a dedicated job, deploy staging consumers before producers, test synthetic workflows and verify dashboards.
4. Promote same digests to production after approval. Start with 5% API traffic, check errors, lag, duplicates and authorization, then 25% and 100%. Version queue handlers and avoid double-running scheduled jobs. Release web against compatible API.
5. On regression stop promotion, shift traffic to prior revision, pause affected consumers, preserve inbox, disable risky feature and reconcile jobs. Roll forward database fixes. Contract old schema only after rollback window and backfill verification.

**Indore preview media boundary** — Citizen and staff forms read the scanner mode from the API. The backend checks submission context before scanning, validates media and stores accepted evidence against the report or repair round. Public tracking excludes attachments. The default preview keeps uploads disabled. See [private media operations](docs/operations.md#private-media) for the optional external processing boundary and storage settings.

**Delivery gates from research** — P0 weeks 1–3 confirmed Hindi intake and tracking. P1 weeks 4–8 clustering, ranking, assignment, PDF and SLA. P2 weeks 9–12 proof, verification, extensions and recurrence. P3 weeks 13–16 hardening and controlled pilot subject to sign-off. Measure 90 days before P4 multi-city expansion. Schedule is indicative. Pilot metrics include time to registration, assignment and verified resolution, dispute rate, recurrence, threshold accuracy, delivery rate and cost per verified outcome. See [risk review and approval gates](decisions.md).

### Local model execution in the Indore pilot

The API loads the optional E5 and CLIP runtime on demand in the local process. E5 uses the description for suggestions and the existing search_features table for same-model comparisons. CLIP reads cleaned complaint and repair photos. Staff detail performs inference after authorization and outside the transaction. The assessment worker records the review reason and model version. Advisory results stay out of public tracking. The hosted pilot retains the lightweight matching path. See [local setup and checks](docs/operations.md#local-indore-ai).

### Work transfers and resident review

The case transaction locks the problem before applying a version-checked staff command. Transfers recheck capacity, remove the former officer's case access and preserve evidence, history and the due date. Staff details expose aggregate confirmation counts during review. Public tracking omits officer notes and individual votes. Withdrawal and voting take the same problem lock before counting active reporters. The last withdrawal cannot resolve a case with no active reporters. Reinspection preserves earlier rounds and new evidence starts the next round.

### Pilot notification boundaries

A PostgreSQL trigger on problem_status_events inserts per-device jobs atomically with the event. push_devices associates each subscription with a report and random browser device ID. The worker retrieves endpoints only at delivery and checks the subscription revision, report withdrawal and event freshness. The API serves citizen updates by private session and staff alerts by active role and current ownership. Browser clients poll in batches. Staff desktop alerts require an open desk. Resident push uses the service worker and a separate signing pair per environment. See [delivery operations](docs/operations.md#notification-delivery).
