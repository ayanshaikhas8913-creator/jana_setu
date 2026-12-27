# JanaSetu | Architecture decision register

## Optional Cloudflare photo checks

Use Cloudflare Clef Flash with constrained choices for one photo or a pair. It supports both tasks without accepting a separate Llama model agreement. Return unclear below a 0.75 option probability. This initial threshold needs validation against labelled Indore samples. Retain manual decisions and the existing duplicate and similarity checks.

## Cloud dictation and category suggestions

Use Groq Whisper for optional microphone dictation and Qwen for optional category suggestions from approved civic words. Keep raw complaints, precise locations and photos out of the category request. A citizen confirms the suggestion. Keep upload scanning separate from temporary PCM dictation and never attach unscanned audio to a report.

## Portable access for the Indore preview

Use one deployment for shared data and isolated demo stores for local development. A ten-minute, single-use, 80-bit code lets a resident add one report on another trusted browser without collecting phone numbers. Possession grants the same access as the original browser. Individual device revocation and recovery after losing all devices require a separate identity design before real-world rollout. Keep heavy models in an optional container and run the shared text preview within the existing free service.

16 December 2026 · Review draft 0.1 · [Architecture](architecture.md)

**Status** — Research baseline retained. Prototype decisions approved. Local synthetic P0 implementation approved. Deployment, paid resources and production data processing remain pending.

## 1. Decisions for review

| ID | Basis | Decision and rationale | Consequence or revisit trigger |
|---|---|---|---|
| D01 | Research | WhatsApp first, shared Next.js PWA for tracking and staff. Avoid mandatory citizen installation | Meta disruption affects intake. Use consented SMS fallback where available |
| D02 | Research | NestJS modular monolith on Cloud Run Mumbai with separate worker processes. Preserve transactional consistency and independent scaling | Shared database and release coupling. Split only after measured contention |
| D03 | Research | PostgreSQL 16 with PostGIS, pgvector and pg_trgm. Keep canonical records, spatial matching and search together | Verify extension support, index performance and recovery on chosen plan |
| D04 | Proposal | Retain Next.js 15 and Node 20 as research references. Require maintained, compatible patched runtime versions at build time | Record exact pins and approve any major change before scaffolding |
| D05 | Proposal | Keycloak provides staff OIDC and TOTP. Regional backend manages sessions. RBAC, contextual checks and RLS apply together | Identity service adds operations. Validate MFA, revocation and pooled RLS before pilot |
| D06 | Proposal | Shared token gives a redacted read view. Separate citizen-bound credential for votes. Staff names hidden by default | Additional verification step protects against forwarded links |
| D07 | Research + interpretation | Both citizen confirmations precede registration. Category/ward routing precedes scoring. Human assignment follows ranking | Unmapped cases need an owned triage queue. Original deadline remains visible |
| D08 | Research + interpretation | One active case per report, historical many-to-many links. Use 150 m, 21 days, cosine 0.86 or same-category trigram 0.70, with photo corroboration where available | Strict review of ambiguous matches limits false merges. Validate pHash treatment and local thresholds |
| D09 | Research | Distinct reporters, immutable departmental weights and snapshots. Human assignment and independent extensions | Need approved factors, normalizers, update cadence and escalation roster |
| D10 | Research + interpretation | 48 elapsed hours from first confirmed registration. Reassignment, merging, evidence and checking do not reset it. Earliest registration survives merge | Verification can consume remaining time. Show verification wait separately in staff metrics |
| D11 | Proposal | Positive evidence plus unanimous Yes closes early. Otherwise wait 24 hours after delivery to all, require at least one Yes and no No. Any No reopens. Failed delivery requires review | Research leaves quorum and window open. Large clusters may take longer. Measure delivery and dispute latency |
| D12 | Proposal | Case 3 recheck once then authorized flagged review. Case 4 weak closure disabled until jurisdiction explicitly enables it. Inconclusive never closes | Conservative default increases review load. Test all five cases even while disabled |
| D13 | Research + interpretation | Separate 45-day recurrence lookup after weak closure, exclude previous officers including team members, require human reassignment | If nobody eligible escalate for human staffing. Exclusion expiry and location scope require policy |
| D14 | Proposal | Persist inbox before acknowledgement. Transactional outbox, at-least-once delivery, idempotent handlers and independent deadline sweep | Adds write latency and reconciliation work. Avoid reliance on cache or exact-once sends |
| D15 | Research + interpretation | AI advisory only. Reject unsafe or unusable files locally. Safe gallery and failed-geofence inputs still receive vision review. Failed integrity checks prevent automatic closure | Resolves tension between always checking and rejecting blank files. Manual review handles uncertainty |
| D16 | Proposal | Synthetic data on low-cost pilot services. Real evidence, backups and audit use approved India storage. Regionalize sensitive ingress where required | Higher costs possible. Review all processors, retention, support access and failover before live data |
| D17 | Proposal | GitHub Actions, Terraform, immutable artifacts, progressive rollout and expand/contract migrations | Extra staging and compatibility cost buys reversible releases |
| D18 | Proposal | Use proposed performance and recovery targets in architecture §7 as acceptance tests | No measured SLA or budget guarantee. Revise after load and disaster recovery tests |

