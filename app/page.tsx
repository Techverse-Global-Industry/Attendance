import { redirect } from "next/navigation";
import { logout } from "./actions";
import { CommentForm } from "@/components/CommentForm";
import { Scanner } from "@/components/Scanner";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { localDate, localTime, TIME_ZONE } from "@/lib/logic";

export default async function StaffHome() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin") redirect("/admin");

  const now = new Date();
  // Only today, and never the text of the plan: the OUT comment must be written fresh.
  const [today] = await db()`
    SELECT a.in_at, a.out_at, a.plan_rooms IS NOT NULL AS planned, a.done_rooms IS NOT NULL AS done,
      i.name AS in_place, o.name AS out_place
    FROM attendance a JOIN locations i ON i.id = a.in_location_id LEFT JOIN locations o ON o.id = a.out_location_id
    WHERE a.user_id = ${user.id} AND a.work_date = ${localDate(now)}`;

  return (
    <main className="phone">
      <header className="top">
        <div>
          <h1>Hello, {user.name}</h1>
          <p className="hint">{now.toLocaleDateString("en-GB", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <form action={logout}><button className="quiet">Log out</button></form>
      </header>

      {today && (
        <dl className="stamps">
          <div className="stamp in"><dt>IN</dt><dd>{localTime(today.in_at)}</dd><dd className="hint">{today.in_place}</dd></div>
          <div className={`stamp ${today.out_at ? "out" : ""}`}>
            <dt>OUT</dt><dd>{today.out_at ? localTime(today.out_at) : "--:--"}</dd>
            <dd className="hint">{today.out_place ?? "Not yet"}</dd>
          </div>
        </dl>
      )}

      {!today && <Scanner key="in" kind="in" />}
      {today && !today.planned && <><h2>Your plan for today</h2><CommentForm key="in" kind="in" /></>}
      {today?.planned && !today.out_at && (
        <><p>Your plan is saved. When your work is done, scan the OUT code.</p><Scanner key="out" kind="out" /></>
      )}
      {today?.planned && today.out_at && !today.done && <><h2>What you did today</h2><CommentForm key="out" kind="out" /></>}
      {today?.done && <p className="msg good">You are checked out for today. Thank you.</p>}
    </main>
  );
}
