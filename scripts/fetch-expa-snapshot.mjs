// Ambil angka performance dari EXPA dan simpan sebagai data/expa-snapshot.json.
// Jalankan di LAPTOP KAMU SENDIRI:   npm run snapshot
//
// - Token diminta saat script jalan (atau dari environment variable EXPA_TOKEN). Token TIDAK disimpan di file mana pun.
// - File hasil hanya berisi ANGKA TOTAL per bulan (tanpa token, tanpa data pribadi, tanpa data office lain).
// - Butuh Node.js 18 atau lebih baru.
import { writeFileSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { ENTITY_ID, ENTITY_NAME, DEFAULT_START, DEFAULT_END, PHASES } from "../js/config.js";
import { normalizeAnalytics, unwrapAnalytics, SIGNUPS_QUERY, signupVariables, monthsBetween, aggregateSnapshot } from "../js/expa.js";
import { validateSnapshot } from "../js/model.js";
import { localIsoDate } from "../js/filters.js";

const ANALYTICS_URL = process.env.EXPA_ANALYTICS_URL || "https://analytics.api.aiesec.org/v2/applications/analyze.json";
const GRAPHQL_URL = process.env.EXPA_GRAPHQL_URL || "https://gis-api.aiesec.org/graphql";
const OFFICE_ID = Number(process.env.EXPA_OFFICE_ID || ENTITY_ID);
const OUT_FILE = process.env.SNAPSHOT_FILE || "data/expa-snapshot.json";

class StopError extends Error {}

/** Minta token tanpa menampilkannya di layar. */
function askToken() {
  if (process.env.EXPA_TOKEN) return Promise.resolve(process.env.EXPA_TOKEN.trim());
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = (s) => { if (!rl.stdoutMuted) rl.output.write(s); };
    rl.question("Paste your EXPA access token (it will not be shown or saved), then press Enter: ", (t) => {
      rl.close();
      process.stdout.write("\n");
      resolve(t.trim());
    });
    rl.stdoutMuted = true;
  });
}

async function getAnalytics(token, start, end) {
  const url = new URL(ANALYTICS_URL);
  url.searchParams.set("access_token", token); // begitulah EXPA sendiri mengirim token ke Analytics API
  url.searchParams.set("performance_v3[office_id]", String(OFFICE_ID));
  url.searchParams.set("start_date", start);
  url.searchParams.set("end_date", end);
  let res;
  try { res = await fetch(url, { headers: { Accept: "application/json" } }); } catch { throw new StopError("Could not reach the EXPA Analytics API. Check your internet connection."); }
  if (res.status === 401 || res.status === 403) throw new StopError("EXPA rejected the token. Quick tokens expire after about 2 hours: get a new one and try again.");
  if (!res.ok) throw new StopError(`The EXPA Analytics API answered with status ${res.status}.`);
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { throw new StopError(`The EXPA Analytics API did not return JSON (content-type: ${res.headers.get("content-type")}).`); }
  try {
    return normalizeAnalytics(body);
  } catch (err) {
    printShape(body, token);
    throw new StopError(`${err.message} See the key names above and share them (they contain no token and no numbers).`);
  }
}

/** Diagnosis aman: tampilkan NAMA key dan JENIS nilainya saja (bukan angka, bukan token). */
function printShape(body, token) {
  const safe = (k) => (token && String(k).includes(token) ? "<hidden>" : String(k));
  const describe = (v) => (Array.isArray(v) ? `array(${v.length})` : v === null ? "null" : typeof v);
  console.log("\n--- Shape of the Analytics response (key names only) ---");
  if (Array.isArray(body) || typeof body !== "object" || body === null) { console.log(`top level: ${describe(body)}`); return; }
  console.log("top level:", Object.keys(body).map((k) => `${safe(k)}:${describe(body[k])}`).join(", "));
  const data = unwrapAnalytics(body);
  const keys = Object.keys(data);
  const stages = new Set();
  const products = new Set();
  for (const k of keys) {
    const m = /^([oi])_([a-z_]+)_(\d+)$/.exec(k);
    if (m) { stages.add(`${m[1]}_${m[2]}`); products.add(m[3]); }
  }
  console.log(`data keys: ${keys.length}`);
  console.log("stages:", [...stages].sort().join(", ") || "(none)");
  console.log("product ids:", [...products].sort((a, b) => a - b).join(", ") || "(none)");
  console.log("other keys:", keys.filter((k) => !/^[oi]_[a-z_]+_\d+$/.test(k)).map(safe).slice(0, 30).join(", ") || "(none)");
  const sampleKey = keys.find((k) => /^[oi]_[a-z_]+_\d+$/.test(k));
  if (sampleKey) {
    const v = data[sampleKey];
    console.log(`value of "${sampleKey}" is ${describe(v)}` + (v && typeof v === "object" && !Array.isArray(v) ? ` with keys: ${Object.keys(v).map(safe).join(", ")}` : ""));
  }
  console.log("---------------------------------------------------------");
}

