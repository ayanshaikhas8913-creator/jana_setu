# Indore staff access and dispatch

## What the public records establish

[IMC's overview](https://imcindore.mp.gov.in/about) describes an elected mayor and councillors across 85 wards and 22 zones. Its [Mayor-in-Council list](https://www.imcindore.mp.gov.in/mic-members) identifies political portfolios. Its [officer directory](https://www.imcindore.mp.gov.in/contact) lists the Commissioner's office, allocated departments, department heads and field offices. Several functions can share a portfolio or officer. These pages do not establish who dispatches each individual complaint. Confirm the current zone, asset owner, duty roster and delegation orders with IMC before any official use.

The [Government of India e-governance case study, page 86](https://nceg.gov.in/assets/pdf/Excellence-Booklet-25th-NCeG.pdf#page=86) describes Indore 311 routing by location and complaint type, ward and zone assignment, and senior monitoring. A [waste-management case study, page 3](https://gmidev.org/web/sites/default/files/2025-06/Indore_Case_Study_1.pdf#page=3) describes escalation of unresolved sanitation complaints to senior officers and potentially the Commissioner. Confirm service-specific deadlines and the current escalation order before adopting them. JanaSetu currently requires a head to assign the field officer and flags overdue cases for supervisor review. It has no municipal escalation connection.

JanaSetu is a demonstration in Sirpur, Chandan Nagar and Kalani Nagar. The same ten category mappings are configured in each pilot ward. These are service queues. Head appointments are local to the pilot and convey no government authority.

| Report category | App queue | Suggested scope and ownership check |
|---|---|---|
| Roads | Public Works | Potholes and pavement on municipal roads. Verify other road owners. |
| Water supply | Water supply | Municipal supply leaks and low pressure |
| Sewerage | Sewerage | Sewer blockages and drainage overflow. Check stormwater assets. |
| Sanitation | Sanitation | Missed collection, dumping, sweeping and solid waste |
| Parks | Parks | Garden maintenance. Refer regulated tree work for authorization. |
| Streetlights | Streetlights | Municipal lamps and fittings. Check the asset register. |
| Public buildings | Public buildings | Municipal facility maintenance. Confirm the building custodian. |
| Traffic | Traffic | Road signage and transport infrastructure. Refer enforcement to traffic police. |
| Electricity | Electricity | Check utility ownership. Refer distribution faults to the supplier. |
| Other | General triage | Identify jurisdiction before routing |

External referrals require manual coordination. The app does not send these cases to outside agencies.

## Pilot rollout

1. A trusted project administrator provisions a verified Supervisor through [Supabase staff setup](operations.md#staff-access-with-supabase). Confirm access with MFA before retiring any previous credentials. Keep Supervisor and Dispatcher privileges out of self-service registration.
2. Each employee opens /desk, signs in with a verified @indoreinstitute.com Google account, completes authenticator setup and requests a role and department. Pending users cannot see cases. Viewers receive synthetic samples only.
3. The Supervisor opens Staff access, verifies the identity and assignment against a separate staff register and approves or rejects the request. Decisions terminate applicant sessions. Sign in again. Rejected users can reapply.
4. Check Department coverage. Approve one Head and at least one available Officer for each active queue. Use separate accounts. A vacancy blocks new assignments there. Revoke the outgoing head before approving a replacement. Reassign active jobs before revoking officers where possible. Revocation disables access and leaves job history intact.
5. The Dispatcher corrects misrouted registered cases with a reason. The Head sees the department queue, checks capacity, selects an officer and assigns work. Handovers require a reason. Only the assigned officer starts work and submits proof. Supervisors review proof and extensions. Residents can confirm repairs.
6. Test with synthetic records first. Check that another department cannot assign the job and the previous officer loses access on handover. Local passcode and legacy OIDC demos retain dispatcher assignment for unstaffed departments.

## Account recovery and staff help

To create or replace a JanaSetu password, use Continue with Google, enter the authenticator code and choose Verify and set staff password. The staff desk checks approval before showing setup. Generate a random 24-character password on the device and save it in a password manager before confirming. Alternatively, use a unique passphrase of at least 16 characters and at most 72 bytes. Passwords go directly to Supabase Auth. After saving, JanaSetu requests revocation of this account's outstanding desk sessions and signs out of Supabase. Sign in again with the staff email, password and authenticator. Google sign-in remains available. Pending applicants should use Google to check approval.

Forgot password sends a reset link for a working staff password mailbox. Allow the exact HTTPS /desk callback, configure Supabase email delivery, open the link in the requesting browser and complete any enrolled authenticator challenge. Recover a Google account password through Google. Placeholder .invalid mailboxes cannot receive links.

Set GEMINI_API_KEY as a private Render environment variable and redeploy. GEMINI_CHAT_MODEL is optional. Verify the provider's terms and data handling before enabling real employee use. The assistant sends the typed question and a short guide, without attaching case records or chat history. Contact-pattern checks are incomplete. Never enter personal data, evidence or credentials. The assistant has no dispatch or approval tools. Without a key or during an outage the app shows built-in workflow guidance.
