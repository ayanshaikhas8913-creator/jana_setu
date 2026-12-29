![JanaSetu — Report a problem. Follow the repair. Confirm the result.](docs/banner.svg)

<div align="center">

[![JanaSetu checks](https://github.com/ayanshaikhas8913-creator/jana_setu/actions/workflows/check.yml/badge.svg)](https://github.com/ayanshaikhas8913-creator/jana_setu/actions/workflows/check.yml)
![Node.js 24](https://img.shields.io/badge/Node.js-24-11685e)
![Next.js 15](https://img.shields.io/badge/Next.js-15-172d37)
![NestJS 11](https://img.shields.io/badge/NestJS-11-b33f58)
[![License MIT](https://img.shields.io/badge/License-MIT-f5b765)](LICENSE)

**[Quick start](#quick-start) · [Try a case](#try-a-case) · [Architecture](architecture.md) · [API](docs/openapi.json) · [Deployment](docs/operations.md)**

</div>

# JanaSetu

When three neighbours report the same pothole, the road crew needs one work order and all three residents need an answer. JanaSetu links matching reports to a shared case while keeping each submission private. A department head assigns the repair in the [Indore staff pilot](docs/staff-hierarchy.md), a supervisor reviews the evidence, and residents confirm whether the work held up.

**A photo alone cannot close a case.** The default deadline runs for 48 hours from registration, including the time spent reviewing evidence. A resident who answers **No** reopens the case. Silence leaves it open.

## Using another device

Open the [shared Indore preview](https://janasetu-preview.onrender.com/reports) on both devices. Use fictional data only. On the first device choose **My reports → Link another device → Generate code** under one report. On the second choose **Enter a code from another device** within ten minutes. Anyone who redeems it keeps access to that report, including withdrawal. Share the read-only tracking link for status updates instead.

## Quick start

Use **Node.js 24** and npm. The local app runs with embedded PostgreSQL through PGlite. You can try the entire complaint workflow without API keys, Docker or a separate database server.

```bash
git clone https://github.com/ayanshaikhas8913-creator/jana_setu.git
cd jana_setu
npm ci
npm run dev
```

Open **[127.0.0.1:3000](http://127.0.0.1:3000)** once the API starts on port 4310. Local installs have independent databases. Codes work only within the same deployment. For optional local models, run `npm run setup:ai` once and use `npm run dev:ai` in place of `npm run dev`. See [scanner requirements](docs/operations.md). Stop both servers with Ctrl+C.

> [!IMPORTANT]
> The Indore pilot covers wards 1–10. The home heat map shows open cases in approximate clusters, including demo records. Use fictional details and sample media locally. Staff passcodes are in `.local/staff.json` and the Indore database is in `.local/indore-postgres`. Keep those files on your computer. Only one API process may open this database at a time.

## Full local lab

For PostgreSQL with PostGIS, Redis, Keycloak and ClamAV, follow the [local lab guide](docs/lab.md). This separate setup uses synthetic data and requires Docker Compose. The quick start above still runs without containers.

## Try a case

| Step | Where to go | What to do |
| --- | --- | --- |
| 1 | [Report](http://127.0.0.1:3000/) | Enter **सड़क पर बड़ा गड्ढा है** or **There is a pothole in the road**. Confirm Roads and Sirpur. Keep the receipt. |
| 2 | [Staff desk](http://127.0.0.1:3000/desk) | Sign in as Dispatcher with the generated passcode. Find the reference and assign an available officer. |
| 3 | Field officer | Sign out, sign in as the assigned officer, start work and submit repair notes with optional evidence. |
| 4 | Supervisor | Review the repair. Request more work or send it to residents for confirmation. |
| 5 | [My reports](http://127.0.0.1:3000/reports) | Open the timeline. Choose **No** to try a dispute, or **Yes** to confirm a successful repair. |
| 6 | [City overview](http://127.0.0.1:3000/overview) | Compare open, overdue and resolved cases by ward and department. |

Try filing an identical report before assigning work. Both receipts should point to one case. The public link displays the timeline. Voting requires the linked reporter session.

## How a repair moves through JanaSetu

```mermaid
flowchart LR
    A[Resident reports] --> B[Confirm category and location]
    B --> C[Link or register case]
    C --> D[Rank and assign]
    D --> E[Officer submits evidence]
    E --> F{Supervisor review}
    F -->|More work| E
    F -->|Accepted| G{Resident feedback}
    G -->|Any No| H[Reopen]
    H --> D
    G -->|All Yes| I[Resolved]
    G -->|Waiting| J[Remind and keep open]
    J --> G
```

### What each team can see

- **Residents** can use Hindi or English prompts, attach photos, audio or video, review updates and request withdrawal. Voice and video suggestions can be switched off before selecting a file. The web report form accepts MP4 and WebM clips up to 40 MB and 60 seconds on supported browsers. Larger clips must compress to 3 MB on the device. Review the draft before filing.
- **Dispatchers** can correct routing, inspect priority history and assign work in the local demo. In the hosted Indore pilot only an approved **department head** assigns work to approved officers in that department.
- **Field officers** see assigned cases, submit evidence and request deadline extensions with a reason.
- **Supervisors** review evidence, approve policy changes, manage capacity, inspect access logs and retry failed background jobs.

The starting priority weights are **40% severity, 25% report volume, 20% local impact and 15% age**. Decisions are recorded with their scoring history. The local preview uses fictional wards and population estimates.

## Inside the repository

| Path | Responsibility |
| --- | --- |
| [apps/web](apps/web) | Next.js citizen portal, officer workspace, tracking and city statistics |
| [apps/api](apps/api) | NestJS intake, authentication, case transitions, media processing and queued work |
| [packages](packages) | Shared TypeScript contracts, classification rules and staff guidance |
| [db](db) | SQL migrations, priority snapshots, job records and hosted PostGIS support |
| [infra](infra) | Container setup, empty configuration template and recovery scripts |
| [tests](tests) | Workflow, permissions, provider simulations, restart and database checks |

## Development

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript across the app and tests |
| `npm test` | Run automated tests using isolated data |
| `npm run api:spec` | Regenerate the [OpenAPI request schemas](docs/openapi.json) |
| `npm run build` | Build the web app after stopping the development server |
| `npm start` | Run the built preview at [127.0.0.1:3105](http://127.0.0.1:3105) |
| `node tests/smoke.mjs` | Exercise the running built preview from registration through resolution |

The smoke test creates a synthetic case and signs in as test staff. It invalidates existing sessions for those accounts.

## Hosted integrations

| Capability | Local default | Configured deployment |
| --- | --- | --- |
| Citizen intake | Browser conversation | Signed WhatsApp Cloud API webhooks and media |
| Location | Fictional landmarks and pins | PostgreSQL, PostGIS and imported municipal boundaries |
| Matching | Normalized text, offline civic term vectors and location checks | Optional Gemini embeddings, pgvector and trigram similarity |
| Speech | Original audio for manual review | Optional Groq Whisper transcription with consent |
| Staff access | Generated local accounts | OIDC with city, role and MFA claim checks |
| Processing | PostgreSQL-backed job queue | Redis rate limiting and a worker with retries |

> [!NOTE]
> The local workflow has been exercised with synthetic reports. Provider tests use simulated responses. Live delivery, physical camera and GPS behaviour, hosted isolation and recovery still need verification in the target environment.

Read the [operations guide](docs/operations.md) before configuring services. The [architecture](architecture.md) describes the target design, and the [decision register](decisions.md) records trade-offs and pilot requirements.

## License

JanaSetu is available under the [MIT License](LICENSE).
