"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { scan } from "@/app/actions";

function getPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This phone cannot share its location."));
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(
      e.code === e.PERMISSION_DENIED
        ? "Location is blocked. Allow location for this site in your browser settings, then try again."
        : "Could not find your position. Turn on location (GPS) and try again.",
    )), { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  });
}

function Camera({ onCode, onError }: { onCode: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onCode, onError });
  useEffect(() => { callbacks.current = { onCode, onError }; });

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    const read = () => {
      const v = video.current;
      if (stopped || !v) return;
      if (v.videoWidth) {
        const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        context.drawImage(v, 0, 0, canvas.width, canvas.height);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
        if (found?.data) return callbacks.current.onCode(found.data);
      }
      timer = setTimeout(read, 150);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error("insecure");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        read();
      } catch (e) {
        if (stopped) return;
        callbacks.current.onError((e as Error).name === "NotAllowedError"
          ? "Camera is blocked. Allow the camera for this site in your browser settings, then try again."
          : "Could not open the camera. The site must be opened with https on a phone with a camera.");
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return <div className="camera"><video ref={video} muted playsInline /></div>;
}

export function Scanner({ kind }: { kind: "in" | "out" }) {
  const [state, setState] = useState<"idle" | "camera" | "sending">("idle");
  const [error, setError] = useState("");

  async function submit(token: string) {
    setState("sending");
    try {
      const { coords } = await getPosition();
      const result = await scan({ token, lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
      // On success the page refreshes itself and shows the next step.
      if (result.error) setError(result.error);
    } catch (e) {
      setError(e instanceof Error && e.message && !(e instanceof TypeError)
        ? e.message : "Could not reach the server. Check your internet and try again.");
    }
    setState("idle");
  }

  return (
    <div className="stack">
      {state === "camera" && (
        <>
          <Camera onCode={submit} onError={(m) => { setError(m); setState("idle"); }} />
          <p className="hint">Point the camera at the {kind.toUpperCase()} paper on the wall.</p>
          <button className="quiet" onClick={() => setState("idle")}>Cancel</button>
        </>
      )}
      {state === "sending" && <p className="msg" role="status">Code read. Checking that you are at the building…</p>}
      {error && <p className="msg bad" role="alert">{error}</p>}
      {state === "idle" && (
        <button className={`big ${kind}`} onClick={() => { setError(""); setState("camera"); }}>
          Scan {kind.toUpperCase()} code
        </button>
      )}
    </div>
  );
}
