# JanaSetu deployment and operations

## Running on another computer

For shared data, use the same HTTPS deployment on each device. The public preview is for fictional reports only. Link reports individually from My reports before clearing browser data. A redeemed code cannot be revoked per device. Enable notifications separately on each browser.

For independent development install Node 24 and Git, clone the project, run `npm ci` and `npm run dev`. Each installation generates its own demo staff credentials and database. Never copy .local or environment files into source control. For optional inference run `npm run setup:ai` once with internet access, then `npm run dev:ai`. Windows uses Defender by default. On macOS or Linux configure CLAMD_URL for a private scanner to accept real files. Without scanning use synthetic samples.

For a dedicated server prepare a migrated PostgreSQL database, Redis, staff identity, private environment settings from infra/hosted.env.example and a TLS proxy for 127.0.0.1:3105 matching PUBLIC_ORIGIN. Supply the database CA as DB_CA_PEM when needed. Run `docker compose -f compose.yaml -f compose.ai.yaml up -d --build` for server-side models and ClamAV. Budget memory for the models in addition to the scanner's 4 GB limit. Omit the second file for a smaller image. Keep API and scanner ports private.

Probe GET /v1/ready for database access, the rate limiter and a recent worker heartbeat. A 503 warrants checking migration history, Redis connectivity and job processing. Monitor scanner availability and delivery failures separately. CI compares restored fixture IDs. Schedule encrypted backups and rehearse a separate restore with the deployment's operators before admitting real data.

## Free text preview on Render

