// Pure rules: no database, no framework. Covered by tests/logic.test.ts

export const TIME_ZONE = "Africa/Porto-Novo"; // Cotonou, UTC+1 all year
export const MAX_GPS_ERROR_M = 200;
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** YYYY-MM-DD in Cotonou */
export const localDate = (at: Date) => dateFormat.format(at);
/** HH:MM in Cotonou */
export const localTime = (at: Date) => timeFormat.format(at);

export function toMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export const minutesLate = (inAt: Date, start: string) =>
  Math.max(0, toMinutes(localTime(inAt)) - toMinutes(start));

export const minutesEarly = (outAt: Date, end: string) =>
  Math.max(0, toMinutes(end) - toMinutes(localTime(outAt)));

export const formatMinutes = (total: number) =>
  total < 60 ? `${total}m` : `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;

export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** How many scheduled days fall in [from, to]. */
export function countWorkDays(from: string, to: string, workDays: number[]) {
  let count = 0;
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) {
    if (workDays.includes(new Date(t).getUTCDay())) count++;
  }
  return count;
}

export interface DayRecord {
  in_at: Date;
  out_at: Date | null;
  start_time: string;
  end_time: string;
}

/** Swapped days are fine: an extra day worked makes up for a scheduled day missed in the period. */
export function summarize(records: DayRecord[], expected: number) {
  let minutes = 0, lateDays = 0, lateMinutes = 0, earlyDays = 0, noCheckout = 0;
  for (const r of records) {
    const late = minutesLate(r.in_at, r.start_time);
    if (late) { lateDays++; lateMinutes += late; }
    if (!r.out_at) { noCheckout++; continue; }
    minutes += Math.floor((r.out_at.getTime() - r.in_at.getTime()) / 60_000);
    if (minutesEarly(r.out_at, r.end_time)) earlyDays++;
  }
  return {
    expected, worked: records.length, missed: Math.max(0, expected - records.length),
    minutes, lateDays, lateMinutes, earlyDays, noCheckout,
  };
}
