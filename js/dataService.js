// dataService.js = "pintu data". Bagian lain cuma tahu fetchSnapshot(), nggak peduli demo atau live.
import { DATA_SOURCE, API_URL, SNAPSHOT_URL } from "./config.js";
import { getMockSnapshot } from "./mockData.js";
import { aggregateSnapshot } from "./expa.js";
import { validateSnapshot } from "./model.js";

export class DataError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// File snapshot cukup diambil sekali; setelah itu ganti tanggal tinggal dihitung ulang.
let snapshotFile = null;

async function loadSnapshotFile() {
  if (snapshotFile) return snapshotFile;
  let res;
  try { res = await fetch(SNAPSHOT_URL, { cache: "no-store" }); } catch {
    throw new DataError("NETWORK", "Could not load the EXPA snapshot file. Check your connection and try again.");
  }
  if (res.status === 404) throw new DataError("NO_SNAPSHOT", "No EXPA snapshot found yet. Run `npm run snapshot` first (see README), or set DATA_SOURCE to \"demo\".");
  if (!res.ok) throw new DataError(`HTTP_${res.status}`, `Could not load the EXPA snapshot (status ${res.status}).`);
  try { snapshotFile = await res.json(); } catch { throw new DataError("UNEXPECTED_FORMAT", "The EXPA snapshot file is not valid JSON."); }
  return snapshotFile;
}

export async function fetchSnapshot({ start, end }) {
  if (DATA_SOURCE === "snapshot") {
    const file = await loadSnapshotFile();
    try { return validateSnapshot(aggregateSnapshot(file, start, end)); } catch (err) { throw new DataError("UNEXPECTED_FORMAT", err.message); }
  }
  if (DATA_SOURCE !== "api") {
    await wait(350); // pura-pura loading biar state loading kelihatan
    // Trik buat mencoba tampilan: tambahkan ?demo=error atau ?demo=partial di URL
    const demo = new URLSearchParams(globalThis.location ? globalThis.location.search : "").get("demo");
    if (demo === "error") throw new DataError("DEMO_ERROR", "Simulated failure (demo=error in the URL).");
    return validateSnapshot(getMockSnapshot(start, end, { partial: demo === "partial" }));
  }

  let res;
  try {
    res = await fetch(`${API_URL}?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);
  } catch {
    throw new DataError("NETWORK", "Could not reach the server. Check your connection and try again.");
  }
  let body = null;
  try { body = await res.json(); } catch { /* bukan JSON */ }
  if (!res.ok) {
    const e = body && body.error;
    throw new DataError((e && e.code) || `HTTP_${res.status}`, (e && e.message) || `The server responded with status ${res.status}.`);
  }
  try { return validateSnapshot(body); } catch (err) { throw new DataError("UNEXPECTED_FORMAT", err.message); }
}
