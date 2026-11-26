# Development log

Only problems that actually happened during this project.

## 1. My demo data did not match the real EXPA format
**What happened.** My first version of the demo data used a simplified shape and the code `APL` for "Applied". When I re-read the
Developer Guides I found that the guides use `APP`, and that the Analytics API returns keys like `o_applied_9` with `doc_count`.
If I had kept going, "swap demo data for real data" would have meant rewriting the parser and the interface.

**How I handled it.** I compared my code with `sample-response.json`, renamed the phase, and made the server normalize the real key
pattern into one "snapshot" shape that the demo also produces. I added tests that use a fixture in the `analyze.json` format, and a test that
keeps the phase list on the server and in the frontend in sync.

## 2. My GitHub repository had the wrong structure
**What happened.** I first uploaded the project as a `.zip` file, then uploaded the whole folder. Both times the files did not end up where
GitHub Pages expects them: `index.html` has to be at the root of the repository, not inside a subfolder.

**How I handled it.** I removed the zip and the nested folder and uploaded the contents of the project folder so `index.html` sits at the root,
then enabled GitHub Pages from `main` / `(root)`.

## During final polishing (extra examples, pick the two that are most "yours" for the submission)

### 3. An empty banner appeared after the redesign
**What happened.** After restyling, a thin empty blue bar showed above the KPIs even when there was nothing to report. The status
element had the `hidden` attribute, but my new CSS gave `.banner` a `display: flex`, and a CSS `display` rule overrides `hidden`.

**How I handled it.** I found it on a screenshot, not in the tests (the tests checked logic, not layout). I added
`[hidden] { display: none !important; }` and added a browser check that the banner stays hidden when the data is ready.

### 4. The mobile page was wider than the phone
**What happened.** On a 390 px phone the page was 560 px wide, so everything was cut off on the right. The horizontally scrollable
navigation was a flex/grid item, and those default to `min-width: auto`, so the nav pushed the whole column wider instead of scrolling.

**How I handled it.** I measured which elements stuck out past the screen (`getBoundingClientRect`), traced it to the nav, and set
`min-width: 0` on the nav and `minmax(0, 1fr)` on the grid. I then re-checked 360, 390 and 820 px: no horizontal overflow.
