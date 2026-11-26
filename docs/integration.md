# EXPA integration notes

Everything here comes from the Developer Guides (the five slide decks, `gis-api schema.gql`, `sample-response.json`) and from one
real request I inspected in EXPA v4 (DevTools). Anything I could not confirm is listed under "Unverified".

## 1. Analytics API (REST)

- `GET https://analytics.api.aiesec.org/v2/applications/analyze.json`
- Parameters seen in a real EXPA request: `access_token`, `performance_v3[office_id]`, `start_date`, `end_date` (YYYY-MM-DD).
- Response keys follow `<o|i>_<stage>_<productId>` (for example `o_applied_9`), each with `doc_count` and `applicants.value`, plus `open_ogx` / `open_icx`.
  `o` = outgoing (oGX), `i` = incoming (iCX). Stages: applied, matched, an_accepted, approved, realized, finished, completed. Products used: 7 (GV), 8 (GTa), 9 (GTe).

## 2. GraphQL API (Sign Up)

- Endpoint: `https://gis-api.aiesec.org/graphql` (seen in the guides and in EXPA's own requests). Token goes in the `Authorization` header.
- Query I would use for Sign Up (in the planned backend, see `architecture.md`):

```graphql
query SignUps($filters: PeopleFilter) {
  people(filters: $filters, pagination: { page: 1, per_page: 1 }) {
    paging { total_items }
  }
}
```

Variables: `{ "filters": { "home_committee": [2871], "registered": { "from": "<start>T00:00:00.000Z", "to": "<end>T23:59:59.999Z" } } }`

### What I checked in the schema (`gis-api schema.gql`)

- The query above **validates against the schema** (I checked it with graphql-js; a deliberately wrong query was rejected, so the check is meaningful).
- The guides' `sample-response.json` matches the key pattern above, and the dashboard's demo data uses the same phases and product IDs.
- `PersonList` has `paging { total_items }`, so a count needs no personal data. `per_page: 1` keeps the response tiny.
- `PeopleFilter` has `registered: DateInput` and `home_committee: [Int]`. `DateInput` has `from`, `to`, `start_date`, `end_date`.
- `ApplicationFilter` (used by `allOpportunityApplication`) has `created_at`, `date_matched`, `date_an_signed`, `date_approved`, `date_realized`,
  `date_remote_realized`, `person_home_lc` and `opportunity_home_lc`, but **no `date_finished` and no `date_completed`**.
  This is why Finished and Completed cannot come from GraphQL by date, and why the Analytics API is needed.
- `GoalType` lists `sign_ups, applicants, accepted, approved, realized, finished, completed`. That is the goal-setting
  (targets) vocabulary, which is probably where "SU to CO" in the task comes from. It describes targets, not actual performance.

## 3. How the two sources work together

The planned backend would call both in parallel. If GraphQL fails, the other phases would still load and Sign Up is shown as an error (not as zero) with a warning.
If the Analytics API fails, the whole request would fail with a clear error code (for example `TOKEN_REJECTED`).

## 4. Dates and conversion rates

- The selected start and end dates are sent to the APIs as the reporting period. Counts are therefore **events inside the period**.
- A conversion rate = (count of the next phase) / (count of the previous phase) × 100, using those period counts.
  That is **a ratio of period-based counts, not a cohort conversion**. A cohort conversion would follow the same applications through the funnel.
  Ratios can exceed 100% and are not capped.
- A rate is not computed when either side is unavailable, or when the previous count is 0 ("n/a (no base)").

## 5. Unverified (needs a real token)

| Item | Why it matters |
|---|---|
| Real v4 response of `analyze.json` matches `sample-response.json` | The parser assumes those key names. Missing keys show as unavailable, not as zero |
| Which date each phase uses in Analytics (for example creation date vs. matched date) | Determines what "in the period" means |
| `home_committee` + `registered` = EXPA's definition of Sign Up | I inferred this from field names only |
| `DateInput` should use `from`/`to` (not `start_date`/`end_date`), and the DateTime format | Not documented in the schema |
| Whether the account's permissions allow the `people` count for office 2871 | Access rules are outside the schema |
| Product IDs 7/8/9 cover everything shown in EXPA's Performance page | Older product IDs are ignored on purpose |

### How to verify (once you have a token)

1. Run the Sign Up query in a GraphQL client against the staging or production API with your token, and compare `total_items` to the Sign Up number EXPA shows.
2. Call `analyze.json` for the same period and compare the totals with EXPA's Performance page for BINUS (the numbers must match).
3. If a definition differs, adjust the query or the parsing in the backend before switching `DATA_SOURCE` to `"api"`. For the snapshot, adjust `js/expa.js` and take a new snapshot.
