"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CUSDC_MOCK } from "@/lib/abi";
import type { Hex } from "viem";
import { useBook, useNow, useOpened, usePermit, usePurse, useReopen } from "@/lib/book";
import { chain, LOADLINE } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { fmtDay, phaseOf, type Loan, type Phase } from "@/lib/loan";
import { fmt } from "@/lib/money";
import { useSession, type Party } from "@/lib/session";
import { allow, forgive, fund, getDollars, refreshLimit, useTask, withdrawAsk } from "@/lib/task";
import type { Opened } from "@/lib/zama";
import { Receipts, Unlock } from "./borrow";
import { Hold, type Box } from "./hold";
import { Manifest } from "./manifest";
import { NextStep } from "./next-step";
import { Copy, Desk, Row, Rows, Sealed, Sight, Steps, Waiting } from "./parts";
import { OtherAccount, useNames } from "./shell";
import { Start, WalletNeeds } from "./start";

export function Lend() {
  const session = useSession();
  const invited = useSearchParams().get("loan");
  if (session.status === "loading") return <Desk scene={<Hold limit={null} owed={null} boxes={[]} hidden />} panel={<Waiting>Opening</Waiting>} />;
  if (session.status === "none") {
    return (
      <Desk
        scene={<Hold limit={null} owed={null} boxes={[]} hidden sealed="Limit encrypted" />}
        panel={
          <Start title={invited ? "You’ve been asked for a loan" : "Fund a request"}>
            {invited
              ? "The amounts are encrypted for one wallet. Connect the one this link was sent to."
              : "See the borrower’s limit and your own loan. If your loan would go over the limit, it pays out 0 and your money stays put."}
          </Start>
        }
      />
    );
  }
  const party = session.status === "practice" ? session.cast[session.lender] : session.party;
  return <LenderDesk key={party.address} party={party} chainOk={session.status === "practice" || session.chainId === chain.id} />;
}

function LenderDesk({ party, chainOk }: { party: Party; chainOk: boolean }) {
  const wanted = Number(useSearchParams().get("loan")) || undefined;
  const now = useNow();
  const names = useNames();
  const book = useBook(party.address);
  const permit = usePermit(party);
  const purse = usePurse(party.address);
  const loans = book.data?.lent ?? [];

  const selected =
    loans.find((l) => l.id === wanted) ?? loans.find((l) => l.status === 1 && l.due > now) ?? loans[0];
  const line = selected && book.data?.lines[selected.borrower];
  const opened = useOpened(
    party,
    [
      ...loans.flatMap((l) => (l.decidedAt ? [l.principal, l.owed, l.paidOut, l.outstanding] : [l.principal, l.owed])),
      ...(line ? [line.limit] : []),
    ].map((handle) => ({ handle, contract: LOADLINE })),
    permit,
  );
  const wallet = useOpened(party, purse.data ? [{ handle: purse.data.balance, contract: CUSDC_MOCK }] : [], permit);
  const { values } = opened;
  const limit = line ? (values[line.limit] ?? null) : null;
  const phase = (l: Loan) => phaseOf(l, values, now);

  // Their own loans to this borrower stand on the keel. Where they'd sit in the real stack would
  // give away what lies below, so the picture never hints at it.
  const boxes: Box[] = selected
    ? [
        ...[...loans].reverse().filter((l) => l.borrower === selected.borrower && phase(l) === "open").map((l) => ({
          id: l.id, title: "Your loan", amount: values[l.outstanding], size: values[l.outstanding], place: "hold" as const,
        })),
        ...(["waiting", "sealed", "refused"].includes(phase(selected)) && values[selected.owed] !== undefined
          ? [{
              id: selected.id,
              title: { waiting: "Asked of you", sealed: "Reading the result", refused: "Paid 0" }[phase(selected) as "waiting" | "sealed" | "refused"],
              amount: values[selected.owed], size: values[selected.owed], place: "crane" as const,
              look: phase(selected) === "refused" ? ("refused" as const) : ("plain" as const),
            }]
          : []),
      ]
    : [];

  const strangers = wanted !== undefined && book.data && !loans.some((l) => l.id === wanted);
  const panel = book.isError && !book.data ? (
    <>
      <h1>Can’t reach the test network</h1>
      <p className="lead">Nothing has been lost. We’ll keep trying.</p>
      <button type="button" className="btn btn-primary" onClick={() => book.refetch()}>Try again</button>
    </>
  ) : !book.data ? <Waiting>Reading the chain</Waiting>
    : strangers && party.kind === "wallet" ? (
      <>
        <h1>This request isn’t for this wallet</h1>
        <p className="lead">It was sent to another address. Pick that account, and this page will follow.</p>
        <OtherAccount />
      </>
    )
    : !selected ? <NoRequests party={party} />
    : permit === false ? <Unlock party={party} lender />
    : opened.error && values[selected.owed] === undefined ? (
      <>
        <h1>The request is still sealed</h1>
        <p className="lead">{explain(opened.error)}</p>
        <button type="button" className="btn btn-primary" onClick={() => opened.retry()}>Try again</button>
      </>
    )
    : (
      <Request
        key={selected.id} party={party} loan={selected} phase={phase(selected)} values={values}
        limit={limit} limitHandle={line?.limit} stale={!!line && opened.denied.includes(line.limit)}
        purse={purse.data && { allowed: purse.data.allowed, holds: /^0x0*$/.test(purse.data.balance) ? 0 : wallet.values[purse.data.balance] }}
      />
    );

  return (
    <Desk
      scene={<Hold limit={limit} owed={null} boxes={boxes} hidden sealed={selected ? "Limit sealed" : strangers ? "Limit encrypted" : "No request yet"} />}
      panel={
        <>
          <WalletNeeds party={party} chainOk={chainOk} gas={purse.data?.gas} />
          {panel}
        </>
      }
      below={
        <Manifest
          title="Loans asked of you" who="Borrower" columns={["You paid out", "Still owed to you"]} loans={loans} values={values} now={now}
          selected={selected?.id} href={(id) => `/lend?loan=${id}`} nameOf={(l) => names(l.borrower)}
        />
      }
    />
  );
}

