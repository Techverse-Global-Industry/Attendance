"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, requireRole, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { distanceMeters, localDate, localTime, MAX_GPS_ERROR_M } from "@/lib/logic";
import { hashPassword, verifyPassword } from "@/lib/password.mjs";

export type Result = { ok?: string; error?: string };

const text = (form: FormData, key: string, max = 200) => String(form.get(key) ?? "").trim().slice(0, max);
const id = (form: FormData) => {
  const n = Number(form.get("id"));
  return Number.isSafeInteger(n) && n > 0 && n < 2 ** 31 ? n : 0;
};
const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "23505";
const passwordError = (p: string) =>
  p.length < 8 ? "Password must be at least 8 characters." : p.length > 200 ? "Password is too long." : null;

/* ---------- login ---------- */

const DUMMY_HASH = hashPassword("not-a-real-password");

export async function login(form: FormData): Promise<Result> {
  const username = text(form, "username").toLowerCase();
  const password = String(form.get("password") ?? "").slice(0, 200);
  const sql = db();
  const [user] = await sql`
    SELECT id, password_hash, locked_until > now() AS locked FROM users WHERE username = ${username} AND active`;
  if (user?.locked) return { error: "Too many wrong attempts. Wait a few minutes and try again." };
  const valid = verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) {
    if (user) {
      await sql`UPDATE users SET
        locked_until = CASE WHEN failed_logins >= 4 THEN now() + interval '5 minutes' END,
        failed_logins = CASE WHEN failed_logins >= 4 THEN 0 ELSE failed_logins + 1 END
        WHERE id = ${user.id}`;
    }
    return { error: "Wrong username or password." };
  }
  await sql`UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ${user.id}`;
  await startSession(user.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- staff ---------- */

export async function scan(input: { token: string; lat: number; lng: number; accuracy: number }): Promise<Result> {
  const user = await requireRole("staff");
  const { token, lat, lng, accuracy } = input ?? {};
  if (typeof token !== "string" || token.length > 200) return { error: "This is not an attendance QR code." };
  if (![lat, lng, accuracy].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0) {
    return { error: "Your phone did not give a valid position. Try again." };
  }

  const sql = db();
  const [code] = await sql`
    SELECT q.kind, q.active, l.id AS location_id, l.name, l.lat, l.lng, l.radius_m
    FROM qr_codes q JOIN locations l ON l.id = q.location_id WHERE q.token = ${token}`;
  if (!code) return { error: "This is not an attendance QR code." };
  if (!code.active) return { error: "This QR code is old and no longer works. Ask the admin for the new one." };
  if (code.lat === null) return { error: `The admin has not set the position of ${code.name} yet.` };
  if (accuracy > MAX_GPS_ERROR_M) {
    return { error: "Your phone's position is not precise enough. Turn on precise location, move near a window and try again." };
  }
  const distance = Math.round(distanceMeters(lat, lng, code.lat, code.lng));
  if (distance > code.radius_m) return { error: `You are not at ${code.name}. You must be there to scan.` };

  const now = new Date();
  const today = localDate(now);

  if (code.kind === "in") {
    const [created] = await sql`
      INSERT INTO attendance (user_id, work_date, start_time, end_time, in_at, in_location_id, in_distance_m)
      SELECT id, ${today}, start_time, end_time, ${now}, ${code.location_id}, ${distance} FROM users WHERE id = ${user.id}
      ON CONFLICT (user_id, work_date) DO NOTHING RETURNING id`;
    if (!created) return { error: "You have already scanned IN today." };
    revalidatePath("/");
    return { ok: `IN recorded at ${localTime(now)}` };
  }

  const [record] = await sql`
    SELECT id, plan_rooms, out_at FROM attendance WHERE user_id = ${user.id} AND work_date = ${today}`;
  if (!record) return { error: "This is the OUT code. Scan the IN code first." };
  if (record.out_at) return { error: "You have already scanned OUT today." };
  if (!record.plan_rooms) return { error: "Write your plan for today before you scan OUT." };
  const [closed] = await sql`
    UPDATE attendance SET out_at = ${now}, out_location_id = ${code.location_id}, out_distance_m = ${distance}
    WHERE id = ${record.id} AND out_at IS NULL RETURNING id`;
  if (!closed) return { error: "You have already scanned OUT today." };
  revalidatePath("/");
  return { ok: `OUT recorded at ${localTime(now)}` };
}

/** Saves the IN or OUT comment once. It cannot be changed afterwards. */
export async function saveComment(form: FormData): Promise<Result> {
  const user = await requireRole("staff");
  const location = text(form, "location");
  const rooms = text(form, "rooms", 1000);
  if (!location || !rooms) return { error: "Fill in both the location and the rooms." };
  const sql = db();
  const today = localDate(new Date());
  const saved = form.get("kind") === "out"
    ? await sql`UPDATE attendance SET done_location = ${location}, done_rooms = ${rooms}
        WHERE user_id = ${user.id} AND work_date = ${today} AND out_at IS NOT NULL AND done_rooms IS NULL RETURNING id`
    : await sql`UPDATE attendance SET plan_location = ${location}, plan_rooms = ${rooms}
        WHERE user_id = ${user.id} AND work_date = ${today} AND plan_rooms IS NULL RETURNING id`;
  revalidatePath("/");
  return saved.length ? { ok: "Saved." } : { error: "This comment was already saved." };
}

/* ---------- admin ---------- */

function readSchedule(form: FormData) {
  const days = [...new Set(form.getAll("days").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const start = text(form, "start");
  const end = text(form, "end");
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!days.length) return { error: "Choose at least one work day." };
  if (!valid.test(start) || !valid.test(end) || end <= start) return { error: "Closing time must be after opening time." };
  return { days, start, end };
}

export async function createStaff(form: FormData): Promise<Result> {
  await requireRole("admin");
  const name = text(form, "name", 80);
  const username = text(form, "username", 40).toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name) return { error: "Enter the staff's name." };
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { error: "Username: at least 3 letters or numbers, no spaces." };
  const bad = passwordError(password);
  if (bad) return { error: bad };
  const schedule = readSchedule(form);
  if ("error" in schedule) return { error: schedule.error };
  try {
    await db()`INSERT INTO users (name, username, password_hash, role, work_days, start_time, end_time)
      VALUES (${name}, ${username}, ${hashPassword(password)}, 'staff', ${schedule.days}, ${schedule.start}, ${schedule.end})`;
  } catch (e) {
    if (isDuplicate(e)) return { error: "That username is already used." };
    throw e;
  }
  revalidatePath("/admin/staff");
  return { ok: `${name} can now log in as "${username}".` };
}

export async function updateStaff(form: FormData): Promise<Result> {
  await requireRole("admin");
  const schedule = readSchedule(form);
  if ("error" in schedule) return { error: schedule.error };
  const active = form.get("active") === "on";
  const password = String(form.get("password") ?? "");
  const bad = password ? passwordError(password) : null;
  if (bad) return { error: bad };
  const sql = db();
  const staffId = id(form);
  const queries = [
    sql`UPDATE users SET work_days = ${schedule.days}, start_time = ${schedule.start}, end_time = ${schedule.end},
      active = ${active} WHERE id = ${staffId} AND role = 'staff'`,
  ];
  if (password) {
    queries.push(sql`UPDATE users SET password_hash = ${hashPassword(password)}, failed_logins = 0, locked_until = NULL
      WHERE id = ${staffId} AND role = 'staff'`);
  }
  // A new password or a disabled account signs the staff out everywhere.
  if (password || !active) {
    queries.push(sql`DELETE FROM sessions s USING users u
      WHERE u.id = s.user_id AND u.id = ${staffId} AND u.role = 'staff'`);
  }
  await sql.transaction(queries);
  revalidatePath("/admin/staff");
  return { ok: "Saved." };
}

export async function changeMyPassword(form: FormData): Promise<Result> {
  const user = await requireRole("admin");
  const next = String(form.get("next") ?? "");
  const bad = passwordError(next);
  if (bad) return { error: bad };
  const sql = db();
  const [row] = await sql`SELECT password_hash FROM users WHERE id = ${user.id}`;
  if (!verifyPassword(String(form.get("current") ?? "").slice(0, 200), row.password_hash)) {
    return { error: "Your current password is wrong." };
  }
  await sql.transaction([
    sql`UPDATE users SET password_hash = ${hashPassword(next)} WHERE id = ${user.id}`,
    sql`DELETE FROM sessions WHERE user_id = ${user.id}`,
  ]);
  await startSession(user.id);
  return { ok: "Password changed." };
}

const newToken = () => "ATT-" + randomBytes(18).toString("base64url");

export async function createLocation(form: FormData): Promise<Result> {
  await requireRole("admin");
  const name = text(form, "name", 80);
  if (!name) return { error: "Enter the building's name." };
  try {
    await db()`WITH l AS (INSERT INTO locations (name) VALUES (${name}) RETURNING id)
      INSERT INTO qr_codes (location_id, kind, token)
      SELECT l.id, k.kind, k.token FROM l, (VALUES ('in', ${newToken()}), ('out', ${newToken()})) AS k(kind, token)`;
  } catch (e) {
    if (isDuplicate(e)) return { error: "There is already a building with that name." };
    throw e;
  }
  revalidatePath("/admin/locations");
  return { ok: `${name} added. Now set its position.` };
}

export async function updateLocation(form: FormData): Promise<Result> {
  await requireRole("admin");
  const name = text(form, "name", 80);
  const latText = text(form, "lat");
  const lngText = text(form, "lng");
  const lat = Number(latText), lng = Number(lngText), radius = Number(form.get("radius"));
  if (!name) return { error: "Enter the building's name." };
  if (!latText || !lngText || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    return { error: "Set the position: stand in the building and tap the button, or type the coordinates." };
  }
  if (!Number.isInteger(radius) || radius < 30 || radius > 2000) return { error: "Distance must be 30 to 2000 metres." };
  try {
    await db()`UPDATE locations SET name = ${name}, lat = ${lat}, lng = ${lng}, radius_m = ${radius} WHERE id = ${id(form)}`;
  } catch (e) {
    if (isDuplicate(e)) return { error: "There is already a building with that name." };
    throw e;
  }
  revalidatePath("/admin/locations");
  return { ok: "Saved." };
}

export async function replaceCodes(form: FormData): Promise<Result> {
  await requireRole("admin");
  const locationId = id(form);
  const sql = db();
  await sql.transaction([
    sql`UPDATE qr_codes SET active = false WHERE location_id = ${locationId} AND active`,
    sql`INSERT INTO qr_codes (location_id, kind, token)
      SELECT l.id, k.kind, k.token FROM locations l, (VALUES ('in', ${newToken()}), ('out', ${newToken()})) AS k(kind, token)
      WHERE l.id = ${locationId}`,
  ]);
  revalidatePath("/admin/locations");
  return { ok: "New codes are ready. Print them and take the old paper down." };
}
