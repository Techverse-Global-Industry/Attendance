import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";

const COOKIE = "attendance_session";
const DAYS = 30;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export interface User { id: number; name: string; role: "admin" | "staff" }

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await db()`
    SELECT u.id, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hash(token)} AND s.expires_at > now() AND u.active`;
  return (user as User) ?? null;
});

export async function requireRole(role: User["role"]): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== role) redirect("/");
  return user;
}

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86_400_000);
  const sql = db();
  await sql.transaction([
    sql`DELETE FROM sessions WHERE expires_at < now()`,
    sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${hash(token)}, ${userId}, ${expires})`,
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db()`DELETE FROM sessions WHERE token_hash = ${hash(token)}`;
  jar.delete(COOKIE);
}
