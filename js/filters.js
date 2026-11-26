// filters.js: validasi rentang tanggal + preset cepat. Semua fungsi murni (gampang dites).
import { MAX_RANGE_DAYS, DEFAULT_START, DEFAULT_END } from "./config.js";

function isRealDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(text + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text; // cek balik: 2026-02-31 ketahuan salah
}

/** Balikin teks error, atau null kalau valid. */
export function validateRange(start, end) {
  if (!start || !end) return "Please fill in both the start date and the end date.";
  if (!isRealDate(start) || !isRealDate(end)) return "The date format is not valid.";
  if (start > end) return "The start date cannot be after the end date.";
  const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (days > MAX_RANGE_DAYS) return `Please choose a period of at most ${MAX_RANGE_DAYS} days.`;
  return null;
}

// ----- Preset cepat -----
export const PRESETS = [
  { id: "term", label: "Full LC term" },
  { id: "term-to-date", label: "Term to date" },
  { id: "last-90", label: "Last 90 days" },
  { id: "last-30", label: "Last 30 days" },
  { id: "custom", label: "Custom range" },
];

/** Tanggal lokal user sebagai YYYY-MM-DD (bukan UTC, supaya "hari ini" sesuai jam user). */
export function localIsoDate(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function shiftDays(iso, delta) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Hitung {start, end} untuk preset. `today` = "YYYY-MM-DD". Balikin null untuk "custom"/tidak dikenal. */
export function presetRange(id, today) {
  switch (id) {
    case "term": return { start: DEFAULT_START, end: DEFAULT_END };
    case "term-to-date": {
      // Kalau hari ini di luar term, pakai term penuh (rentang tidak boleh terbalik)
      if (today < DEFAULT_START || today > DEFAULT_END) return { start: DEFAULT_START, end: DEFAULT_END };
      return { start: DEFAULT_START, end: today };
    }
    case "last-90": return { start: shiftDays(today, -89), end: today };
    case "last-30": return { start: shiftDays(today, -29), end: today };
    default: return null;
  }
}

/** Preset mana yang cocok dengan tanggal di filter (untuk menyinkronkan dropdown). */
export function matchPreset(start, end, today) {
  const hit = PRESETS.find((p) => {
    const r = presetRange(p.id, today);
    return r && r.start === start && r.end === end;
  });
  return hit ? hit.id : "custom";
}
