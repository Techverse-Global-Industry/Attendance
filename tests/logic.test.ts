import assert from "node:assert/strict";
import { test } from "node:test";
import * as l from "../lib/logic.ts";
import { hashPassword, verifyPassword } from "../lib/password.mjs";

const at = (s: string) => new Date(s);

test("dates and times are in Cotonou, not UTC", () => {
  assert.equal(l.localDate(at("2026-12-29T23:30:00Z")), "2026-12-30");
  assert.equal(l.localTime(at("2026-12-29T23:30:00Z")), "00:30");
  assert.equal(l.localTime(at("2026-12-29T08:00:00Z")), "09:00");
});
test("late and early minutes", () => {
  assert.equal(l.minutesLate(at("2026-12-29T08:00:59Z"), "09:00:00"), 0);
  assert.equal(l.minutesLate(at("2026-12-29T08:12:00Z"), "09:00:00"), 12);
  assert.equal(l.minutesLate(at("2026-12-29T07:40:00Z"), "09:00:00"), 0);
  assert.equal(l.minutesEarly(at("2026-12-29T13:30:00Z"), "15:00:00"), 30);
  assert.equal(l.minutesEarly(at("2026-12-29T14:10:00Z"), "15:00:00"), 0);
});
test("distance", () => {
  assert.equal(l.distanceMeters(6.37, 2.39, 6.37, 2.39), 0);
  assert.ok(Math.abs(l.distanceMeters(6.37, 2.39, 6.371, 2.39) - 111) < 1);
});
test("date validation", () => {
  assert.ok(l.isDate("2026-02-28"));
  for (const bad of ["2026-02-30", "x", "", undefined, "2026-13-01"]) assert.ok(!l.isDate(bad));
});
test("scheduled days", () => {
  assert.equal(l.countWorkDays("2026-12-01", "2026-12-31", [1, 2, 3, 4, 5]), 23);
  assert.equal(l.countWorkDays("2026-12-27", "2026-12-26", [0]), 0);
});
test("summary: swaps cancel missed days, open days counted separately", () => {
  const day = (i: string, o: string | null) =>
    ({ in_at: at(i), out_at: o ? at(o) : null, start_time: "09:00:00", end_time: "15:00:00" });
  const s = l.summarize([
    day("2026-12-26T08:00:00Z", "2026-12-26T14:00:00Z"), // Saturday swap
    day("2026-12-28T08:15:00Z", "2026-12-28T13:00:00Z"),
    day("2026-12-29T08:00:00Z", null),
  ], 4);
  assert.deepEqual(s, { expected: 4, worked: 3, missed: 1, minutes: 645, lateDays: 1, lateMinutes: 15, earlyDays: 1, noCheckout: 1 });
});
test("passwords", () => {
  const h = hashPassword("secret-pass");
  assert.ok(verifyPassword("secret-pass", h));
  assert.ok(!verifyPassword("wrong", h));
});
