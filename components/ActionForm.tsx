"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/app/actions";

interface Props {
  action: (form: FormData) => Promise<Result>;
  children: ReactNode;
  submit: string;
  /** Ask for a second tap before running. */
  confirm?: string;
  resetOnSuccess?: boolean;
  className?: string;
  buttonClass?: string;
}

export function ActionForm({ action, children, submit, confirm, resetOnSuccess, className, buttonClass }: Props) {
  const [result, setResult] = useState<Result>({});
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (confirm && !asking) return setAsking(true);
        setAsking(false);
        setResult({});
        start(async () => {
          try {
            const r = await action(new FormData(form));
            setResult(r ?? {});
            if (r?.ok && resetOnSuccess) form.reset();
          } catch (error) {
            // Next.js uses thrown errors to redirect; those must pass through.
            if (String((error as { digest?: string })?.digest).startsWith("NEXT_")) throw error;
            setResult({ error: "Could not reach the server. Check your internet and try again." });
          }
        });
      }}
    >
      {children}
      {asking && <p className="msg warn" role="alert">{confirm}</p>}
      <div className="row">
        <button className={buttonClass} disabled={pending}>
          {pending ? "Please wait…" : asking ? "Yes, continue" : submit}
        </button>
        {asking && <button type="button" className="quiet" onClick={() => setAsking(false)}>Cancel</button>}
      </div>
      <p aria-live="polite" className={result.error ? "msg bad" : result.ok ? "msg good" : "sr"}>
        {result.error ?? result.ok ?? ""}
      </p>
    </form>
  );
}
