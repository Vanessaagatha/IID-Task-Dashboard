// expa.js: semua yang berhubungan dengan FORMAT data EXPA. Dipakai di dua tempat:
//   1. scripts/fetch-expa-snapshot.mjs (di laptop kamu): ubah respons EXPA -> file snapshot
//   2. dashboard (di browser): baca file snapshot -> "snapshot" untuk rentang tanggal yang dipilih
// File ini TIDAK pernah memegang token.
import { PHASES, PRODUCTS, ENTITY_ID, ENTITY_NAME } from "./config.js";

const ANALYTICS_PHASES = PHASES.filter((p) => p.source === "analytics");
const PRODUCT_IDS = Object.keys(PRODUCTS); // "7", "8", "9" (GV, GTa, GTe)
const PREFIX = { ogx: "o", icx: "i" };
const DAY_MS = 86400000;

// ---------- 1. Respons Analytics API (analyze.json) -> metric per fase ----------

// Bedakan 3 keadaan: semua produk ada -> "ok", sebagian -> "partial", tidak ada -> "unavailable" (BUKAN nol)
function readPhase(raw, prefix, stage) {
  const byProduct = {};
  let found = 0;
  let total = 0;
  for (const id of PRODUCT_IDS) {
    const n = countOf(raw[`${prefix}_${stage}_${id}`]);
    if (n !== null) {
      byProduct[id] = n;
      total += n;
      found += 1;
    } else {
      byProduct[id] = null;
    }
  }
  if (found === 0) return { value: null, state: "unavailable", byProduct };
  return { value: total, state: found === PRODUCT_IDS.length ? "ok" : "partial", byProduct };
}

function readOpen(raw, fn) {
  const n = countOf(raw[`open_${fn}`]);
  return n !== null ? { value: n, state: "ok" } : { value: null, state: "unavailable" };
}

// Angka bisa datang sebagai { doc_count: 12 } (format guide 2024) atau langsung 12.
function countOf(item) {
  if (typeof item === "number" && Number.isFinite(item) && item >= 0) return item;
  if (item && typeof item === "object" && typeof item.doc_count === "number" && item.doc_count >= 0) return item.doc_count;
  return null;
}

/** EXPA v4 membungkus data di { response: {...}, is_cached_response, cached_at }; versi lama tidak. */
export function unwrapAnalytics(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && raw.response && typeof raw.response === "object" && !Array.isArray(raw.response)) return raw.response;
  return raw;
}

/** Ambil HANYA angka yang dibutuhkan (whitelist). Data lain (misalnya sub-office) dibuang. */
export function normalizeAnalytics(input) {
  const raw = unwrapAnalytics(input);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("The Analytics API returned an unexpected format.");
  if (!Object.keys(raw).some((k) => /^[oi]_[a-z_]+_\d+$/.test(k))) throw new Error("The Analytics API response had none of the expected keys.");
  const out = {};
  for (const fn of Object.keys(PREFIX)) {
    out[fn] = { open: readOpen(raw, fn), phases: {} };
    for (const p of ANALYTICS_PHASES) out[fn].phases[p.key] = readPhase(raw, PREFIX[fn], p.stage);
  }
  const anyNumber = Object.values(out).some((f) => Object.values(f.phases).some((m) => m.value !== null));
  if (!anyNumber) throw new Error("The Analytics API keys were found, but none of their values could be read as numbers.");
  return out;
}

// ---------- 2. Query GraphQL untuk Sign Up (hanya JUMLAH, bukan data orang) ----------

export const SIGNUPS_QUERY = `query SignUps($filters: PeopleFilter) {
  people(filters: $filters, pagination: { page: 1, per_page: 1 }) {
    paging { total_items }
  }
}`;

export function signupVariables(officeId, start, end) {
  return { filters: { home_committee: [officeId], registered: { from: `${start}T00:00:00.000Z`, to: `${end}T23:59:59.999Z` } } };
}

