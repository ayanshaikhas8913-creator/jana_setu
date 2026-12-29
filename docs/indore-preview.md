# Indore staff preview

## Demo cases

Run `node --env-file=.local/cloud.env --import tsx apps/api/seed-preview.ts --indore-preview` only against the Indore preview. The script inserts 15 synthetic cases in one transaction and skips existing case numbers. Reports have a [Demo] prefix and a synthetic consent marker. The public totals include them. My reports remains specific to each browser.

## Google setup

1. Create a web OAuth client in Google Cloud. Register the Supabase project's Auth callback URL as its authorized redirect URI.
2. In Supabase Authentication, enable Google and save the client ID and secret there. Keep secrets out of the app and repository.
3. Add `https://janasetu-preview.onrender.com/desk` to the project's allowed redirect URLs. Make sure the OAuth client allows the intended institute users.
4. Verify a new @indoreinstitute.com Google account completes MFA and sees the [staff request form](staff-hierarchy.md). Approve a Viewer and sign back in to see sample cases. Check that a personal Gmail account cannot enter.

The API checks the verified Google identity. New institute viewers cannot access operational case details, attachments, alerts or staff actions. Existing administrator-assigned operational roles and MFA still apply. See [staff provisioning](operations.md#staff-access-with-supabase).
