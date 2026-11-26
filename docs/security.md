# How I would keep the EXPA API key secret

## Today
**There is no EXPA token anywhere** in the site or the repo.
- With DEMO DATA, nothing private exists at all.
- With an EXPA snapshot, the token is only typed into `scripts/fetch-expa-snapshot.mjs` on the laptop of the person running it.
  The input is hidden, the token is never written to disk, and the script refuses to save if the token appears in the output.
  The snapshot file contains totals only (per phase, product and month): no personal records, no other offices' data.
- The snapshot numbers are still **LC performance data on a public site**: get permission from the LC before publishing them.

## The risk with real data
An EXPA access token gives read access to real member and EP data, with the same rights as its owner.
Code that runs in the browser can be read by anyone (View Source / DevTools), so **a token in frontend code is a published token**.
That is also true for GitHub Pages: every file in the repo is public.

## My plan for real data
1. **A small backend holds the token.** One serverless function (on any host that supports them) stores the token as a
   *secret environment variable*: a setting on the host, outside the code, so it never enters the repository.
2. **The browser only talks to that backend**, never to EXPA. It sends just a start and end date (`/api/performance?start=…&end=…`).
   The frontend is already built for this (`js/dataService.js`, `DATA_SOURCE = "api"`).
3. **The office ID is fixed on the backend**, so nobody can use it to ask for another LC's data.
4. **Only totals go back to the browser.** The backend keeps only the numbers the dashboard needs (counts per phase and product)
   and drops everything else. For Sign Up it asks GraphQL for a count only (`per_page: 1`, `paging.total_items`), never personal records.
5. **Validate the input** (real dates, start ≤ end, at most 400 days) and **return generic errors** (for example `TOKEN_REJECTED`),
   never raw EXPA errors or the token.
6. **Add a login before showing real data.** "Login with AIESEC" (OAuth 2.0, from the Developer Guides) so only members can see the numbers.
7. **Use an approved developer application + refresh token.** Temporary tokens expire after about 2 hours, so a long-running dashboard
   needs a token from an approved developer application (AIVP IM approval) and the refresh-token flow.
8. **Test on staging first** (`staging-jruby.aiesec.org/graphql`), as the Developer Guides recommend.

## What is already in place
- `.gitignore` blocks `.env` files, so a local token can't be committed by accident.
- A Content-Security-Policy (in `index.html`) only allows scripts, styles and requests from the site itself.
  The page loads **no third-party scripts**, so there is no CDN supply-chain risk.
- All dynamic text is escaped before it is shown (protection against injected HTML), and CSV cells are protected against spreadsheet formula injection.

## If a token is ever exposed
Treat it as compromised: invalidate it on the developer application page (or log out of EXPA if it was a temporary token) and create a new one.
Never paste a request URL that contains `access_token=` into chats, issues or commits; replace the value with `<TOKEN>` first.