// ---------- 3. Bulan-bulan dalam satu rentang ----------

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Daftar bulan dari start s/d end (end dipotong ke `until`). Bulan terakhir bisa "partial" (belum selesai). */
export function monthsBetween(start, end, until) {
  const last = end < until ? end : until;
  const out = [];
  let d = new Date(start.slice(0, 7) + "-01T00:00:00Z");
  while (iso(d.getTime()) <= last) {
    const mStart = iso(d.getTime());
    const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const fullEnd = iso(next - DAY_MS);
    const s = mStart < start ? start : mStart;
    const e = fullEnd > last ? last : fullEnd;
    out.push({ month: mStart.slice(0, 7), start: s, end: e, partial: e !== fullEnd || s !== mStart });
    d = new Date(next);
  }
  return out;
}

// ---------- 4. File snapshot -> data dashboard untuk rentang yang dipilih ----------

function sumMetrics(list) {
  const withValue = list.filter((m) => m && (m.state === "ok" || m.state === "partial") && typeof m.value === "number");
  if (withValue.length === 0) return { value: null, state: list.some((m) => m && m.state === "error") ? "error" : "unavailable" };
  const byProduct = {};
  for (const id of PRODUCT_IDS) {
    const vals = list.map((m) => (m && m.byProduct ? m.byProduct[id] : null));
    byProduct[id] = vals.every((v) => typeof v === "number") ? vals.reduce((a, b) => a + b, 0) : null;
  }
  const complete = withValue.length === list.length && withValue.every((m) => m.state === "ok");
  const metric = { value: withValue.reduce((a, m) => a + m.value, 0), state: complete ? "ok" : "partial" };
  if (list.some((m) => m && m.byProduct)) metric.byProduct = byProduct;
  return metric;
}

const fmtDay = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Ubah file snapshot jadi data dashboard untuk start..end.
 * - Kalau rentang = term penuh -> pakai angka term (tepat, termasuk Open).
 * - Selain itu -> jumlahkan BULAN yang seluruhnya ada di dalam rentang. Open tidak dijumlahkan (bukan angka yang bisa ditambah).
 */
export function aggregateSnapshot(file, start, end) {
  if (!file || file.format !== 1 || !Array.isArray(file.months) || !file.term) throw new Error("Unexpected snapshot file format.");
  const fetchedDay = file.fetchedAt.slice(0, 10);
  const warnings = [];
  const sources = [{ id: "snapshot", label: `EXPA snapshot (fetched ${fmtDay(fetchedDay)})`, state: file.sources && file.sources.graphql === "error" ? "partial" : "ok" }];
  let ogx;
  let icx;
  let coverage;

  if (start === file.term.start && end >= file.term.end) {
    ({ ogx, icx } = file.term);
    coverage = { start: file.term.start, end: file.term.end };
  } else {
    const months = file.months.filter((m) => m.start >= start && m.end <= end);
    const pick = (fn) => {
      const phases = {};
      for (const p of PHASES) {
        if (p.onlyFor && p.onlyFor !== fn) { phases[p.key] = { value: null, state: "not_applicable" }; continue; }
        phases[p.key] = months.length ? sumMetrics(months.map((m) => m[fn].phases[p.key])) : { value: null, state: "unavailable" };
      }
      return { open: { value: null, state: "unavailable" }, phases };
    };
    ogx = pick("ogx");
    icx = pick("icx");
    if (months.length === 0) {
      warnings.push("The EXPA snapshot is stored per month, and no full month fits inside this period. Choose a range that covers at least one whole month.");
    } else {
      coverage = { start: months[0].start, end: months[months.length - 1].end };
      if (coverage.start !== start || coverage.end !== end) {
        warnings.push(`The EXPA snapshot is stored per month, so only whole months inside your selection are counted: ${fmtDay(coverage.start)} – ${fmtDay(coverage.end)}.`);
      }
      warnings.push("Open opportunities are only shown for the full term.");
    }
  }
  if (end > fetchedDay) warnings.push(`The snapshot was fetched on ${fmtDay(fetchedDay)}; anything after that date is not included.`);
  if (file.sources && file.sources.graphql === "error") warnings.push("Sign Up could not be fetched from the GraphQL API when the snapshot was made.");

  return {
    meta: {
      entityId: file.entityId ?? ENTITY_ID, entityName: file.entityName ?? ENTITY_NAME, start, end, mode: "snapshot",
      generatedAt: file.fetchedAt, fetchedAt: file.fetchedAt, coverage: coverage || null, sources, warnings,
    },
    ogx, icx,
  };
}