function NoRequests({ party }: { party: Party }) {
  return (
    <>
      <h1>No requests yet</h1>
      <p className="lead">
        {party.kind === "practice" ? "Nobody has asked this lender for a loan." : "A borrower needs your address to ask you. Their request will appear here."}
      </p>
      {party.kind === "wallet" && <Copy text={party.address}>Copy your address</Copy>}
      <NextStep here="lend" />
    </>
  );
}

type Purse = { allowed: boolean; holds: number | undefined };

function Request({ party, loan, phase, values, limit, limitHandle, stale, purse }: {
  party: Party; loan: Loan; phase: Phase; values: Opened["values"]; limit: number | null; limitHandle?: Hex; stale: boolean; purse?: Purse;
}) {
  const names = useNames();
  const task = useTask();
  const who = names(loan.borrower);
  const principal = values[loan.principal];
  const owed = values[loan.owed];
  const val = (h: `0x${string}`) => (values[h] === undefined ? <Sealed /> : fmt(values[h]));

  const say: Record<Phase, { title: string; text: string }> = {
    waiting: { title: `${who} asks you for a loan`, text: "If it fits under their limit, it pays out in full. If not, it pays out 0 and your money stays put." },
    expired: { title: "This request has expired", text: "Its due date passed before you funded it. The borrower can ask again." },
    sealed: { title: "Reading the result", text: "The loan is decided. Only you and the borrower can open the outcome." },
    open: { title: `You paid out ${principal === undefined ? "" : fmt(principal)}`, text: "It fitted under their limit. Your loan now counts against it for every other lender." },
    refused: { title: "You paid 0", text: "This loan would have gone over their limit, so nothing left your wallet. From outside, it looks like any other loan." },
    repaid: { title: "Repaid", text: "The borrower has paid this loan back in full." },
    forgiven: { title: "Written off", text: "You gave up what was left of this loan." },
    withdrawn: { title: "Withdrawn", text: "This request was taken back before it was decided." },
  };
  const { title, text } = say[phase];

  const short = purse?.holds !== undefined && principal !== undefined ? Math.max(0, Math.ceil(principal - purse.holds)) : null;
  const go = async () => {
    const ok = await task.run([
      ...(short ? [{ label: `Get ${fmt(short)} test dollars`, do: async () => (await getDollars(party, short)).transactionHash }] : []),
      ...(purse?.allowed ? [] : [{ label: "Let Loadline send your test dollars", do: async () => (await allow(party)).transactionHash }]),
      { label: "Fund the loan onchain", do: async () => (await fund(party, loan.id)).transactionHash },
    ]);
    // On a phone the picture is above the button. Bring it back for the moment it answers.
    if (ok) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <>
      <h1>{title}</h1>
      <p className="lead">{text}</p>
      <Rows>
        <Row name={loan.decidedAt ? "You paid out" : "You send"}>{val(loan.decidedAt ? loan.paidOut : loan.principal)}</Row>
        {phase === "refused" ? <Row name="You were asked for">{val(loan.principal)}</Row> : (
          <Row name={loan.decidedAt ? "Still owed to you" : "You get back"}>{val(loan.decidedAt ? loan.outstanding : loan.owed)}</Row>
        )}
        <Row name="Due">{fmtDay(loan.due)}</Row>
        <Row name="Their limit">
          {stale ? <RefreshLimit party={party} loan={loan} limit={limitHandle} /> : limit === null ? <Sealed /> : fmt(limit)}
        </Row>
        <Row name="Owed to others"><span className="hidden-value">Hidden from you</span></Row>
        <Receipts loan={loan.id} />
      </Rows>
      {phase === "waiting" && (
        <>
          {purse?.holds !== undefined && <p className="quiet">You hold {fmt(purse.holds)} test dollars{short ? `, so the first step gets you ${fmt(short)} more` : ""}.</p>}
          <button type="button" className="btn btn-primary btn-wide" disabled={task.running || principal === undefined || short === null} onClick={go}>
            {task.running ? "Funding" : principal === undefined ? "Decrypting the request" : `Fund ${fmt(principal)}`}
          </button>
        </>
      )}
      <Steps task={task} />
      {phase === "sealed" ? <Waiting>Opening the outcome with your key</Waiting> : <NextStep here="lend" />}
      {phase === "open" && <WriteOff party={party} loan={loan} owed={values[loan.outstanding]} />}
      {phase === "waiting" && !task.running && (
        <button type="button" className="btn btn-quiet btn-wide" onClick={() => task.run([{ label: "Decline onchain", do: async () => (await withdrawAsk(party, loan.id)).transactionHash }])}>
          Decline it
        </button>
      )}
      <Sight hidden>
        {phase === "waiting" && owed !== undefined ? "You can’t see what they owe other lenders. The contract checks it without telling you." : "Other lenders can’t see this loan, and you can’t see theirs."}
      </Sight>
    </>
  );
}