## 2. Design review and bottlenecks

Qualitative design review only. Likelihood and impact are estimates before mitigation. Owners are proposed roles. Each row identifies evidence required to retire or accept the residual risk.

| Risk | Likelihood / impact | Control and release evidence | Owner |
|---|---|---|---|
| Cross-tenant evidence leak or shared-link voting | Medium / critical | Negative role tests, token rotation, RLS pool reuse, inspect public DTO and logs | Security |
| Unapproved external processing or over-retention | Medium / critical | Processor inventory, data-flow sign-off, deletion drill, region and lock verification | Privacy lead |
| False closure, conflicting responses, late No | High / critical | Lock current round, replay expiry race, preserve dissent, sample closed cases and audit case 4 | Product + QA |
| Misleading gallery evidence or unreliable location | High / high | Lower assurance label, local checks, manual queue, labelled false-acceptance evaluation | ML lead |
| Nearby distinct faults merged or simultaneous reports split | High / high | Spatial locks, boundary tests, reversible split and merge, review precision by ward | Data lead |
| Hot cluster, slow vector search or exhausted DB pool | Medium / high | Inspect query plans and pool waits, cap concurrency, burst-test 10,000 linked reporters | Platform |
| Priority manipulation or bias against low-connectivity wards | Medium / high | Distinct senders, outlier review, rank replay, compare wait time by ward and language | Department lead |
| Late SLA alerts or duplicate side effects | Medium / high | Kill worker after commit, replay events, verify scheduler recovery and single business effect | Backend |
| Provider limits, message template rejection or AI outage | High / high | Simulate throttling, bounded retries, manual fallback, no silence closure on failed delivery | Integrations |
| Media abuse, CPU saturation or unbounded storage costs | High / high | Isolate scanners, cap sizes and runtime, monitor oldest scan and daily spend, test quarantine | Platform |
| No eligible officer after recurrence or review backlog | Medium / high | Seed small departments, exercise supervisor escalation, monitor oldest unassigned and review age | Operations |
| Regional outage, lost evidence or faulty migration | Medium / critical | Restore database plus objects, reconcile queue and audit, demonstrate recovery targets and rollback | SRE |
| Unsupported runtime or edge incompatibility | Medium / high | Check support windows, adapter compatibility, cold starts and signed build before version freeze | Engineering lead |

**Highest-risk paths** — Incoming bursts compete for database connections. Large clusters amplify messaging and delay verification. AI or notification delays consume the same 48-hour window as repairs. These paths need separate load tests. A throughput average cannot validate them.

## 3. Approval gates

### A. Before implementation

- [x] Approve the modular architecture, boundaries, schema, API conventions and staged scope in [architecture.md](architecture.md).
- [x] Approve D04 version-selection rule, D05 identity choice, D06 shared-link restrictions and D14 asynchronous delivery design.
- [x] Approve D07–D13 and D15 as **configurable prototype defaults**, including the proposed 24-hour response period, dissent rule and disabled silence closure.
- [x] Approve synthetic-only P0 starting with Hindi text intake, confirmed location, registration and tracking. Include speech and sandbox integrations as credentials permit. No external spending or deployment implied.

### B. Before live pilot

