# EOI Pool — local validation

The separate `analise/eoi.html` page uses only the government's public masked EOI count. It does not alter Home invitation facts, IAS, streaks or LATEST scores.

## Archived coverage

- National visa/status controls and occupation stocks: 24 snapshots, December 2024 to November 2026.
- Occupation by points and occupation by nominated state: all 24 monthly snapshots, December 2024 to November 2026, across 189, 190, 491 state nominated and 491 family sponsored. Earlier breakdowns were collected from the official masked source on 4 December 2026.
- Independent state/visa/status controls: all 24 snapshots. KPI totals are read from those controls, never calculated by adding suppressed occupation cells.
- Latest official reporting label: 30 November 2026. Effective coverage ends 24 November 2026, per the government notice announcing the final update on 2 December 2026.

## Data contract

An observation is a distinct EOI count under one snapshot and dimension combination. It is not a person, grant or event in an invitation round. Nominated State means the state wished for nomination, not residence. No onshore/offshore, WA stream, invitation date or round identifier is exposed in this source.

Point and state distributions are separate marginals. The page disables Points and Points history with a state filter, rather than inventing a joint distribution. State detail applies only to 190 and state-nominated 491. All histories cover 24 snapshots, preserving missing and suppressed values.

Changes follows the selected occupation across monthly snapshots. Top changes ranks every comparable occupation matching the filters/search, with internal scrolling and no top-12 limit. Visas and Visa history compare separate visa stocks, never a combined total. State history compares indicated states without summing their potentially overlapping slices. Points history is a month-by-score stock matrix, not a time series of invitation cut-offs.

Status mix shows five status bars stacked by recorded points for the selected occupation, visa and snapshot. It uses the published occupation/status/score cross-tab, not a join of separate marginals. All five statuses are shown; the Status filter continues to control the list and KPIs. Exact score cells alone contribute height. Suppressed cells retain `<20` in the table and have no estimated height; no residual is allocated back to a suppressed score. Bar labels are independent published status totals and can exceed the known stack. The source glossary warns that Invited/Lodged scores may differ from invitation-time scores. State-filtered score stacks are unavailable in the archive and are not fabricated. This view is not a conversion funnel, grant volume or invitation flow.

`<20` is preserved. Missing is not zero. Change calculations require two exact values in the same context; suppression and missing values have no delta. History is a stock series, not a count of new invitations. Do not sum snapshots or overlapping state/visa slices. ANY is not a national total.

Published ANZSCO codes remain source identifiers. The captured glossary does not explicitly name the edition; no cross-version join to Home facts has been performed.

## Storage and checks

Original masked exports are retained as `full-*.json`, each with row count and dimensions. Browser files are partitioned by snapshot/visa/view and by occupation for detailed histories, loaded only on demand. `analise/eoi-data/provenance.json` records source checksums, duplicate-key checks, independent national/state-control reconciliation and score distribution reconciliation within published suppression bounds.

Official source: https://api.dynamic.reports.employment.gov.au/anonap/extensions/hSKLS02_SkillSelect_EOI_Data/hSKLS02_SkillSelect_EOI_Data.html

Collection: `scripts/validar_eoi_oficial.py --full` (resumes existing archived partitions).

Browser packaging: `scripts/build_eoi_pool.py`.

No Git commit or publication is part of this validation step.