/** Lowering a limit makes a new encrypted value, which past lenders have to ask to read. */
function RefreshLimit({ party, loan, limit }: { party: Party; loan: Loan; limit?: Hex }) {
  const task = useTask();
  const reopen = useReopen();
  const read = () =>
    task.run([
      { label: "Ask the contract for it", do: async () => (await refreshLimit(party, loan.borrower)).transactionHash },
      { label: "Open it with your key", do: () => reopen(party, { handle: limit!, contract: LOADLINE }) },
    ]);
  return (
    <>
      <button type="button" className="btn btn-secondary" disabled={task.running || !limit} onClick={read}>
        Read their new limit
      </button>
      <Steps task={task} />
    </>
  );
}

function WriteOff({ party, loan, owed }: { party: Party; loan: Loan; owed: number }) {
  const [sure, setSure] = useState(false);
  const task = useTask();
  return (
    <details className="more">
      <summary>Write it off</summary>
      <p className="quiet">You give up {fmt(owed)} for good, and the borrower gets that room back. This can’t be undone.</p>
      <label className="tick">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I’m giving up this money
      </label>
      <button
        type="button" className="btn btn-secondary btn-wide" disabled={!sure || task.running}
        onClick={() => task.run([{ label: "Write it off onchain", do: async () => (await forgive(party, loan.id)).transactionHash }])}
      >
        Write off {fmt(owed)}
      </button>
      <Steps task={task} />
    </details>
  );
}
