// mockData.js
// ⚠️ DEMO DATA: angka karangan, BUKAN data asli EXPA. Bentuknya sama dengan "snapshot" dari server,
// jadi tampilan nggak tahu bedanya demo atau live.
import { PHASES, PRODUCTS, ENTITY_ID, ENTITY_NAME } from "./config.js";

// Jumlah per BULAN (faktor 1.0), per fungsi dan per product ID
const BASE = {
  ogx: {
    7: { applied: 30, matched: 18, an_accepted: 13, approved: 10, realized: 7, finished: 6, completed: 4 },
    8: { applied: 8, matched: 5, an_accepted: 4, approved: 3, realized: 2, finished: 2, completed: 1 },
    9: { applied: 5, matched: 3, an_accepted: 2, approved: 2, realized: 1, finished: 1, completed: 1 },
  },
  icx: {
    7: { applied: 6, matched: 4, an_accepted: 3, approved: 3, realized: 2, finished: 2, completed: 1 },
    8: { applied: 9, matched: 6, an_accepted: 5, approved: 4, realized: 3, finished: 2, completed: 2 },
    9: { applied: 4, matched: 3, an_accepted: 2, approved: 2, realized: 1, finished: 1, completed: 1 },
  },
};
const BASE_SU_OGX = 70;
const BASE_OPEN = { ogx: 40, icx: 5 };

// Feb 2026 - Jan 2027, tiap bulan punya faktor "ramai"
const MONTHS = [
  [2026, 2, 0.8], [2026, 3, 0.9], [2026, 4, 1.0], [2026, 5, 1.1], [2026, 6, 1.2], [2026, 7, 1.0],
  [2026, 8, 0.9], [2026, 9, 1.1], [2026, 10, 1.3], [2026, 11, 1.2], [2026, 12, 1.0], [2027, 1, 0.9],
];
const DAY_MS = 86400000;

/** Total bobot (faktor bulan x porsi hari yang masuk rentang). Di luar jendela demo = 0. */
function weightFor(start, end) {
  const startMs = Date.parse(start + "T00:00:00Z");
  const endMs = Date.parse(end + "T00:00:00Z") + DAY_MS; // end date ikut dihitung
  return MONTHS.reduce((sum, [y, m, factor]) => {
    const mStart = Date.UTC(y, m - 1, 1);
    const mEnd = Date.UTC(y, m, 1);
    const overlap = Math.max(0, Math.min(endMs, mEnd) - Math.max(startMs, mStart));
    return sum + factor * (overlap / (mEnd - mStart));
  }, 0);
}

/** options.partial = simulasikan GraphQL gagal (SU jadi "error"), untuk mencoba tampilan partial */
export function getMockSnapshot(start, end, options = {}) {
  const w = weightFor(start, end);
  const warnings = [];
  const sources = [{ id: "mock", label: "DEMO DATA (generated in the browser)", state: "demo" }];

  const build = (fn) => {
    const phases = {};
    for (const p of PHASES.filter((x) => x.source === "analytics")) {
      const byProduct = {};
      let total = 0;
      for (const id of Object.keys(PRODUCTS)) {
        byProduct[id] = Math.round(BASE[fn][id][p.stage] * w);
        total += byProduct[id]; // total = jumlah produk, jadi selalu konsisten
      }
      phases[p.key] = { value: total, state: "ok", byProduct };
    }
    return { open: { value: Math.round(BASE_OPEN[fn] * w), state: "ok" }, phases };
  };

  const ogx = build("ogx");
  const icx = build("icx");
  if (options.partial) {
    ogx.phases = { SU: { value: null, state: "error" }, ...ogx.phases };
    warnings.push("Sign Up could not be loaded (simulated). The other phases are not affected.");
    sources.push({ id: "graphql", label: "AIESEC GIS GraphQL API (Sign Up)", state: "error" });
  } else {
    ogx.phases = { SU: { value: Math.round(BASE_SU_OGX * w), state: "ok" }, ...ogx.phases };
  }
  icx.phases = { SU: { value: null, state: "not_applicable" }, ...icx.phases };

  return {
    meta: { entityId: ENTITY_ID, entityName: ENTITY_NAME, start, end, mode: "demo", generatedAt: new Date().toISOString(), sources, warnings },
    ogx, icx,
  };
}