async function getSignups(token, start, end) {
  try {
    const res = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: token },
      body: JSON.stringify({ query: SIGNUPS_QUERY, variables: signupVariables(OFFICE_ID, start, end) }),
    });
    if (!res.ok) return { value: null, state: "error", reason: `HTTP ${res.status}` };
    const body = await res.json();
    if (Array.isArray(body.errors) && body.errors.length) return { value: null, state: "error", reason: body.errors[0].message };
    const total = body?.data?.people?.paging?.total_items;
    return Number.isInteger(total) && total >= 0 ? { value: total, state: "ok" } : { value: null, state: "error", reason: "unexpected format" };
  } catch {
    return { value: null, state: "error", reason: "network" };
  }
}

async function fetchPeriod(token, start, end) {
  const [a, su] = await Promise.all([getAnalytics(token, start, end), getSignups(token, start, end)]);
  const { reason, ...suMetric } = su;
  return {
    ogx: { open: a.ogx.open, phases: { SU: suMetric, ...a.ogx.phases } },
    icx: { open: a.icx.open, phases: { SU: { value: null, state: "not_applicable" }, ...a.icx.phases } },
    suError: su.state === "error" ? reason : null,
  };
}

async function main() {
  const today = localIsoDate(new Date());
  const termEnd = DEFAULT_END < today ? DEFAULT_END : today;
  const months = monthsBetween(DEFAULT_START, DEFAULT_END, today);
  console.log(`\nAIESEC in ${ENTITY_NAME} (office ${OFFICE_ID}) · term ${DEFAULT_START} to ${termEnd} · ${months.length} months\n`);

  const token = await askToken();
  if (!token) throw new StopError("No token given.");

  const suErrors = new Set();
  console.log("Fetching the full term…");
  const term = await fetchPeriod(token, DEFAULT_START, termEnd);
  if (term.suError) suErrors.add(term.suError);

  const monthRows = [];
  for (const m of months) {
    process.stdout.write(`Fetching ${m.month}${m.partial ? " (to date)" : ""}… `);
    const p = await fetchPeriod(token, m.start, m.end);
    if (p.suError) suErrors.add(p.suError);
    monthRows.push({ ...m, ogx: p.ogx, icx: p.icx });
    console.log(`oGX APP ${p.ogx.phases.APP.value ?? "—"} · iCX APP ${p.icx.phases.APP.value ?? "—"}`);
    await new Promise((r) => setTimeout(r, 300)); // pelan-pelan, jangan membebani server AIESEC
  }

  const file = {
    format: 1,
    entityId: OFFICE_ID,
    entityName: ENTITY_NAME,
    fetchedAt: new Date().toISOString(),
    sources: { analytics: "ok", graphql: suErrors.size ? "error" : "ok" },
    term: { start: DEFAULT_START, end: termEnd, ogx: term.ogx, icx: term.icx },
    months: monthRows,
  };

  // Cek terakhir: file harus bisa dibaca dashboard, dan TIDAK BOLEH berisi token.
  validateSnapshot(aggregateSnapshot(file, DEFAULT_START, DEFAULT_END));
  const json = JSON.stringify(file, null, 2);
  if (json.includes(token)) throw new StopError("Safety check failed: the token appeared in the output. Nothing was saved.");

  mkdirSync(OUT_FILE.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  writeFileSync(OUT_FILE, json + "\n");

  const t = file.term;
  console.log(`\nSaved ${OUT_FILE}`);
  console.log("Full term totals (compare these with EXPA → Analytics → Performance):");
  for (const p of PHASES) {
    const show = (fn) => (t[fn].phases[p.key].state === "not_applicable" ? "N/A" : t[fn].phases[p.key].value ?? "—");
    console.log(`  ${p.key.padEnd(3)} ${p.label.padEnd(10)} oGX ${String(show("ogx")).padStart(6)}   iCX ${String(show("icx")).padStart(6)}`);
  }
  if (suErrors.size) console.log(`\n⚠ Sign Up (GraphQL) failed: ${[...suErrors].join("; ")}. The other numbers are fine; Sign Up will show as unavailable.`);
  console.log("\nNext: set DATA_SOURCE = \"snapshot\" in js/config.js, check the dashboard locally, then commit and push.\n");
}

main().catch((err) => {
  console.error("\n✖ " + (err instanceof StopError ? err.message : `Unexpected error: ${err.message}`));
  process.exit(1);
});
