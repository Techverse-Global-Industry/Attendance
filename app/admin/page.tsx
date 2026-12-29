import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  countWorkDays, formatMinutes, isDate, localDate, localTime, minutesEarly, minutesLate, summarize, weekday,
} from "@/lib/logic";

export default async function Attendance({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const params = await searchParams;
  const today = localDate(new Date());
  const from = isDate(params.from) ? params.from : `${today.slice(0, 8)}01`;
  const to = isDate(params.to) ? params.to : today;

  const sql = db();
  const [staff, rows] = await Promise.all([
    sql`SELECT id, name, active, work_days, created_at FROM users WHERE role = 'staff' ORDER BY active DESC, name`,
    sql`SELECT a.id, a.user_id, a.work_date::text AS work_date, a.start_time::text AS start_time, a.end_time::text AS end_time,
        a.in_at, a.out_at, a.in_distance_m, a.out_distance_m,
        a.plan_location, a.plan_rooms, a.done_location, a.done_rooms, u.name, u.work_days, i.name AS in_place, o.name AS out_place
      FROM attendance a JOIN users u ON u.id = a.user_id
      JOIN locations i ON i.id = a.in_location_id LEFT JOIN locations o ON o.id = a.out_location_id
      WHERE a.work_date BETWEEN ${from} AND ${to} ORDER BY a.work_date DESC, a.in_at DESC`,
  ]);

  const summaries = staff.map((s) => {
    const mine = rows.filter((r) => r.user_id === s.id);
    const created = localDate(s.created_at);
    // Today only counts as expected once the staff has come, so nobody is "missing" in the morning.
    const cameToday = mine.some((r) => r.work_date === today);
    const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const lastDay = cameToday ? today : yesterday;
    const expected = countWorkDays(from > created ? from : created, to < lastDay ? to : lastDay, s.work_days);
    return { id: s.id, name: s.name, active: s.active, ...summarize(mine as Parameters<typeof summarize>[0], expected) };
  }).filter((s) => s.active || s.worked > 0);

  return (
    <>
      <h1>Attendance</h1>
      <form className="row filter">
        <label>From <input type="date" name="from" defaultValue={from} /></label>
        <label>To <input type="date" name="to" defaultValue={to} /></label>
        <button>Show</button>
      </form>

      <h2>Summary</h2>
      {summaries.length === 0 ? <p>No staff yet. Add one on the Staff page.</p> : (
        <div className="scroll">
          <table>
            <thead><tr><th>Staff</th><th>Expected days</th><th>Days came</th><th>Missed</th><th>Hours</th><th>Late</th><th>Left early</th><th>No OUT scan</th></tr></thead>
            <tbody>
              {summaries.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th><td>{s.expected}</td><td>{s.worked}</td>
                  <td className={s.missed ? "flag" : ""}>{s.missed}</td><td>{formatMinutes(s.minutes)}</td>
                  <td className={s.lateDays ? "flag" : ""}>{s.lateDays}{s.lateDays > 0 && ` (${formatMinutes(s.lateMinutes)})`}</td>
                  <td className={s.earlyDays ? "flag" : ""}>{s.earlyDays}</td>
                  <td className={s.noCheckout ? "flag" : ""}>{s.noCheckout}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">A day worked outside the normal days makes up for a missed one. Days with no OUT scan add no hours. Today counts as expected once the staff has scanned IN.</p>

      <h2>Day by day</h2>
      {rows.length === 0 && <p>No scans in these dates.</p>}
      {rows.map((r) => {
        const late = minutesLate(r.in_at, r.start_time);
        const early = r.out_at ? minutesEarly(r.out_at, r.end_time) : 0;
        return (
          <article key={r.id} className="card">
            <h3>
              {r.name}, {new Date(`${r.work_date}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              {!r.work_days.includes(weekday(r.work_date)) && <span className="tag">Extra or swapped day</span>}
              {late > 0 && <span className="tag flag">{formatMinutes(late)} late</span>}
              {early > 0 && <span className="tag flag">Left {formatMinutes(early)} early</span>}
              {!r.out_at && <span className="tag">{r.work_date === today ? "Still at work" : "No OUT scan"}</span>}
            </h3>
            <div className="pair">
              <section>
                <h4><b className="in-text">IN {localTime(r.in_at)}</b> {r.in_place}, {r.in_distance_m} m away</h4>
                {r.plan_rooms ? <><p><b>Location:</b> {r.plan_location}</p><p className="pre"><b>Plan:</b> {r.plan_rooms}</p></> : <p className="hint">No plan written.</p>}
              </section>
              <section>
                {r.out_at ? <h4><b className="out-text">OUT {localTime(r.out_at)}</b> {r.out_place}, {r.out_distance_m} m away</h4> : <h4>OUT --:--</h4>}
                {r.done_rooms ? <><p><b>Location:</b> {r.done_location}</p><p className="pre"><b>Cleaned:</b> {r.done_rooms}</p></> : <p className="hint">Nothing written.</p>}
              </section>
            </div>
          </article>
        );
      })}
    </>
  );
}
