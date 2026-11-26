# Architecture: how the dashboard would connect to EXPA

**Today** the dashboard is a 100% static site (HTML, CSS, JavaScript) on GitHub Pages, with two data sources (`DATA_SOURCE` in `js/config.js`):

- `"demo"`: DEMO DATA generated in the browser.
- `"snapshot"`: real EXPA numbers in `data/expa-snapshot.json`, made by `npm run snapshot` on a laptop. The script calls the same two EXPA APIs
  shown below, using a token typed in by the person running it, and saves **totals only** (per month and for the full term).

```
laptop: npm run snapshot ──(token, typed in, never saved)──▶ EXPA Analytics API + GraphQL API
        └─▶ data/expa-snapshot.json (totals only) ──git push──▶ GitHub Pages ──▶ browser dashboard
```

**For live data**, it would connect to EXPA like this:

```mermaid
flowchart TB
    M["TODAY: demo data, or<br/>EXPA snapshot file (data/expa-snapshot.json)"] -. "DATA_SOURCE = demo / snapshot" .-> U
    U["Browser: dashboard<br/>(no token, no secrets)"] <-->|"GET /api/performance?start&end<br/>returns totals only"| F["Small backend (planned)<br/>one serverless function"]
    U --> V["Funnel, KPIs, oGX vs iCX,<br/>CSV and PDF report"]
    E[("Secret settings on the backend host<br/>EXPA_ACCESS_TOKEN, EXPA_OFFICE_ID")] -. "read on the server only" .-> F
    F <-->|"GET analyze.json<br/>token + office_id + start/end"| A["EXPA Analytics API (REST)<br/>Applied to Completed, per product"]
    F <-->|"POST /graphql: people(registered)<br/>Authorization header"| G["AIESEC GIS GraphQL API<br/>Sign Up (oGX only)"]
    classDef ours fill:#EAF3FE,stroke:#037EF3,color:#101828
    classDef planned fill:#FFFFFF,stroke:#037EF3,stroke-dasharray:5 4,color:#101828
    classDef expa fill:#FFFFFF,stroke:#5D6B82,color:#101828
    classDef secret fill:#FFF8E6,stroke:#B7791F,color:#101828
    class U,V,M ours
    class F planned
    class A,G expa
    class E secret
```

![Architecture diagram](architecture.png)

## Why a small backend is needed for real data

GitHub Pages can only serve files. Anything in those files can be read by anyone (View Source), so the EXPA token **cannot** live there.
A tiny backend (one serverless function on any host) would hold the token and call EXPA for the browser. See [`security.md`](security.md).

## Why two EXPA APIs

| Need | Source | Reason |
|---|---|---|
| Applied, Matched, Accepted, Approved, Realized, Finished, Completed, Open, per product | Analytics REST API (`analyze.json`) | One call returns every phase. The GraphQL schema has date filters for applied to realized, but **none for finished or completed** |
| Sign Up (oGX only) | GraphQL (`people`, filter `registered`) | Not in the Analytics response |

Details, the exact GraphQL query and what is still unverified: [`integration.md`](integration.md).

## The snapshot contract (already built)

The frontend is already prepared for real data. Demo data and the future backend use the same shape, checked in the browser by `validateSnapshot`:

```
{ meta: { entityId, entityName, start, end, mode: "demo" | "live", generatedAt, sources[], warnings[] },
  ogx:  { open: Metric, phases: { SU, APP, ACH, ACC, APD, RE, FI, CO } },
  icx:  { open: Metric, phases: { SU (not_applicable), APP, ..., CO } } }

Metric = { value: number | null, state: "ok" | "partial" | "unavailable" | "error" | "not_applicable", byProduct? }
```

`value: null` always means "no data". A real zero is `value: 0, state: "ok"`. So switching from demo to real data means:
build the backend, then set `DATA_SOURCE = "api"` in `js/config.js`. The snapshot uses the same shape too. The interface does not change.

## Status

| Part | Status |
|---|---|
| Dashboard, demo data, filters, exports | Built and tested |
| EXPA snapshot script + snapshot mode | Built; tested against a local fake EXPA server that serves the guides' `sample-response.json`. **Not yet run against real EXPA** |
| Snapshot format + validation for real data | Built and tested |
| Backend that holds the token and calls EXPA | **Planned, not built** (design above) |
| Analytics response format | Checked against the guides' `sample-response.json` |
| GraphQL Sign Up query | Validated against the guides' schema, never run on the real server |
