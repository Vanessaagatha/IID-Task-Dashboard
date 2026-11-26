// config.js = SATU tempat semua pengaturan. Mau ganti sesuatu? Mulai dari sini.

export const ENTITY_ID = 2871;
export const ENTITY_NAME = "BINUS";

// Periode default = LC term (format YYYY-MM-DD)
export const DEFAULT_START = "2026-02-01";
export const DEFAULT_END = "2027-01-31";
export const MAX_RANGE_DAYS = 400; // batas rentang tanggal (juga dipakai backend nanti, kalau ada)

// Sumber data dashboard:
//   "demo"     = DEMO DATA buatan (aman, tanpa token)
//   "snapshot" = angka asli EXPA dari data/expa-snapshot.json (dibuat dengan `npm run snapshot` di laptop kamu)
//   "api"      = HANYA untuk nanti, kalau sudah ada backend kecil yang menyimpan token di server (lihat docs/security.md)
// Token EXPA TIDAK BOLEH ditaruh di frontend, apa pun modenya.
export const DATA_SOURCE = "snapshot";
export const SNAPSHOT_URL = "data/expa-snapshot.json";
export const API_URL = "/api/performance";

export const FUNCTIONS = {
  ogx: { label: "oGX", full: "Outgoing Global Exchange" },
  icx: { label: "iCX", full: "Incoming Global Exchange" },
};

// Product ID "baru" dari Developer Guides
export const PRODUCTS = { 7: "GV", 8: "GTa", 9: "GTe" };

// Urutan funnel. `source` = dari API mana angkanya datang.
// `stage` = potongan nama key di respons Analytics (contoh: o_applied_9). SU tidak punya stage
// karena datang dari GraphQL, dan hanya relevan untuk oGX (`onlyFor`).
export const PHASES = [
  { key: "SU",  label: "Sign Up",   source: "graphql",   onlyFor: "ogx" },
  { key: "APP", label: "Applied",   source: "analytics", stage: "applied" },
  { key: "ACH", label: "Matched",   source: "analytics", stage: "matched" },
  { key: "ACC", label: "Accepted",  source: "analytics", stage: "an_accepted" },
  { key: "APD", label: "Approved",  source: "analytics", stage: "approved" },
  { key: "RE",  label: "Realized",  source: "analytics", stage: "realized" },
  { key: "FI",  label: "Finished",  source: "analytics", stage: "finished" },
  { key: "CO",  label: "Completed", source: "analytics", stage: "completed" },
];
