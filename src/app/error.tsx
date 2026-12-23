"use client";

import { useEffect } from "react";

export default function Crash({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="min-h-[70svh] px-(--gutter) py-12" role="alert">
      <h1 className="headline">This page stopped working</h1>
      <p className="mt-4 max-w-[60ch]">Anything already sent is safe onchain. Try again, and it will be read back from there.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
