"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Mark } from "@/components/mark";
import { Footer } from "@/components/site";
import { useBook, useNow } from "@/lib/book";
import { chain } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { short } from "@/lib/loan";
import { useNotes } from "@/lib/notes";
import { explorer } from "@/lib/run";
import { chooseAccount, leave, playLender, useSession, type LenderNo, type Session } from "@/lib/session";
import { Icon } from "./parts";

export function Shell({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 2, refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={client}>
      <Bar />
      <main className="app">{children}</main>
      <Footer />
    </QueryClientProvider>
  );
}

function Bar() {
  const session = useSession();
  const path = usePathname();
  return (
    <header className="bar">
      <Link href="/" className="bar-home" prefetch={false}>
        <Mark className="size-6" /> Loadline
      </Link>
      <nav aria-label="Look as">
        <ul className="switch">
          {session.status === "practice" ? <CastLinks session={session} path={path} /> : <SideLinks path={path} />}
        </ul>
      </nav>
      <Who session={session} />
    </header>
  );
}

function SideLinks({ path }: { path: string }) {
  return [["/borrow", "Borrow"], ["/lend", "Lend"], ["/public", "Public"]].map(([href, label]) => (
    <li key={href}>
      <Link href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>
    </li>
  ));
}

/** The same switch as the landing page, now over live wallets. A dot means someone is waiting on them. */
function CastLinks({ session, path }: { session: Extract<Session, { status: "practice" }>; path: string }) {
  const book = useBook(session.cast[0].address).data;
  const now = useNow();
  const waiting = new Set(book?.borrowed.filter((l) => l.status === 1 && l.due > now).map((l) => l.lender));
  const lenders: LenderNo[] = [1, 2, 3];
  return (
    <>
      <li>
        <Link href="/borrow" aria-current={path === "/borrow" ? "page" : undefined}>Borrower</Link>
      </li>
      {lenders.map((n) => {
        const called = waiting.has(session.cast[n].address);
        return (
          <li key={n}>
            <Link href="/lend" onClick={() => playLender(n)} aria-current={path === "/lend" && session.lender === n ? "page" : undefined}>
              Lender {n}
              {called && <i className="call"><span className="sr-only">, has a request waiting</span></i>}
            </Link>
          </li>
        );
      })}
      <li>
        <Link href="/public" aria-current={path === "/public" ? "page" : undefined}>Public</Link>
      </li>
    </>
  );
}

function Who({ session }: { session: Session }) {
  if (session.status === "loading") return <span className="who-gap" />;
  if (session.status === "none") return <span className="who-note">BSC testnet</span>;
  const practice = session.status === "practice";
  return (
    <>
      <button type="button" className="btn btn-secondary who" popoverTarget="who">
        {practice ? "Practice run" : short(session.party.address)}
      </button>
      <div id="who" popover="auto" className="who-menu">
        <h2>{practice ? "Your practice wallets" : `${session.walletName} wallet`}</h2>
        <ul>
          {(practice ? session.cast : [session.party]).map((p) => (
            <li key={p.address}>
              <span>{practice ? p.name : "Address"}</span>
              <a className="link" href={`${explorer}/address/${p.address}`} target="_blank" rel="noreferrer">
                {short(p.address)} <Icon name="out" />
              </a>
            </li>
          ))}
        </ul>
        <p className="quiet">
          {practice
            ? `Made in this browser, on ${chain.name}. Leaving forgets their keys. Their loans stay onchain.`
            : "Loadline only uses the test network."}
        </p>
        {!practice && <OtherAccount />}
        <button type="button" className="btn btn-secondary btn-wide" onClick={leave}>
          {practice ? "Leave this practice run" : "Disconnect"}
        </button>
      </div>
    </>
  );
}

export function OtherAccount() {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn btn-secondary btn-wide" onClick={() => { setError(null); chooseAccount().catch((e: unknown) => setError(explain(e))); }}>
        Use another account
      </button>
      {error && <p className="alert" role="alert">{error}</p>}
    </>
  );
}

/** What to call an address: its part in the practice run, a name given on this device, or its short form. */
export function useNames() {
  const session = useSession();
  const { names } = useNotes();
  return (address: string) =>
    (session.status === "practice" && session.cast.find((p) => p.address === address)?.name) || names[address.toLowerCase()] || short(address);
}
