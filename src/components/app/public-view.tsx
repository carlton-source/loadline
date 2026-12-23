"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getAddress, isAddress, type Address } from "viem";
import { useBook, useNow } from "@/lib/book";
import { fmtDay, short } from "@/lib/loan";
import { useNotes } from "@/lib/notes";
import { useSession } from "@/lib/session";
import { Hold } from "./hold";
import { Desk, Field, Row, Rows, Sight, TxLink, Waiting } from "./parts";
import { useNames } from "./shell";

const PUBLIC_WORD = ["", "Asked", "Decided", "Closed"];
const cipher = (handle: string) => <code title={handle}>{handle.slice(0, 10)}…</code>;

/** One borrower as a stranger sees them: read straight from the chain, with nothing decrypted. */
export function PublicView() {
  const session = useSession();
  const asked = useSearchParams().get("borrower");
  const mine = session.status === "practice" ? session.cast[0].address : session.status === "wallet" ? session.party.address : undefined;
  const who = asked && isAddress(asked) ? getAddress(asked) : mine;
  const names = useNames();
  const now = useNow();
  const { receipts } = useNotes();
  const book = useBook(who as Address | undefined);
  const loans = book.data?.borrowed ?? [];
  const line = book.data?.line;
  const decided = loans.filter((l) => l.decidedAt > 0);
  const practice = session.status === "practice" && who === mine;

  return (
    <Desk
      scene={<Hold limit={null} owed={null} boxes={[]} hidden sealed="Limit encrypted" />}
      panel={
        <>
          <h1>What everyone else sees</h1>
          {!who ? <p className="lead">Look up any borrower on Loadline. You’ll see that loans exist, and none of the numbers.</p>
            : !book.data ? <Waiting>Reading the chain</Waiting>
            : !line?.open ? <p className="lead">{practice ? "The borrower hasn’t opened a line yet." : `${short(who)} has no line on Loadline.`}</p>
            : (
              <>
                <p className="lead">
                  {decided.length > 1 ? `${decided.length} loans were decided. Nothing here says which ones paid out, or how much.` : "The chain shows that a line exists. Its numbers are encrypted."}
                </p>
                <Rows>
                  <Row name="Borrower">{short(who)}</Row>
                  <Row name="Limit">{cipher(line.limit)}</Row>
                  <Row name="Total owed">{cipher(line.drawn)}</Row>
                </Rows>
              </>
            )}
          {practice && decided.length > 2 && (
            <div className="stack">
              <h2>That’s the whole run</h2>
              <p className="quiet">You held three lenders to one limit, and none of them saw another’s loan. Go back and repay one to free up room.</p>
              <Link className="btn btn-primary btn-wide" href={`/borrow?loan=${decided.at(-1)?.id}`}>Repay as the borrower</Link>
              <Link className="btn btn-secondary btn-wide" href="/docs#refusal">Why the refusal doesn’t show</Link>
            </div>
          )}
          {practice && !line?.open && <Link className="btn btn-primary btn-wide" href="/borrow">Start as the borrower</Link>}
          <LookUp />
          <Sight hidden>Anyone can see who asked whom, and when. The amounts and the outcomes stay encrypted.</Sight>
        </>
      }
      below={loans.length > 0 && (
        <section className="manifest" aria-labelledby="manifest">
          <h2 id="manifest">Loans, as the chain stores them</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Lender</th>
                <th scope="col">Asked for</th>
                <th scope="col">Paid out</th>
                <th scope="col">Due</th>
                <th scope="col">State</th>
                <th scope="col">Transaction</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((l) => {
                const receipt = receipts.find((r) => r.loan === l.id && r.decided);
                return (
                  <tr key={l.id}>
                    <th scope="row">{names(l.lender)}</th>
                    <td data-label="Asked for">{cipher(l.principal)}</td>
                    <td data-label="Paid out">{l.decidedAt ? cipher(l.paidOut) : "Not yet"}</td>
                    <td data-label="Due">{fmtDay(l.due)}</td>
                    <td><span className="phase" data-phase="public">{l.status === 1 && l.due <= now ? "Expired" : PUBLIC_WORD[l.status]}</span></td>
                    <td data-label="Transaction">{receipt ? <TxLink hash={receipt.hash}>Check it</TxLink> : <span className="quiet">Not kept here</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    />
  );
}

function LookUp() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isAddress(text.trim())) return setError("Paste a wallet address. It starts with 0x.");
    router.push(`/public?borrower=${text.trim()}`, { scroll: false });
  };
  return (
    <details className="more">
      <summary>Look up another borrower</summary>
      <form onSubmit={submit} noValidate>
        <Field label="Borrower’s wallet address" name="borrower" value={text} error={error} placeholder="0x" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => { setText(e.target.value); setError(null); }} />
        <button className="btn btn-secondary btn-wide">Look them up</button>
      </form>
    </details>
  );
}
