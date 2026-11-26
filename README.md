# AIESEC Performance Dashboard 📊

Hi! I'm **Agatha** (Vanessa Agatha Alvina), a Computer Science student at BINUS and a member of **AIESEC in BINUS**.
This is my technical task for the **IID Web Development Staff Application 26.2**.

🔗 **Live demo:** [add your live link here]
📁 **Repo:** https://github.com/Vanessaagatha/IID-Task-Dashboard

![Dashboard on desktop](docs/screenshots/desktop.png)

---

## Why I built it this way

In AIESEC, we keep asking the same two questions: *how are we doing this term?* and *where are we losing people in the funnel?*
The answers are in EXPA, but you have to click around a lot to get them.

So I wanted one page that answers both at a glance: the oGX and iCX funnel from Sign Up to Completed, the conversion between each step,
and a report you can export and share with your team. Nothing fancy, just the numbers that matter, shown clearly.

I'm still learning, so I kept it simple on purpose: plain HTML, CSS and JavaScript, no frameworks, no server.
It's a fully static site on GitHub Pages. That way I can explain every line, and whoever takes this over next doesn't need to learn a framework first.

---

## What it can do

- **See the whole funnel.** Sign Up → Applied → Matched → Accepted → Approved → Realized → Finished → Completed, with the conversion rate between every step.
- **Switch between oGX and iCX**, or compare them side by side on the same scale.
- **Pick a time period.** Choose a start and end date, or use a quick range (full LC term, term to date, last 90 / 30 days).
- **Export a report.** Download a CSV for spreadsheets, or open a print-ready report and save it as PDF. Example: [`docs/sample-report.pdf`](docs/sample-report.pdf).
- **Look at the product breakdown** (GV, GTa, GTe) per phase.
- **Use it on your phone.** The layout adapts to desktop, tablet and mobile.

It also tries hard not to mislead you:

- If data is still loading, failed, or doesn't match the dates you picked, the export buttons turn off, so you can't export outdated numbers.
- A missing number shows as "—", never as 0. "N/A" means it doesn't apply (iCX has no Sign Up). A 0 is a real zero.

<img src="docs/screenshots/mobile.png" alt="Dashboard on mobile" width="260">

---

## Honest status (please read this first 🙏)

I'd rather be honest than impressive, so here's where things really stand:

- **The live demo uses DEMO DATA.** The numbers are made up so I could build and test the interface. They are *not* real BINUS results,
  and there's a "DEMO DATA" badge on the page so no one gets confused.
- **Real EXPA data comes in as a snapshot, not live.** A static site can't hide a token (see the security section below), so I wrote a small
  script that I run on my own laptop: it fetches the numbers from EXPA with my token and saves **only the totals** to `data/expa-snapshot.json`.
  The token never goes into the repo. The badge on the page says which data you're looking at (DEMO DATA, or EXPA DATA with the fetch date).
- **The plan uses two APIs:** Sign Up from the **GraphQL API** (`people` query), and Applied to Completed from the **Analytics API**,
  because the GraphQL schema in the guides has no date filter for Finished and Completed. My GraphQL query passes validation against
  the schema from the guides, but it has never been run on the real server.
- **Conversion rates compare counts within the period**, not the same group of people. Someone realized this month may have applied
  last month, so a rate can sometimes be above 100%. The dashboard and the reports both say this.
- **No trend line chart (yet).** The Analytics API gives totals for a period, not a timeline. I didn't want to draw a fake one.

The full requirement-by-requirement check is in [`docs/requirements-audit.md`](docs/requirements-audit.md).

---

## How to run it

You only need a browser. Node.js 18+ is only needed to run the tests.

1. Clone the repo:
   ```bash
   git clone https://github.com/Vanessaagatha/IID-Task-Dashboard.git
   cd IID-Task-Dashboard
   ```
2. Start a local server in the folder. The easiest way is VS Code's **Live Server** extension (right-click `index.html` → *Open with Live Server*).
   You can also run `python3 -m http.server 8000` and open http://localhost:8000.
   > Don't just double-click `index.html`. Browsers block JavaScript modules on `file://`, so the page will stay empty.
3. Run the tests: `npm test`
4. Want to see the other screens? Add `?demo=error` or `?demo=partial` to the URL.

### Putting it online (GitHub Pages)

1. In the repo on GitHub, go to **Settings → Pages**.
2. Under *Build and deployment*, choose **Deploy from a branch**, then branch **`main`** and folder **`/ (root)`**. Click **Save**.
3. Wait a minute or two. Your link will be `https://vanessaagatha.github.io/IID-Task-Dashboard/`.

Every push to `main` updates the site automatically.

---

## How it would connect to EXPA

![Architecture diagram](docs/architecture.png)

Right now everything runs in the browser with demo data. For real data, the browser still wouldn't talk to EXPA directly.
It would ask a **small backend** (one serverless function) for the numbers. That backend would call the EXPA Analytics API and the GraphQL API,
clean up the response, and send back only the totals the dashboard needs.
More details: [`docs/architecture.md`](docs/architecture.md) and [`docs/integration.md`](docs/integration.md).

## How I would keep the EXPA API key secret

This is the part I care about most, because a token gives access to real member and EP data.

The important thing I learned: **a token can never go in frontend code**, and that includes GitHub Pages, because every file there is public
and anyone can open View Source. So there is no token anywhere in this project:

- **Today (snapshot):** the token is only typed into the script on my own laptop. It's hidden while typing, never written to a file,
  and the script checks that the token is not in the output before saving. The snapshot holds totals only: no personal data, no other offices.

