# Indore pilot · Madhya Pradesh

Ten wards for offline testing. No complaints have been filed. No staff IDs represent real people.

| Ward | Display name | Historical population | Example latitude, longitude |
|---|---|---:|---|
| 1 | Sirpur | 29,560 | 22.705574, 75.812219 |
| 2 | Chandan Nagar | 28,559 | 22.708155, 75.823367 |
| 3 | Kalani Nagar | 28,963 | 22.718879, 75.817593 |

Wards 4–10 are Sukhdev Nagar, Raj Nagar, Malharganj, Janta Colony, Juna Risala, Vrindavan, Banganga, respectively. A zero population in these records marks missing data. Do not interpret it as a census count. Each feature includes a representative map point for approximate display when no public cluster is available.

## Public records

- [Bharatlas GeoJSON](https://bharatlas.com/view/wards_indore) from [OpenCity](https://data.opencity.in/dataset/indore-wards-map), 2024 boundaries, CC0 per Bharatlas. Selected by sourcewardcode. Original geometry, LGD codes and original spellings retained. Display names use common spellings. Check against [IMC ward directory](https://imcindore.mp.gov.in/councillors) before field use.
- [IJISAE, Table 4](https://ijisae.org/index.php/IJISAE/article/download/7822/6840/13256) attributes counts to Census 2011. Joined by number only. Boundaries may differ. Use for testing only, never for allocation or current population claims.
- [IMC departments](https://imcindore.mp.gov.in/about) and [zonal directory](https://www.imcindore.mp.gov.in/hod) are reference documents. The app uses its own queues. Public Works, Water supply and Sewerage broadly correspond to IMC public works and water/drainage functions. All routing assignments are simulated. No official staff contacts are included.

## Local use

With a migrated, isolated PostGIS test tenant and CITY_ID and MIGRATION_URL configured, run from the repository root

    npm run db:wards -- data/indore-pilot/wards.geojson

The importer upserts these ten IDs and replaces their routes. It leaves other wards intact. Use manual coordinates from demo.json. The lab imports these wards on npm run lab:up. The embedded demo uses ward names without geofencing.

The JSON file is a manual test fixture. It does not provision accounts, file reports or change policy. Its fictional staffing, escalation path, deadlines and extension rules are for testing only. The two JPEGs illustrate TEST-1 for upload tests. They are synthetic diagrams without GPS or proof of actual repair.

## Verification exercises

1. File TEST-1 and assign a test officer. Submit the after image for supervisor review. Check that the image alone cannot close the case.
2. After review, answer No and verify reopening. Repeat with no reply and verify the case stays open.
3. Request a 24-hour extension. Verify independent approval and preservation of the original deadline in history.
4. For a simulated prior weak closure, repeat TEST-1 after 30 days. Check exclusion of the prior team and escalation if no alternate is available. Keep automatic closure on silence disabled.