- [ ] Municipality supplies jurisdiction, nine-category taxonomy, GIS boundaries, department routing, staffing, priority formulas, extension rules and escalation contacts.
- [ ] Product owner signs off verification window, quorum, failed delivery, late dissent, recurrence radius and exclusion expiry. Approve visibility of staff names explicitly.
- [ ] Privacy and security leads approve data inventory, legal review, identity provisioning, retention schedule, incident contacts, provider terms, region boundaries and independent security review.
- [ ] Engineering confirms supported versions, hosting plan, model and embedding versions, geofence tolerances, media limits, quota, language evaluation and cost ceiling.
- [ ] Operations demonstrates accessibility, restore, rollback, alerting, peak traffic and all critical risk tests. Record accepted residual risks with owners and dates.
- [ ] Reconcile any additional Drive materials and document requirement changes. No unresolved critical risk goes live without explicit review.

**Approval record** — Gate A approved by the project owner in chat on 16 December 2026 for revision 0.1. Local adaptations recorded in README.md. Gate B pending. Approver, date, revision and exceptions to be recorded on actual approval. Changes to approved decisions receive a new entry referencing the superseded ID.


## 4. Implementation scope update · 16 December 2026

The project owner authorized continuing JanaSetu implementation without repeated implementation sign-offs. Defer provider credentials, including WhatsApp, until the final integration stage. Keep the local build usable with synthetic data. This update does not establish live-pilot readiness.

D19 · Local authentication. Until Keycloak is connected, use randomly generated test accounts, server-side expiring sessions and explicit role and ownership checks. Local credentials are available to the machine owner and unsuitable for live staff. Replace this adapter before deployment.

D20 · Hosted media scanning. Hosted uploads require a clean response from a configured scanner. Prefer private ClamAV. Missing configuration or scanner failure blocks the upload. The hosted Compose configuration supplies a private scanner service with persisted signatures and a health check dependency. Windows cloud development can continue using Defender. The container setup requires staging verification and host capacity before deployment.

D21 · Synthetic text preview. Use a single Render Free web service in Singapore for a test deployment with synthetic data only. Next.js proxies to the local API. Uploads remain blocked without a configured scanner. The service can sleep and delay jobs. Validate memory on the host. This profile cannot certify SLA timing or media workflows.

D22 · Indore only. The [pilot wards](data/indore-pilot/README.md) are Sirpur, Chandan Nagar and Kalani Nagar. Use a dedicated local database and validate both the ward identifier and name during GPS intake. Preserve earlier demo records separately. Switch hosted traffic only once a clean Indore database is ready.

D23 · Offline language support. When intake rules cannot choose a category, compare Hindi, English and Romanized Hindi civic terms with nine hand-authored category profiles using cosine similarity. Leave ambiguous cases for manual selection. Keep citizen confirmation. For duplicate matching, use versioned binary term vectors alongside the existing text and location checks. Skip local vectors for numbered descriptions. These are pilot heuristics with no measured field accuracy. Gemini remains optional. Photo comparison still requires human review.

D24 · Optional hosted scanning for synthetic web evidence. A private ClamAV endpoint takes precedence. A low-memory pilot can explicitly enable Cloudmersive in the backend. Disclose file transfer before selection and require the browser to acknowledge the configured processor. Keep WhatsApp media off in this mode. Missing credentials, ambiguous verdicts and quota exhaustion must never bypass scanning. See [operations](docs/operations.md#private-media).

D25 · Local model inference. Use pinned quantized multilingual E5-small and CLIP ViT-B/32 for synthetic pilot testing. Keep model files outside Git and hosted builds. E5 adds a category only when the rules leave a choice open and the leading match clears the score and margin checks. Its normalized 384 values are zero-padded to 768 for storage. Only compare vectors bearing the same model ID. CLIP proposes categories to staff. A keyword alert, an image match or a model output cannot change severity, resolve a complaint or approve proof. The thresholds are provisional pending evaluation on independently labeled examples.

D26 · Indore workflow safeguards. Dispatchers must explain transfers of assigned, reopened or in-progress work. The receiving officer starts work again against the original deadline. Proof supersedes a pending extension. Supervisors must supply a separate resident summary before requesting feedback and may return the case for inspection with an internal reason. A withdrawal during review excludes that reporter from the current count. Resolution requires at least one active reporter and affirmative votes from all active reporters in that round. With no active reporters, escalate and keep the case open. These are pilot rules subject to municipal policy review.

D27 · Notifications. Use 15-second batched inbox and staff refreshes for the three-ward pilot. Staff polling must preserve the idle timeout. Offer per-report opt-in Web Push to residents, and optional session-only desktop notices for staff. Keep lock-screen text generic. Start with a two-hour deadline warning and existing 24-hour citizen reminder. Check delivery authorization and read state again when the worker runs. Never use delivery status as consent to close.
