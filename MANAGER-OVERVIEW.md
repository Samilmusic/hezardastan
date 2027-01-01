# Manager command center («نمای کلی» for the admin)

Read-only. It only reads data the portal has already loaded and never writes, sends messages or calls external services.
The buttons only navigate, open a record, copy text to the clipboard or print.

| File | Role |
|---|---|
| `dist/academy-analytics.js` | Pure calculation core (UMD, no DOM). `AcademyAnalytics.compute(input, {today, minutesFor})` |
| `dist/portal-insights.js` | Command center UI; falls back to the previous dashboard on error and for every non-admin role |
| `dist/portal-brand.css` | `.cc-*` styles + print rules for the monthly report |
| `tests/academy-analytics.test.cjs` | Rules on small synthetic academies |
| `tests/command-center.e2e.mjs` | Browser test against the synthetic academy in `tests/portal-mock.mjs` (desktop, phone, drill-downs, secretary role, no writes) |

## Calculation rules
- **Planned tuition** = actual dates of each published `monthly_tuition` row × (price − discount) − Notex credit. Nothing is assumed: no default 4 sessions and no default price. Rows without dates or a price are excluded and listed under «کیفیت داده». Unpublished rows are counted as drafts, not revenue.
- **Collected** = approved receipts (each slot counted once, at the receipt's real amount, so partial payments are counted as paid; duplicates are flagged) + slots marked paid by hand and not covered by a receipt + approved `payments` (not opening debt). **Outstanding tuition and expected registrations are never counted as cash.**
- **Overdue** = unpaid slots dated today or earlier. **Upcoming** = later unpaid slots in the month.
- The 60/40 split is applied to collected money only. **Cash result** = 40% − expenses recorded in that academy month. The end-of-month figure and next month's figure are labelled as forecasts and list their assumptions (previous month's collection and renewal rates, no new registrations).
- **Archived learners** keep their history. Recent archives with a reason are shown as confirmed withdrawals.
- **Missing renewal** is raised only when the new month is ready (at least half of last month's classes already have a row). It is shown as «قطعی نیست» (not confirmed), never as a loss.
- **Teacher for a month**: payment instructor (`monthly-manual:<id>`) → most frequent instructor in that month's sessions → current teacher.
- **Days** use Asia/Tehran. Months use the `academy_months` ranges, so fifth-week sessions are counted.
- **Unique learners** (by `profile_id`) are counted separately from classes.

## Charts (first screen)
- **Tuition trend**: running total by day of month, this month (burgundy, up to today) against last month (blue), paid or planned. It uses session dates because payment dates are not recorded. Hover shows both values, and there is a table view.
- **Collection progress**: ring of collected / overdue / upcoming, plus bars for month elapsed, share collected and attendance recorded.
- **Month comparison** and **subject tuition**: paired bars. Paid tuition, the academy share and held sessions are compared **up to the same day** of both months.
- Colours were checked with the dataviz palette validator (`#8a2a40` / `#2a6fb0` pass every check on white). Animations play on first paint only and are off under `prefers-reduced-motion`.

## Not supported by the current data
Refunds (no table), the exact time a payment marked by hand was received, teacher availability hours and room capacity. Payroll is empty, so teacher liabilities equal earned share.

## Theme
`dist/portal-theme.css` is generated: `node scripts/build-portal-theme.mjs` (use `--check` in CI). Do not edit it by hand.
