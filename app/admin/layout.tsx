import Link from "next/link";
import { logout } from "../actions";
import { requireRole } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  return (
    <>
      <nav className="bar">
        <Link href="/admin">Attendance</Link>
        <Link href="/admin/staff">Staff</Link>
        <Link href="/admin/locations">Buildings &amp; QR</Link>
        <form action={logout}><button className="quiet">Log out</button></form>
      </nav>
      <main className="wide">{children}</main>
    </>
  );
}