For live data later, my plan is:

- **Keep the token on a small backend**, stored as a secret environment variable on the host, never in the code or the repo.
- **The browser only talks to that backend.** It sends just a start and end date, and the response never contains the token.
- **Send back totals only.** For Sign Up, ask GraphQL for a count, never personal records. Drop other offices' data.
- **Lock the office ID on the backend**, so no one can use the dashboard to request another LC's data.
- **Add "Login with AIESEC"** (OAuth, from the Developer Guides) so only members can see real numbers.
- **Use an approved developer application with a refresh token**, because temporary tokens expire after about 2 hours.

Already in place today: `.env` files are blocked by `.gitignore`, the page has a Content-Security-Policy, and it loads no third-party scripts.
Full notes: [`docs/security.md`](docs/security.md).

---

## For the next team: how to update it

I tried to keep everything you'd want to change in one or two places:

- **Another LC, or a new term?** Edit `js/config.js` (entity ID, name, default dates), then take a new snapshot.
- **New phase or product?** Update `PHASES` / `PRODUCTS` in `js/config.js` (and the demo numbers in `js/mockData.js`).
- **Different demo numbers?** They're in `js/mockData.js`.
- **Colors or spacing?** They're all variables at the top of `css/style.css`.
- **Calculations?** They're in `js/model.js`. Please update the tests in `tests/` too.
- **The report?** It's in `js/report.js`.

Please run `npm test` before every push. 🙂

### Using real EXPA data (snapshot)

> ⚠️ The repo and the site are public. Ask your LC (VP IM / LCP) before publishing real performance numbers.
> **Never paste your token into chats, files or commits.**

1. **Install Node.js 18+** (nodejs.org, the LTS version) if you don't have it. Check with `node --version`.
2. **Get a token.** Log in to EXPA in Chrome → `Ctrl + Shift + I` → *Application* → *Local Storage* → `https://expa.aiesec.org` → copy the value of `aiesec_token`.
   (This quick token from the Developer Guides expires after about 2 hours, which is enough for one snapshot.)
3. **Run the script** in the project folder:
   ```bash
   npm run snapshot
   ```
   Paste the token when asked (it stays hidden) and press Enter. It fetches the full term and every month, then saves `data/expa-snapshot.json`.
4. **Compare** the totals the script prints with EXPA → Analytics → Performance for the same period. They should match.
5. **Switch the dashboard** to the snapshot: in `js/config.js`, change `DATA_SOURCE = "demo"` to `DATA_SOURCE = "snapshot"`.
6. **Check it locally** (Live Server), then commit and push:
   ```bash
   git add data/expa-snapshot.json js/config.js
   git commit -m "data: EXPA snapshot"
   git push
   ```
To update the numbers later, repeat steps 2–6. Because the snapshot is stored per month, custom date ranges count whole months only
(the page tells you which months). Open opportunities are shown for the full term only.

### Live data (future)

For data that updates by itself, you'd need the small backend described in [`docs/architecture.md`](docs/architecture.md)
(token in a secret environment variable on the server), then `DATA_SOURCE = "api"`. Add a login before sharing real numbers.

### Where things are

```
index.html            the page
css/style.css         all the styling
js/config.js          settings (start here!)
js/model.js           calculations
js/report.js          CSV + PDF report
js/ui.js              drawing the dashboard
js/main.js            connects everything
js/mockData.js        the demo numbers
js/expa.js            EXPA data format: parsing + monthly snapshot
scripts/              fetch-expa-snapshot.mjs (run on your laptop)
data/                 expa-snapshot.json (only after you run the script)
tests/                automated tests (26)
docs/                 diagram, security, integration notes, sample report
```

---

## Two things that went wrong (and how I handled them)

**1. My demo data didn't match the real EXPA format.**
My first demo data used a simplified shape I made up, and I used `APL` for "Applied". When I re-read the Developer Guides,
I realized EXPA uses `APP`, and the Analytics API returns keys like `o_applied_9` with a `doc_count`. If I had kept going, switching to real data
would have meant rewriting a big part of the code. So I stopped, compared my work with `sample-response.json`, renamed the phases, and used the
same product IDs and phases as EXPA. I also defined one data shape that both the demo and a future backend must follow, and the browser checks it.
That way, switching to real data later doesn't change the interface. I added tests so this can't drift again.

**2. My GitHub repo had the wrong structure.**
The first time, I uploaded the project as a `.zip`. The second time, I uploaded the whole folder. Both times, `index.html` ended up inside a subfolder,
so the site wouldn't load from the repo root. I learned that `index.html` has to be at the top level, so I uploaded the *contents* of the folder instead.

More details (and a couple of smaller bugs from the final polish) are in [`docs/development-log.md`](docs/development-log.md).

---

## Built with

HTML, CSS and vanilla JavaScript (ES modules), hosted on GitHub Pages. A small Node.js script for the EXPA snapshot,
and Node's built-in test runner for the tests. No frameworks, no chart libraries, no server, no dependencies.

## What I'd do next

1. Build the small backend and test with a real EXPA token (staging first), then check the Sign Up definition against EXPA.
2. Add "Login with AIESEC" so only members can see real numbers.
3. A monthly trend chart, and cohort-based conversion (following the same applicants through the funnel).

---

Thanks for reading this far! If something doesn't work or doesn't make sense, I'd really love the feedback. 💙

*Vanessa Agatha Alvina · AIESEC in BINUS*
