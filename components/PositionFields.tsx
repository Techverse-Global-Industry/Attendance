"use client";

import { useState } from "react";

export function PositionFields({ lat, lng }: { lat: number | null; lng: number | null }) {
  const [value, setValue] = useState({ lat: lat?.toString() ?? "", lng: lng?.toString() ?? "" });
  const [message, setMessage] = useState("");

  function locate() {
    if (!navigator.geolocation) return setMessage("This device cannot share its location.");
    setMessage("Finding your position…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue({ lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) });
        const error = Math.round(coords.accuracy);
        setMessage(error > 50
          ? `Only precise to ${error} m. Use a phone with GPS, near a window, and try again.`
          : `Position found, precise to ${error} m. Save to keep it.`);
      },
      () => setMessage("Could not get your position. Allow location for this site and try again."),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  return (
    <div className="stack">
      <div className="row">
        <label>Latitude
          <input name="lat" inputMode="text" required value={value.lat} onChange={(e) => setValue({ ...value, lat: e.target.value })} />
        </label>
        <label>Longitude
          <input name="lng" inputMode="text" required value={value.lng} onChange={(e) => setValue({ ...value, lng: e.target.value })} />
        </label>
      </div>
      <button type="button" className="quiet" onClick={locate}>I am in the building: use my position</button>
      {message && <p className="hint" role="status">{message}</p>}
    </div>
  );
}
