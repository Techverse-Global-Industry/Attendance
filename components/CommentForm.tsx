"use client";

import { saveComment } from "@/app/actions";
import { ActionForm } from "./ActionForm";

const noPaste = {
  onPaste: (e: React.ClipboardEvent) => e.preventDefault(),
  onDrop: (e: React.DragEvent) => e.preventDefault(),
  autoComplete: "off",
};

export function CommentForm({ kind }: { kind: "in" | "out" }) {
  const isIn = kind === "in";
  return (
    <ActionForm action={saveComment} submit={isIn ? "Save my plan" : "Save and finish"} className="stack">
      <input type="hidden" name="kind" value={kind} />
      <label>
        {isIn ? "Location you will work at" : "Location you cleaned"}
        <input name="location" required maxLength={200} {...noPaste} />
      </label>
      <label>
        {isIn ? "Rooms you plan to clean today" : "Rooms you cleaned today"}
        <textarea name="rooms" required rows={5} maxLength={1000} {...noPaste} />
      </label>
      <p className="hint">Type it yourself; pasting is off. You cannot change it after saving.</p>
    </ActionForm>
  );
}
