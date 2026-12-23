"use client";

import Link from "next/link";
import { useBook, useNow } from "@/lib/book";
import { playLender, useSession, type LenderNo } from "@/lib/session";

/**
 * A practice run has one person playing four parts, so it says whose turn it is. It reads the turn
 * from the chain, so it's right after a reload too.
 */
export function NextStep({ here }: { here: "borrow" | "lend" }) {
  const session = useSession();
  const now = useNow();
  const book = useBook(session.status === "practice" ? session.cast[0].address : undefined).data;
  if (session.status !== "practice" || !book) return null;
  const me = session.cast[session.lender].address;
  const waiting = book.borrowed.filter((l) => l.status === 1 && l.due > now).at(-1);
  if (waiting) {
    const n = session.cast.findIndex((p) => p.address === waiting.lender) as LenderNo;
    if (here === "lend" && waiting.lender === me) return null;
    return (
      <Link className="btn btn-primary btn-wide" href={`/lend?loan=${waiting.id}`} onClick={() => playLender(n)}>
        Answer as Lender {n}
      </Link>
    );
  }
  const decided = new Set(book.borrowed.filter((l) => l.status !== 1).map((l) => l.lender));
  if (decided.size >= 3) {
    return <Link className="btn btn-primary btn-wide" href="/public">See what the public sees</Link>;
  }
  if (here === "borrow") return null;
  return <Link className="btn btn-primary btn-wide" href="/borrow">{book.line.open ? "Back to the borrower" : "Start as the borrower"}</Link>;
}
