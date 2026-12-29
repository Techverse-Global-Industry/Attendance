import Link from "next/link";
import { createLocation, replaceCodes, updateLocation } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PositionFields } from "@/components/PositionFields";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { TIME_ZONE } from "@/lib/logic";

export default async function Locations() {
  await requireRole("admin");
  const locations = await db()`
    SELECT l.*, (SELECT max(created_at) FROM qr_codes q WHERE q.location_id = l.id AND q.active) AS codes_since
    FROM locations l ORDER BY l.name`;
  return (
    <>
      <h1>Buildings &amp; QR codes</h1>
      {locations.map((l) => (
        <section key={l.id} className="card">
          <h2>{l.name}</h2>
          {l.lat === null && <p className="msg warn">Scanning is off until you set this building&apos;s position.</p>}
          <div className="pair">
            <ActionForm action={updateLocation} submit="Save building" className="stack">
              <input type="hidden" name="id" value={l.id} />
              <label>Name <input name="name" required maxLength={80} defaultValue={l.name} /></label>
              <PositionFields lat={l.lat} lng={l.lng} />
              <label>Allowed distance (metres) <input name="radius" type="number" min={30} max={2000} required defaultValue={l.radius_m} /></label>
            </ActionForm>
            <div className="stack">
              <h3>QR codes</h3>
              <p className="hint">In use since {l.codes_since?.toLocaleDateString("en-GB", { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" })}.</p>
              <Link className="button" href={`/print/${l.id}`}>Show and print IN / OUT</Link>
              <ActionForm action={replaceCodes} submit="Change the codes" buttonClass="quiet"
                confirm={`The paper now at ${l.name} will stop working at once. You must print the new codes.`}>
                <input type="hidden" name="id" value={l.id} />
              </ActionForm>
            </div>
          </div>
        </section>
      ))}
      <section className="card">
        <h2>Add a building</h2>
        <ActionForm action={createLocation} submit="Add building" className="stack" resetOnSuccess>
          <label>Name <input name="name" required maxLength={80} /></label>
        </ActionForm>
      </section>
    </>
  );
}
