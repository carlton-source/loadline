"use client";

import { useId, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { explorer } from "@/lib/run";
import type { Task } from "@/lib/task";
import { IDLE, loadingState, onLoading } from "@/lib/zama-key";

// The controls every screen shares. Drawn once, so things that look alike act alike.

/** Our own marks, drawn at one weight to sit beside Commissioner. */
export function Icon({ name }: { name: "check" | "cross" | "dot" | "spin" | "out" | "copy" | "eye" | "hidden" }) {
  const paths = {
    check: "M3.5 8.5 6.5 11.5 12.5 4.5",
    cross: "M4 4l8 8M12 4l-8 8",
    dot: "M8 7.9v.2",
    spin: "M8 2a6 6 0 1 1-6 6",
    out: "M6 4h6v6M12 4 4 12",
    copy: "M5.5 5.5h7v7h-7zM3.5 10.5v-7h7",
    eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 6.5v3",
    hidden: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM3 13 13 3",
  };
  return (
    <svg className="icon" data-icon={name} viewBox="0 0 16 16" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function Field({ label, hint, error, unit, className, ...input }: { label: string; hint?: ReactNode; error?: string | null; unit?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-box" data-big={unit !== undefined}>
        <input id={id} aria-invalid={!!error} aria-describedby={`${id}-note`} autoComplete="off" className={className} {...input} />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      <p id={`${id}-note`} className="field-note" data-error={!!error} aria-live="polite">
        {error ?? hint}
      </p>
    </div>
  );
}

/** Money is typed, not spun: a text field with a number pad, tidied when you leave it. */
export function Amount(props: Omit<ComponentProps<typeof Field>, "unit" | "type">) {
  return <Field unit="test dollars" inputMode="decimal" enterKeyHint="done" maxLength={16} {...props} />;
}

export function Rows({ children }: { children: ReactNode }) {
  return <dl className="rows">{children}</dl>;
}
export function Row({ name, children, note }: { name: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        {children}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

/** A value on its way from the chain to this screen. */
export const Sealed = ({ children = "Decrypting" }: { children?: string }) => <span className="sealed">{children}</span>;

const STATE_WORD = { next: "to do", now: "in progress", done: "done", failed: "stopped" };

export function Steps({ task }: { task: Task }) {
  const loading = useSyncExternalStore(onLoading, loadingState, () => IDLE);
  const fetching = loading.key !== null ? `the key, ${Math.round(loading.key * 100)}%` : loading.code ? "the encryption code" : null;
  return (
    <div role="status">
      {task.steps.length > 0 && (
        <ol className="steps">
          {task.steps.map((step) => (
            <li key={step.label} data-state={step.state}>
              <Icon name={step.state === "done" ? "check" : step.state === "failed" ? "cross" : step.state === "now" ? "spin" : "dot"} />
              <span>
                {step.label}
                <span className="sr-only">, {STATE_WORD[step.state]}</span>
                {step.state === "now" && fetching && step.label.startsWith("Encrypt") && (
                  <small aria-hidden="true">Fetching {fetching}. Only this once.</small>
                )}
              </span>
              {step.hash && <TxLink hash={step.hash} />}
            </li>
          ))}
        </ol>
      )}
      {task.error && <p className="alert">{task.error}</p>}
    </div>
  );
}

export const TxLink = ({ hash, children = "Receipt" }: { hash: string; children?: ReactNode }) => (
  <a className="link" href={`${explorer}/tx/${hash}`} target="_blank" rel="noreferrer">
    {children} <Icon name="out" />
  </a>
);

export function Copy({ text, children }: { text: string; children: ReactNode }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  return (
    <button
      type="button"
      className="btn btn-secondary btn-icon"
      onClick={async () => {
        setCopied(await navigator.clipboard.writeText(text).then(() => "yes" as const, () => "no" as const));
        setTimeout(() => setCopied(null), 2_000);
      }}
    >
      <Icon name={copied === "yes" ? "check" : "copy"} />
      <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy" : children}</span>
    </button>
  );
}

/** Who can read this. One plain line, on every screen that shows an amount. */
export const Sight = ({ hidden = false, children }: { hidden?: boolean; children: ReactNode }) => (
  <p className="sight">
    <Icon name={hidden ? "hidden" : "eye"} />
    <span>{children}</span>
  </p>
);

export function Desk({ scene, panel, below }: { scene: ReactNode; panel: ReactNode; below?: ReactNode }) {
  return (
    <>
      <div className="desk">
        {scene}
        <section className="panel">{panel}</section>
      </div>
      {below}
    </>
  );
}

export const Waiting = ({ children }: { children: ReactNode }) => (
  <p className="waiting" role="status">
    <Icon name="spin" /> {children}
  </p>
);
