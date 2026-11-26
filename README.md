# AIESEC Performance Dashboard 📊

A simple dashboard that shows how **AIESEC in BINUS** is doing in **oGX** and **iCX**: how many people are in each phase
(Sign Up → Completed), the conversion rates between phases, and a quick oGX vs iCX comparison.
Made by Vanessa for the IID Web Development Staff Application 26.2.

🔗 **Live:** https://vanessaagatha.github.io/IID-Task-Dashboard/

![Dashboard screenshot](docs/screenshots/desktop.png)

---

## How to use it

1. **Open the live link.** No login, no install.
2. **Pick oGX or iCX** at the top left. Everything on the page follows that choice.
3. **Choose a period.** Use *Quick range* (full term, term to date, last 90 / 30 days), or set your own *Start date* and *End date*.
   *Reset* brings you back to the full LC term.
4. **Read the page from top to bottom:**
   - **Overview cards:** the key numbers for the period.
   - **Application funnel:** how many people are in each phase, and the % that moved from one phase to the next.
   - **Conversion rates:** the same ratios as bars, so the weak spots are easy to see.
   - **oGX vs iCX:** both exchanges side by side.
   - **Products:** the split by GV, GTa and GTe.
   - **Methodology:** where the numbers come from and what they mean.
5. **Export:** *Export CSV* downloads the numbers for Excel or Sheets. *Report (PDF)* opens a printable report (choose "Save as PDF").

Good to know:
- The badge at the top right tells you where the data comes from: **EXPA DATA · date** means real numbers fetched on that date.
  Anything after that date is not included (the yellow banner says so too).
- If a number couldn't be loaded, the page says **not available** instead of showing 0.
- Conversion rates are ratios of the counts in the same period. They don't follow one group of people through the funnel.
- A custom date range counts **whole months** only, because the data is stored per month. The page tells you which months were used.

## How to update the numbers

The site is fully static (GitHub Pages, no server). The numbers live in `data/expa-snapshot.json`, which you refresh from your own laptop.

> ⚠️ The repo and the site are public. Ask your LC (VP IM / LCP) before publishing real numbers.
> **Never paste your EXPA token into chats, files or commits.**

1. **Install Node.js** (LTS, from nodejs.org). Check it with `node --version`.
2. **Get an EXPA access token.** Log in to EXPA in Chrome → `Ctrl + Shift + I` → *Application* → *Local Storage* → the EXPA site → copy the access token value.
   It expires after about 2 hours, which is plenty for one update.
3. **Run the script** inside the project folder:
   ```bash
   npm run snapshot
   ```
   On Windows PowerShell, use `npm.cmd run snapshot`. Paste the token when asked (it stays hidden) and press Enter.
   The script fetches the full term and each month, then saves `data/expa-snapshot.json`. The token is never saved.
4. **Compare** the totals it prints with EXPA → Performance for the same period.
5. **Check it locally:**
   ```bash
   npx http-server -p 8080 -c-1
   ```
   Open http://127.0.0.1:8080. Stop the server with `Ctrl + C`.
6. **Publish:**
   ```bash
   git add -A
   git commit -m "data: update EXPA snapshot"
   git push
   ```
   GitHub Pages updates the live site in a minute or two.

**Common problems:**
- *"EXPA rejected the token"*: the token expired. Get a new one. If the script doesn't ask for a token at all,
  an old one is stuck in your terminal: run `Remove-Item Env:EXPA_TOKEN` (PowerShell) and try again.
- *"Could not read package.json"*: you're in the wrong folder. `cd` into the folder that has `package.json`.
- *Script errors about the response format*: EXPA changed its API. The script prints the key names it got (never the token or numbers),
  so you can adjust `js/expa.js`.

Other settings:
- **Another LC or a new term:** change `ENTITY_ID`, `ENTITY_NAME` and the default dates in `js/config.js`, then take a new snapshot.
- **Demo mode** (fake numbers, for testing the design): set `DATA_SOURCE = "demo"` in `js/config.js`.

## How to improve it further

Where things are:

```
index.html            the page
css/style.css         all the styling (colors are variables at the top)
js/config.js          settings: entity, dates, phases, products, data source (start here!)
js/expa.js            reads the EXPA format and builds the per-month snapshot
js/model.js           calculations (rates, comparison)
js/ui.js              draws the dashboard
js/report.js          CSV + PDF report
js/main.js            connects everything
js/mockData.js        demo numbers
scripts/              fetch-expa-snapshot.mjs (runs on your laptop)
data/                 expa-snapshot.json (the real numbers)
tests/                automated tests
docs/                 diagram, security and integration notes
```

Before every push, run the tests:

```bash
npm test
```

If you change a calculation or the data format, please add or update a test in `tests/`.

Ideas for the next version:
1. **Automatic updates:** a small backend (or a scheduled job) that keeps the token in a secret environment variable
   and refreshes the data by itself, so nobody has to run the script by hand. The plan is in [`docs/architecture.md`](docs/architecture.md).
2. **Login with AIESEC**, so only members can see real numbers.
3. **A monthly trend chart:** the monthly data is already in the snapshot.
4. **Cohort conversion:** follow the same applicants through the funnel instead of comparing period counts.
5. **iCX Sign Up:** find the right EXPA source for it (right now it shows N/A).
6. **More entities:** a selector to compare several LCs or the whole MC.

Built with plain HTML, CSS and JavaScript. No frameworks, no chart libraries, no dependencies. 💙

*Vanessa Agatha Alvina · AIESEC in BINUS*
