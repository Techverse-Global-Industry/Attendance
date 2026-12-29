import { changeMyPassword, createStaff, updateStaff } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { ScheduleFields } from "@/components/ScheduleFields";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function Staff() {
  await requireRole("admin");
  const staff = await db()`SELECT id, name, username, active, work_days, start_time::text AS start_time, end_time::text AS end_time
    FROM users WHERE role = 'staff' ORDER BY active DESC, name`;
  return (
    <>
      <h1>Staff</h1>
      {staff.map((s) => (
        <details key={s.id} className="card">
          <summary>{s.name} <span className="hint">({s.username}){!s.active && " disabled"}</span></summary>
          <ActionForm action={updateStaff} submit="Save" className="stack">
            <input type="hidden" name="id" value={s.id} />
            <ScheduleFields days={s.work_days} start={s.start_time} end={s.end_time} />
            <label>New password (leave empty to keep the current one)
              <input name="password" type="text" autoComplete="off" autoCapitalize="none" />
            </label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={s.active} /> Can log in</label>
          </ActionForm>
        </details>
      ))}

      <section className="card">
        <h2>Add staff</h2>
        <ActionForm action={createStaff} submit="Add staff" className="stack" resetOnSuccess>
          <label>Name <input name="name" required maxLength={80} /></label>
          <label>Username <input name="username" required autoCapitalize="none" autoComplete="off" /></label>
          <label>Password (at least 8 characters) <input name="password" required minLength={8} autoComplete="off" autoCapitalize="none" /></label>
          <ScheduleFields days={[1, 2, 3, 4, 5]} start="09:00" end="15:00" />
        </ActionForm>
      </section>

      <section className="card">
        <h2>Change my admin password</h2>
        <ActionForm action={changeMyPassword} submit="Change password" className="stack" resetOnSuccess>
          <label>Current password <input name="current" type="password" required autoComplete="current-password" /></label>
          <label>New password <input name="next" type="password" required minLength={8} autoComplete="new-password" /></label>
        </ActionForm>
      </section>
    </>
  );
}
