# Local integration lab

Use fictional reports only. This setup exercises the hosted code path on one computer. It uses its own database and generated accounts. Stop the regular demo first to release ports 3000 and 4310.

## Start

Use Node 24, OpenSSL 3 and Docker with Compose v2 and Linux containers. On Windows the initializer can use OpenSSL from Git for Windows. Run from the project root.

```sh
npm ci
npm run lab:up
npm run lab:start
```

The first run downloads container images and antivirus signatures. The initializer saves credentials and a 90-day self-signed localhost certificate under the ignored directory `.local/lab`. Keep this directory private and intact across restarts. The migration account is separate from the API account.

If startup fails, run `npm run lab:check` after the services finish booting. For details run `docker compose --env-file .local/lab/services.env -f infra/local.yaml logs --tail 30`. Keep logs private.

## Verify the workflow

1. Open [the HTTPS lab](https://127.0.0.1:3000). The development certificate is self-signed. Verify the local certificate before using it on ports 3000 and 8443. Do not disable TLS checks globally.
2. Report a pothole. Enter `22.705574,75.812219` or open the optional street map and select a point near its center. This point falls in Sirpur, one of the three [Indore pilot wards](../data/indore-pilot/README.md). Existing labs retain previously imported wards. OpenStreetMap receives requests for the visible area when the map opens. Manual input works offline.
3. Attach a synthetic photograph. The lab requires a clean ClamAV response before decoding uploaded media. The lightweight demo skips scanning unless `CLAMD_URL` is configured. Keep the scanner on a trusted private network.
4. Open the staff desk. Use an account from `.local/lab/accounts.json` and enroll an authenticator at first sign-in. Verify a fresh login requires an OTP and that each role sees only its permitted actions. The local realm uses a required OTP step. Its default ACR value alone does not prove MFA. Do not reuse this realm in production.
5. Assign the case, submit evidence as the field officer, approve as supervisor and confirm the outcome as the resident. Check that a disputed repair reopens.

Stop the app with Ctrl+C, then run `npm run lab:down`. Named volumes persist. No WhatsApp or speech credentials are required for this exercise.
