# Requirements audit

Source: the "Web Development | Technical Task" slide (IID Staff Application 26.2).
Status: ✅ done · 🟡 done with DEMO DATA · 📐 designed, not built · ⬜ your action.

## Task requirements

| # | Requirement | Status | Evidence and notes |
|---|---|---|---|
| 1 | Load performance numbers from your LC via GraphQL data (oGX & iCX) | 🟡 | `npm run snapshot` loads LC numbers from EXPA: Sign Up via the GraphQL `people` query (validated against the guides' schema), Applied to Completed via the Analytics API (the GraphQL schema has no date filter for Finished/Completed). Tested against a fake server with the guides' sample response; **not yet run against real EXPA**. Live (auto-updating) data needs a backend: designed in `docs/architecture.md` |
| 2 | Shows counts per phase (SU–CO) | ✅ | All 8 phases (SU for oGX only; for iCX it is "N/A", not zero), product breakdown, and an oGX vs iCX comparison chart |
| 3 | Shows the conversion rate | ✅ | Step-by-step and overall rates. Defined as ratios of period counts, not cohorts (stated in the UI, CSV and PDF) |
| 4 | Is live on a public link | ⬜ | GitHub Pages (static site). Add the link to the README |
| 5 | Usable time period filters (start–end) | ✅ | Start/end dates, quick ranges (full term, term to date, last 90/30 days), validation, reset, stale-data protection |
| 6 | Button to export the data as a report | ✅ | CSV + print-ready report (Save as PDF). Disabled while loading, on error, or when the dates changed |

## Submission items

| Item | Status | Where |
|---|---|---|
| Live link and GitHub repo | ⬜ | README (add your GitHub Pages link) |
| README: how to run, how a future team can update it | ✅ | `README.md` |
| Diagram of how it would connect to EXPA | ✅ | `docs/architecture.md` + `docs/architecture.png` |
| How the EXPA API key would be kept secret | ✅ | `docs/security.md` (plan) and README |
| The performance data report | 🟡 | `docs/sample-report.pdf` and `docs/sample-report.csv` (from DEMO DATA, labelled as such) |
| Two things that went wrong, and how you handled them | ✅ | README + `docs/development-log.md` |

## Testing
- 26 automated tests (`npm test`): calculations, date validation and presets, demo data, EXPA parsing, monthly snapshot sums, export guard, CSV/PDF report content, HTML escaping.
- Snapshot script run end-to-end against a local fake EXPA server (guides' `sample-response.json`): wrong token stops it with no file written; output has no token and no sub-office data; token input is hidden.
- Snapshot mode checked in Chrome: badge, full-term and monthly sums, warnings, CSV, missing-file error.
- Browser check in Chrome: every state (loading, error, partial, empty), oGX/iCX switching, filters, CSV download and PDF report,
  and the layout at 1440 / 820 / 390 px with no horizontal overflow.
- The page runs under its Content-Security-Policy without violations.

## Not done (and why)
- **No live (auto-updating) EXPA data**: needs a small backend to keep the token secret (a static site can't). Designed in `docs/security.md`. Real data is available as a snapshot instead.
- **No login**: needed before real data is shown (Login with AIESEC, OAuth 2.0).
- **No trend (line) chart**: the Analytics API returns period totals, not a time series. It would need one request per month.
- **No cohort-based conversion**: needs per-application tracking.