In the [Render dashboard](https://dashboard.render.com/), choose New → Blueprint and connect `ayanshaikhas8913-creator/jana_setu` with the root `render.yaml` on main. Review the Free plan and Singapore region before creating the service. Use only synthetic data. This single service runs Next.js on the public port and the Nest API on loopback. The dashboard, citizen intake, tracking and text evidence share one origin.

Use a dedicated migrated test city with wards, test staff and a separate Redis keyspace. Do not point another worker at a live city. Enter these six settings in the provider's private environment form.

| Setting | Value |
| --- | --- |
| CITY_ID | Test municipality slug |
| DATABASE_URL | Restricted city login with a reachable PostgreSQL endpoint and no SSL query options |
| DB_CA_PEM | Full database CA certificate including its BEGIN and END lines, with real line breaks |
| REDIS_URL | TLS Redis URL |
| SUPABASE_URL | Test project HTTPS origin without a trailing slash |
| SUPABASE_PUBLISHABLE_KEY | Test project publishable key |

The start script derives PUBLIC_ORIGIN from the Render URL. Leave scanner, media, AI and messaging credentials unset. The browser checks /v1/capabilities at runtime and hides uploads when media is disabled. The preview defaults to text only.

After deployment, check /v1/health for an ok status, / for the INDORE PREVIEW label and /desk for MFA. Submit a fictional text report inside an imported ward, open its receipt and verify the queue and overview. Check memory and logs before sharing. [Free services](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic, delaying jobs and deadline sweeps until wakeup. Automatic redeploys are off. Deploy reviewed commits manually.

## Cloud development on localhost

Use Node 24 and `npm run dev:cloud`. The API reads `.local/cloud.env` and the web server listens on http://127.0.0.1:3000. Use a dedicated test project with synthetic data. The default development login uses local staff passcodes. The database and Redis are remote.

Set `CITY_ID`, `DATABASE_URL` (restricted city login), `DB_CA_PATH` (Supabase CA certificate) and `REDIS_URL` (TLS). Apply the database migrations and import a test ward first. The cloud smoke test, `node tests/smoke.mjs --cloud`, uses local passcodes and expects a ward covering 22.705574,75.812219. It creates a persistent synthetic report and signs test staff in and out.

### Staff access with Supabase

Follow the [Indore onboarding and dispatch guide](staff-hierarchy.md) for new institute employees. For pre-provisioned managers only, assign each person a unique slot from `packages/contracts/work.ts` in administrator-controlled app metadata. Set `janasetu_city` to the deployment's CITY_ID and `janasetu_role` to the exact slot name. The application ignores user-editable metadata.

Set `SUPABASE_URL` to the project's HTTPS origin without a trailing slash, `SUPABASE_PUBLISHABLE_KEY` to its publishable key and `STAFF_AUTH=supabase`. Restart the API. Staff sign in at /desk with email and password, enroll an authenticator and enter its six-digit code. Only a verified TOTP factor and an aal2 session qualify for the application cookie. Standard sessions expire after eight hours or fifteen minutes of inactivity. On the MFA screen, an employee may choose a trusted private device for up to seven days with a 24-hour idle timeout. Supervisors get up to 24 hours with a one-hour idle timeout. These longer pilot limits trade security for convenience. Use the standard setting on shared devices and revisit expiry and step-up authentication before handling live records. Revoke outstanding access_sessions for a subject when changing their assignment. Sign-out ends the application session.

Hosted deployments default to OIDC. With Supabase staff access, replace the OIDC setup step below with the Supabase settings above. Configure PUBLIC_ORIGIN for the web client in both modes.

## Local workflow

### Local Indore AI

Run `npm run ai:setup` from the repository root. It installs Transformers.js separately under the ignored .local/ai directory and verifies the two pinned model downloads. Rerun the command to resume a partial download. The ONNX files total about 272 MB plus tokenizers and runtime dependencies.

Run `npm run ai:check` to compare E5 alone with combined routing on nine synthetic complaints, inspect the sample photos and verify the evidence workflow in an in-memory database. This check uses no staff credentials. Use only synthetic data. The test set cannot measure field performance.

To enable inference set `LOCAL_AI=1` in the local API environment before starting it. Keep the existing private media scanner enabled. Restart the API with the flag unset to restore the previous path. Hosted inference requires the dedicated AI container with private ClamAV. The local runtime never downloads missing weights during requests. On model failure, the API keeps manual category selection, civic keyword matching and staff evidence review available. Run the check again after changing files.

The staff desk shows an advisory CLIP category for the first available report photo. Inspect the evidence directly. Similarity scores are not probabilities of a correct diagnosis. The nearby photo alert is limited to dispatchers and supervisors. It requires the same stored photo, category and ward, and a point within 150 m of a recent open report. A matching photo alone never merges reports. Keyword alerts suggest a severity for review and leave the score unchanged.

### Private media

On an English-language Windows development machine, set `MEDIA_SCANNER=defender` in `.local/cloud.env` to scan each upload with Microsoft Defender. The API uses a unique temporary file per upload, removes it after scanning and rejects uploads without a clean result. A configured `CLAMD_URL` takes precedence. Use ClamAV for the Linux deployment.

For a synthetic Render pilot without a private scanner, set MEDIA_SCANNER=cloudmersive and CLOUDMERSIVE_API_KEY in the service's private environment, then redeploy. Leave CLAMD_URL unset. Verify /v1/capabilities returns media=cloudmersive and test a fictional JPEG and a short WebM. Remove the key and redeploy to disable uploads. No scanner key belongs in a browser or repository.

The [Cloudmersive file scan endpoint](https://api.cloudmersive.com/docs/virus.asp) receives each file with a generic filename before server decoding. Videos and recordings can include metadata. The web forms disclose the transfer before selection and send X-Media-Scan with value external. WhatsApp downloads are blocked in this mode. Review provider privacy terms, regional processing and quotas before considering real data. A photo and video cost two scans. Transcription adds a separate scan. With automatic video suggestions enabled, the citizen web form sends up to three different stills and one audio track for separate checks before submission. It samples at 15%, 50% and 85% of the clip. Each request counts toward the attachment limit. The original video stays on the device until confirmation. Where compression is needed, only the compressed version is attached. Browsers need compatible decoders for suggestions and compatible encoders to reduce files above 3 MB. The input limit is 40 MB and 60 seconds. Staff and WhatsApp upload limits are unchanged. Monitor usage and storage, especially when storing attachments inline in PostgreSQL. The pilot limits each client to eight attachment requests per minute. Scanner failure or quota exhaustion blocks upload with HTTP 503. Text reporting stays available.

Hosted mode rejects media without a private or explicitly configured managed scanner, even if the local Defender option is set. The hosted Compose file connects the API to a private ClamAV service and waits for its image health check before starting the API. Port 3310 is reachable only within the Compose network. If the scanner stops responding, uploads return 503 and can be retried after recovery.

The scanner has a 4 GiB memory limit and persists signatures in the `signatures` volume. The first start downloads signatures and can take several minutes. Allow memory for the API and web server in addition to the scanner. This configuration needs staging verification and sufficient host capacity before launch. See the [official ClamAV Docker guide](https://docs.clamav.net/manual/Installing/Docker.html) for image and memory requirements. Local cloud development continues to use Defender without this container.

Use a private Supabase bucket named `complaint-media` with a 5 MiB object limit. Configure the API with SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, MEDIA_EMAIL and MEDIA_PASSWORD. Use a dedicated account without a staff role. Restrict storage.objects policies to its authenticated UUID, this bucket and the CITY_ID folder. Keep worker credentials out of browser settings. Omit both media credentials for inline development storage.

New attachments enter media_assets and the jobs queue in the same database transaction. The worker clears pending bytes after upload. The staff API authorizes reads before retrieving private files and checking their digest. Existing inline attachments remain readable. Redaction blocks access immediately and queues deletion of resident objects. Monitor failed media jobs and retry them from the supervisor desk.

Use Node 24. Install locked dependencies with npm ci, run npm run check, npm test, npm run build and npm start. The web server listens on 127.0.0.1:3105 and the API on 4310. Stop other instances before opening the same PGlite directory. The local mode is for synthetic data. The account file and database are private to the machine. Never publish .local or any .env files.

## Speech

For local web transcription run `npm run ai:setup` once, then `npm run speech:setup`. Start the local API with `LOCAL_AI=1` and a private scanner. The API selects local speech recognition when the model is present. The first transcription loads Whisper base and can take longer. A failed local request never retries through Groq. Only one local transcription runs at a time. The Render preview does not run local inference.

On HTTPS or localhost choose Record voice complaint or select an audio file. Recording stops just before 60 seconds. The browser converts microphone audio and local transcription input to mono 16 kHz PCM WAV. The API verifies the active consented description session, checks the file and rejects silence and unsupported formats. Voice input automatically fills the editable description. Turn off automatic text before choosing a file or recording to attach audio alone. Remove the recording to file just the text. The transcription endpoint does not save audio or text to the complaint. An attached recording is stored at final confirmation. WhatsApp transcription continues to use its separate provider flow.

### Cloudflare image checks

Deploy infra/vision-worker.mjs as the janasetu-vision Worker on the janasetu-indore subdomain with the AI binding named AI. Set VISION_SECRET to the same random 32-byte secret on that Worker and the API only. A different deployment must update the Worker URL in apps/api/vision.ts before setting its own secret. Never share credentials with another installation. Remove VISION_SECRET on Render to turn off image analysis while retaining uploads. Keep a scanner configured. Use fictional photos without identifying details.

Citizen checks scan the preview before AI inference. Final upload scans again, so budget two scans per checked submission. Staff comparisons use existing case photos. Check /v1/capabilities for vision=true and use a synthetic photo to verify inference. A capability flag only reports configuration. The free allowance is shared across the Cloudflare account. If either provider is unavailable, continue with text and manual review.

### Groq for the hosted pilot

Set a newly issued GROQ_API_KEY as a private Render environment variable. Redeploy and check POST /v1/capabilities for speech=true and pcm=false. With media disabled, microphone dictation accepts up to 60 seconds of 16 kHz mono PCM in a fixed WAV format. The API verifies the format and rebuilds the WAV for Groq only after consent. JanaSetu does not attach this audio to the report. Review the transcript before submitting. Files and photos still require scanning.

Set GROQ_CATEGORIES=1 to enable optional Qwen category suggestions with the same server credential. Only approved civic keywords leave the API. Local rules run first. The web form carries the suggestion into location review. Unclear results go to General triage unless the resident corrects the category. Set the flag to 0 to disable suggestions. Local model mode takes precedence. No images are sent to Groq.

For optional cloud transcription the API reads GROQ_API_KEY from the backend process or .local/api.env. Use a newly issued credential. The API re-reads the file on each request. Reload the page after setting the key. A blank value disables Groq. Select an audio recording during the description step, opt into transfer, review the returned text and choose Use as description. A failed request leaves text and manual audio submission available. For scanned file uploads the backend sends a generic filename, original audio bytes and model choice. Original media may contain identifying data and metadata. Obtain processor approval before using real citizen recordings. No recordings are sent by default. See [Groq speech documentation](https://console.groq.com/docs/speech-to-text).

## Hosted configuration

Use one web/API deployment and one restricted PostgreSQL login per municipality. Set CITY_ID to a lower-case slug. The schema is city_<slug> and its non-owner login is city_<slug>_app. Never grant cross-city role memberships, superuser, schema ownership, role creation or BYPASSRLS. Isolation uses schema permissions and a runtime-role RLS policy. Staff object checks are enforced by the application within the city. This design does not support arbitrary tenant selection through an HTTP header.

1. Provision PostgreSQL 16 with PostGIS, pgvector and pg_trgm packages. Create the restricted login separately using your identity and secret tooling. Run npm run db:migrate under an independent owner using MIGRATION_URL and CITY_ID. This revokes public schema creation from PUBLIC, so use a dedicated database. Never provide that owner URL to the API. Managed services may require a database administrator to install extensions in advance.
2. Run npm run db:wards -- data/indore-pilot/wards.geojson with the migration environment. Use WGS84 Polygon or MultiPolygon features with id, name, population and category-to-department routes. See tests/wards.geojson for format only. Off-map and ambiguous points are rejected. Use approved real ward data. Restrict changes to authorized operators.
3. Set the runtime DATABASE_URL to the restricted login. Non-loopback PostgreSQL uses certificate verification. Use DB_CA_PATH for a private CA. Set REDIS_URL to a private TLS Redis endpoint. Use a separate Redis keyspace per installation. Limit ingress at your reverse proxy. Overwrite incoming forwarded-for headers at trusted ingress.
4. Configure a confidential OIDC client with the exact redirect PUBLIC_ORIGIN/v1/auth/callback and authorization-code flow. Map janasetu_city, janasetu_role, sub and acr into ID tokens. Set OIDC_MFA_ACR to the provider's policy requiring MFA. Current assignments use the exact named staff slots in packages/contracts/work.ts. Restrict each slot to a single person. Sign-out revokes the JanaSetu session only. Use a trailing-slash-free HTTPS origin. See [OAuth security BCP](https://www.rfc-editor.org/rfc/rfc9700.html) and [PostgreSQL RLS](https://www.postgresql.org/docs/16/ddl-rowsecurity.html).
5. Inject values corresponding to infra/hosted.env.example through a secret manager or a private .env.hosted file. Keep credentials outside image builds. Run docker compose up --build with an HTTPS reverse proxy forwarding to the loopback web port. Container mode requires external PostgreSQL, Redis, TLS termination and OIDC. Verify /v1/health, denied anonymous staff access, MFA and city separation in staging. No hosted instance has been provisioned.

## Channels and jobs

For repair review, apply migration 010 before deploying the server. The supervisor writes private review notes and a separate summary for residents. Keep names, exact coordinates and internal details out of that summary. Tracking links alone provide status and event labels. Only a linked reporting session can read the summary or answer. A resident who previously confirmed can dispute the same repair round, including after closure. The server records the dispute separately, reopens and escalates the case and preserves the original deadline and vote. A withdrawn session cannot vote. Withdrawal or silence alone never resolves a case.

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

### Notification delivery

My reports batches up to 100 private report sessions per request. It refreshes every 15 seconds while open. The staff desk polls the latest 40 events across authorized cases at the same interval without extending idle sessions. Officers only see cases currently assigned to them. Staff alerts show pending cases by deadline and maintain a per-account read timestamp on the device. Supervisors see access requests. Department heads see department activity and cases waiting for dispatch. With browser permission and VAPID configuration, hosted staff receive generic Web Push alerts even with the tab closed. Delivery checks current assignment, active session and department. Sign-out and access revocation cancel future delivery. Messages already with the push provider may still arrive. Local demo alerts require an open tab.

Under My reports, expand Browser alerts on a saved report to opt in or turn off delivery for this device. The service worker shows a generic message and opens My reports. Supported destinations are the configured Google, Mozilla and Apple push origins. An active HTTPS origin or loopback and browser permission are required. The browser push service receives subscription metadata. No complaint text or report links are included in the push message.

Local development generates a signing pair under .local/push-keys.json. Keep it private. Hosted Web Push uses VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT configured on the Render service. Keep the pair stable across deploys. Fresh installations can generate a pair using web-push and store it directly in a secret manager. Missing configuration disables new hosted subscriptions. Treat a rotation as requiring browser resubscription.

The worker skips superseded, read and expired updates. A withdrawn report clears its subscriptions. A 404 or 410 retires an endpoint. Other failures use the existing six-attempt job policy with supervisor retry. Delivery is best effort and can repeat after a crash. Inspect failed jobs from the supervisor desk. The one-minute deadline sweep sends one approaching-deadline event per due date during the final two hours and keeps the existing overdue escalation and 24-hour repair reminders. Sleeping free instances can delay or miss time windows. No WhatsApp sender is required.

## Automatic complaint routing and Gemini

The web form sends autoRoute at the description step. Local rules and approved photo or video labels suggest a category. The location check resolves the actual ward route. A resident can change the category before pressing Submit report, which confirms both location and category. Unclear or conflicting evidence goes to General triage. The legacy numbered chat flow still asks for confirmation.

For local development use Node 24 and put GEMINI_API_KEY in the ignored file .local/gemini.env. Restart npm run api or npm run dev. The shipped placeholder disables the integration until replaced. For the hosted preview set GEMINI_API_KEY in the Render service Environment panel and deploy. Never put the key in the web bundle, committed examples or chat. The key enables both employee help and the optional complaint keyword classifier. GEMINI_MODEL overrides the classifier model and GEMINI_CHAT_MODEL overrides the assistant model. Both default to gemini-3.1-flash-lite.

Local matches run first. If local AI is disabled and a Gemini key is configured, only allowlisted issue words go to Gemini for unresolved descriptions. The classifier rejects unknown categories and confidence below 0.8. Staff help sends the typed question and workflow guide separately. Speech transcription and image analysis use the existing independent services and controls.
