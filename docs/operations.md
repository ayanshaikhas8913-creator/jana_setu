# JanaSetu deployment and operations

## Local workflow

Use Node 24. Install locked dependencies with npm ci, run npm run check, npm test, npm run build and npm start. The web server listens on 127.0.0.1:3105 and the API on 4310. Stop other instances before opening the same PGlite directory. The local mode is for synthetic data. The account file and database are private to the machine. Never publish .local or any .env files.

## Speech

Local development reads GROQ_API_KEY from the backend process or .local/api.env. Use a newly issued credential. The API re-reads the file on each request. Reload the page after setting the key. A blank value disables transcription. Select an audio recording during the description step, opt into transfer, review the returned text and choose Use as description. A failed request leaves text and manual audio submission available. The backend sends a generic filename, original audio bytes and model choice. Original media may contain identifying data and metadata. Obtain processor approval before using real citizen recordings. No recordings are sent by default. See [Groq speech documentation](https://console.groq.com/docs/speech-to-text).

## Hosted configuration

Use one web/API deployment and one restricted PostgreSQL login per municipality. Set CITY_ID to a lower-case slug. The schema is city_<slug> and its non-owner login is city_<slug>_app. Never grant cross-city role memberships, superuser, schema ownership, role creation or BYPASSRLS. Isolation uses schema permissions and a runtime-role RLS policy. Staff object checks are enforced by the application within the city. This design does not support arbitrary tenant selection through an HTTP header.

1. Provision PostgreSQL 16 with PostGIS, pgvector and pg_trgm packages. Create the restricted login separately using your identity and secret tooling. Run npm run db:migrate under an independent owner using MIGRATION_URL and CITY_ID. This revokes public schema creation from PUBLIC, so use a dedicated database. Never provide that owner URL to the API. Managed services may require a database administrator to install extensions in advance.
2. Run npm run db:wards -- path/to/wards.geojson with the migration environment. Use WGS84 Polygon or MultiPolygon features with id, name, population and category-to-department routes. See tests/wards.geojson for format only. Off-map and ambiguous points are rejected. Use approved real ward data. Restrict changes to authorized operators.
3. Set the runtime DATABASE_URL to the restricted login. Non-loopback PostgreSQL uses certificate verification. Use DB_CA_PATH for a private CA. Set REDIS_URL to a private TLS Redis endpoint. Use a separate Redis keyspace per installation. Limit ingress at your reverse proxy. Overwrite incoming forwarded-for headers at trusted ingress.
4. Configure a confidential OIDC client with the exact redirect PUBLIC_ORIGIN/v1/auth/callback and authorization-code flow. Map janasetu_city, janasetu_role, sub and acr into ID tokens. Set OIDC_MFA_ACR to the provider's policy requiring MFA. Current assignments use the exact named staff slots in packages/contracts/work.ts. Restrict each slot to a single person. Sign-out revokes the JanaSetu session only. Use a trailing-slash-free HTTPS origin. See [OAuth security BCP](https://www.rfc-editor.org/rfc/rfc9700.html) and [PostgreSQL RLS](https://www.postgresql.org/docs/16/ddl-rowsecurity.html).
5. Inject values corresponding to infra/hosted.env.example through a secret manager or a private .env.hosted file. Keep credentials outside image builds. Run docker compose up --build with an HTTPS reverse proxy forwarding to the loopback web port. Container mode requires external PostgreSQL, Redis, TLS termination and OIDC. Verify /v1/health, denied anonymous staff access, MFA and city separation in staging. No hosted instance has been provisioned.

## Channels and jobs

Configure the direct WhatsApp callback at /v1/webhooks/whatsapp with WA_SECRET, WA_VERIFY, WA_TOKEN, WA_NUMBER_ID, WA_VERSION, PUBLIC_ORIGIN and CHANNEL_KEY (64 random hexadecimal characters). Keep the encryption key stable and protected. Raw request signatures are verified before durable acceptance. Inbound text and map pins use the same intake state machine. Send YES or NO followed by the case code and repair round for a linked feedback request. Only synthetic transport has been exercised. Real sender enrollment, approved templates outside the messaging window, live media downloads, delivery reconciliation and provider retries with uncertain delivery outcomes need live integration work. The WhatsApp transport can redeliver after a send succeeds but a database commit fails.

The PostgreSQL worker claims leased jobs, retries transient failures and exposes exhausted jobs to supervisors under Insights & policies. Review the failed operation and provider delivery state before replay. Event payloads are removed on success. Failed encrypted jobs, old sessions and history still need a retention policy. Monitor job age, stale leases, missed deadline sweeps, HTTP errors and pool waits before launch.

Optional GEMINI_MODEL and GEMINI_EMBEDDING_MODEL require GEMINI_KEY. Only allowlisted civic keywords leave the server through these functions. Missing credentials retain deterministic routing. Candidate matching uses text normalization, trigrams, optional same-model vectors and a spatial boundary. The photo assessment is a local perceptual difference check only. It cannot establish successful repairs or real capture location.

### WhatsApp attachments

After consent, send one JPEG/PNG, short voice note or video at the description prompt. A caption can describe the issue. Otherwise select a category manually. Images are limited to 5 MB and 20 megapixels before re-encoding. Audio and video are limited to 3 MB and 60 seconds. The worker requests the [Meta media URL](https://www.postman.com/meta/whatsapp-business-platform/request/ptjyi84/retrieve-media-url) for the configured business number. Downloads require an authenticated, non-redirected HTTPS response from lookaside.fbsbx.com with matching size and SHA-256. Validate that exact host in staging. Invalid attachments cannot register a report.

Before registration, the attachment is encrypted with CHANNEL_KEY and staged for up to an hour. A configured speech provider enables TRANSCRIBE after a voice note. This is a separate opt-in. USE accepts the transcript, typed text replaces it and SKIP proceeds manually. Automatic publication of a transcript is disabled. A repeated sender on a matched case receives the existing receipt without adding a second voter. To dispute a repair with an image, include NO followed by the case code and round in the image caption. Encrypted media staging does not provide malware scanning or encryption of the final evidence archive.

### Officer capture

After Start work, use Open camera. In the municipal PostgreSQL profile the browser requests a fresh fix before camera access. PostGIS computes distance from the original report and only distance and reported accuracy are stored on the ticket. Local PGlite capture has no GPS claim. Each five-minute ticket is bound to the assigned officer, case and version and is consumed transactionally. Accuracy worse than 50 m is labelled low accuracy. Distances above 150 m are flagged separately. Gallery uploads have no ticket. These are review signals, not proof of physical presence. Browser geolocation and camera permissions require a secure context or localhost.

## Backups and recovery

For a hosted PostgreSQL database configure a dedicated PostgreSQL service profile with backup privileges, BACKUP_DIR, BACKUP_RECIPIENT and PGSERVICE. Run sh infra/backup.sh from an isolated scheduled runner with PostgreSQL client tools and age. Store encrypted dumps and checksums separately from recovery keys. To rehearse recovery, provision a separate empty database with required roles and extension packages. Set RESTORE_SERVICE and AGE_IDENTITY, then run sh infra/restore-check.sh /absolute/path/to/dump.age. Verify row counts, access policies, original receipts and outstanding jobs before enabling writes. Ensure PITR is separately enabled. The scripts are not a managed backup service. No restore drill has run here.

## Release limits

The hosted path requires independent testing. Real privacy controls, tenant-specific staff provisioning beyond the named slots, alternate language services, external secure evidence storage and malware isolation, audit retention locks, traffic/load tests and incident procedures are not certified by the local build. Redaction removes selected citizen content from active records and does not erase backups or third-party copies. Local and hosted deployments must remain separate. Use synthetic fixtures until these checks and jurisdiction approvals are complete.
