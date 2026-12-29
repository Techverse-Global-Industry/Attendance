// Creates the tables, the two buildings with their QR codes, and the first admin.
// Safe to run again: anything that already exists is left alone.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { hashPassword } from "../lib/password.mjs";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Put it in .env.local");
const sql = neon(process.env.DATABASE_URL);

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
const statements = schema.split(";").map((s) => s.trim()).filter(Boolean);
await sql.transaction(statements.map((s) => sql.query(s)));

for (const name of ["Tanto Terrain", "Sekandji"]) {
  await sql`INSERT INTO locations (name) VALUES (${name}) ON CONFLICT DO NOTHING`;
}
for (const { id } of await sql`SELECT id FROM locations`) {
  for (const kind of ["in", "out"]) {
    await sql`INSERT INTO qr_codes (location_id, kind, token)
      VALUES (${id}, ${kind}, ${"ATT-" + randomBytes(18).toString("base64url")}) ON CONFLICT DO NOTHING`;
  }
}

const [admin] = await sql`SELECT 1 FROM users WHERE role = 'admin'`;
if (admin) {
  console.log("Database ready. An admin already exists.");
} else {
  const password = randomBytes(9).toString("base64url");
  await sql`INSERT INTO users (name, username, password_hash, role)
    VALUES ('Admin', 'admin', ${hashPassword(password)}, 'admin')`;
  console.log(`Database ready.\nAdmin username: admin\nAdmin password: ${password}\nChange it after your first login.`);
}
