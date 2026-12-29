import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PrintButton } from "@/components/PrintButton";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function Print({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const codes = await db()`
    SELECT q.kind, q.token, l.name FROM qr_codes q JOIN locations l ON l.id = q.location_id
    WHERE l.id = ${Number(id)} AND q.active ORDER BY q.kind`;
  if (!codes.length) notFound();
  const posters = await Promise.all(codes.map(async (c) => ({
    kind: c.kind as "in" | "out", name: c.name as string,
    svg: await QRCode.toString(c.token, { type: "svg", errorCorrectionLevel: "Q", margin: 4 }),
  })));
  return (
    <>
      <nav className="bar no-print"><Link href="/admin/locations">Back</Link><PrintButton /></nav>
      {posters.map((p) => (
        <section key={p.kind} className={`poster ${p.kind}`}>
          <h1>{p.kind.toUpperCase()}</h1>
          <div className="qr" role="img" aria-label={`${p.kind.toUpperCase()} QR code for ${p.name}`} dangerouslySetInnerHTML={{ __html: p.svg }} />
          <h2>{p.name}</h2>
          <p>{p.kind === "in" ? "Scan when you arrive" : "Scan when your work is done"}</p>
        </section>
      ))}
    </>
  );
}
