/** The load line mark painted on a ship's side: a ring crossed by the limit. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="9" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M0 14h28" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}
