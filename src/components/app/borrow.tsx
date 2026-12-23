"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getAddress, isAddress } from "viem";
import { CUSDC_MOCK } from "@/lib/abi";
import { useBook, useNow, useOpened, usePermit, usePermitGranted, usePurse } from "@/lib/book";
import { chain, LOADLINE } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { fmtDay, phaseOf, type Loan, type Phase } from "@/lib/loan";
import { fmt, parseUsd } from "@/lib/money";
import { nameAddress, useNotes } from "@/lib/notes";
import { useSession, type Party } from "@/lib/session";
import { allow, ask, getDollars, lowerLimit, openLine, repay, useTask, withdrawAsk } from "@/lib/task";
import { encrypt, grantPermit, warmUp, type Opened } from "@/lib/zama";
import { Hold, type Box } from "./hold";
import { Manifest } from "./manifest";
import { NextStep } from "./next-step";
import { Amount, Copy, Desk, Field, Row, Rows, Sealed, Sight, Steps, TxLink, Waiting } from "./parts";
import { useNames } from "./shell";
import { Start, WalletNeeds } from "./start";

const FEE = 0.04;
const DAY = 86_400;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function Borrow() {
  const session = useSession();
  if (session.status === "loading") return <Desk scene={<Hold limit={null} owed={null} boxes={[]} />} panel={<Waiting>Opening</Waiting>} />;
  if (session.status === "none") {
    return (
      <Desk
        scene={<Hold limit={null} owed={null} boxes={[]} sealed="No line yet" />}
        panel={<Start title="Open a debt line">Set the most you’ll ever owe. Each lender checks against it, and none of them sees another’s loan.</Start>}
      />
    );
  }
  const party = session.status === "practice" ? session.cast[0] : session.party;
  return <BorrowerDesk key={party.address} party={party} chainOk={session.status === "practice" || session.chainId === chain.id} />;
}

type Draft = { amount: number; size: number; name: string } | null;

function BorrowerDesk({ party, chainOk }: { party: Party; chainOk: boolean }) {
  const params = useSearchParams();
  const selectedId = Number(params.get("loan")) || undefined;
  const now = useNow();
  const names = useNames();
  const book = useBook(party.address);
  const permit = usePermit(party);
  const purse = usePurse(party.address);
  const [draft, setDraft] = useState<Draft>(null);
  const [draftLimit, setDraftLimit] = useState<number | null>(party.kind === "practice" ? 50_000 : null);

  const line = book.data?.line;
  const loans = book.data?.borrowed ?? [];
  const sealed = [
    ...(line?.open ? [line.limit, line.drawn] : []),
    ...loans.flatMap((l) => (l.decidedAt ? [l.principal, l.owed, l.paidOut, l.outstanding] : l.status === 1 ? [l.principal, l.owed] : [])),
  ].map((handle) => ({ handle, contract: LOADLINE }));
  const opened = useOpened(party, sealed, permit);
  const { values } = opened;
  useEffect(() => warmUp(party), [party]);

  const limit = line?.open ? (values[line.limit] ?? null) : null;
  const owed = line?.open ? (values[line.drawn] ?? null) : null;
  const room = limit === null || owed === null ? null : Math.max(0, limit - owed);
  const selected = loans.find((l) => l.id === selectedId);

  const phase = (l: Loan) => phaseOf(l, values, now);
  const standing: Box[] = [...loans].reverse().filter((l) => phase(l) === "open").map((l) => ({
    id: l.id, title: names(l.lender), amount: values[l.outstanding], size: values[l.outstanding], place: "hold",
  }));
  // The crane holds one loan: the one being looked at if it isn't aboard, or else the newest waiting.
  // A refusal only hangs there while someone is looking at it.
  const hangs = (l?: Loan) => l && ["waiting", "refused"].includes(phase(l)) && values[l.owed] !== undefined;
  const hung = hangs(selected) ? selected : selected ? undefined : loans.find((l) => phase(l) === "waiting" && hangs(l));
  const over = !!draft && room !== null && draft.size > room;
  const drafted = draft && room !== null && !selected && !(over && hung);
  const boxes: Box[] = [
    ...standing,
    ...(drafted ? [{ id: "draft", title: draft.name, note: ", not sent", amount: draft.amount, size: draft.size, place: "hold" as const, look: over ? "over" as const : "draft" as const }] : []),
    ...(hung ? [{
      id: hung.id,
      title: names(hung.lender), note: phase(hung) === "refused" ? ": paid 0" : ", waiting",
      amount: values[hung.owed], size: values[hung.owed], place: "crane" as const, look: phase(hung) === "refused" ? "refused" as const : "plain" as const,
    }] : []),
  ];

  const needsPermit = line?.open && permit === false;
  const panel = book.isError && !book.data ? (
    <>
      <h1>Can’t reach the test network</h1>
      <p className="lead">Your line is safe onchain. We’ll keep trying.</p>
      <button type="button" className="btn btn-primary" onClick={() => book.refetch()}>Try again</button>
    </>
  ) : !line ? <Waiting>Reading the chain</Waiting>
    : !line.open ? <OpenLine party={party} typed={setDraftLimit} />
    : needsPermit ? <Unlock party={party} />
    : opened.error && limit === null ? (
      <>
        <h1>Your numbers are still sealed</h1>
        <p className="lead">{explain(opened.error)}</p>
        <button type="button" className="btn btn-primary" onClick={() => opened.retry()}>Try again</button>
      </>
    )
    : selected ? <LoanPanel key={selected.id} party={party} loan={selected} phase={phase(selected)} values={values} balance={purse.data} />
    : <Ask party={party} loans={loans} room={room} limit={limit} owed={owed} preview={setDraft} />;

  return (
    <Desk
      scene={
        <Hold
          limit={limit} owed={owed} boxes={boxes}
          draftLimit={line && !line.open ? draftLimit : null}
          sealed={!line ? "" : line.open ? "Limit sealed" : "Your limit goes here"}
        />
      }
      panel={
        <>
          <WalletNeeds party={party} chainOk={chainOk} gas={purse.data?.gas} />
          {panel}
        </>
      }
      below={
        <Manifest
          title="Your loans" who="Lender" columns={["Received", "Still owed"]} loans={loans} values={values} now={now}
          selected={selectedId} href={(id) => `/borrow?loan=${id}`} nameOf={(l) => names(l.lender)}
        />
      }
    />
  );
}

function OpenLine({ party, typed }: { party: Party; typed: (usd: number | null) => void }) {
  const [text, setText] = useState(party.kind === "practice" ? "50,000" : "");
  const [error, setError] = useState<string | null>(null);
  const task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const usd = parseUsd(text);
    if (usd === null) {
      setError("Type an amount above 0, such as 50,000.");
      return input.current?.focus();
    }
    let sealed: Awaited<ReturnType<typeof encrypt>>;
    await task.run([
      { label: "Encrypt your limit in this browser", do: async () => void (sealed = await encrypt(party, [usd])) },
      { label: "Open the line onchain", do: async () => (await openLine(party, sealed.encryptedValues[0], sealed.inputProof)).transactionHash },
    ]);
  };
  return (
    <form onSubmit={submit} noValidate>
      <h1>Set your limit</h1>
      <p className="lead">The most you can owe every lender on Loadline, added together.</p>
      <Amount
        label="Your limit" name="limit" value={text} error={error} ref={input} disabled={task.running}
        hint="You can lower it later. You can never raise it, so lenders can rely on it."
        onChange={(e) => { setText(e.target.value); setError(null); typed(parseUsd(e.target.value)); }}
        onBlur={() => { const usd = parseUsd(text); if (usd) setText(fmt(usd)); }}
      />
      <button className="btn btn-primary btn-wide" disabled={task.running}>{task.running ? "Opening your line" : "Open the line"}</button>
      <Steps task={task} />
      <Sight>Only you and lenders you ask will be able to read it.</Sight>
    </form>
  );
}

export function Unlock({ party, lender = false }: { party: Party; lender?: boolean }) {
  const granted = usePermitGranted();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <h1>Read your numbers</h1>
      <p className="lead">
        {lender ? "The request is encrypted for your wallet." : "Your limit and loans are encrypted for your wallet."} Sign once to read them in this browser. It’s free and moves nothing.
      </p>
      <button
        type="button" className="btn btn-primary btn-wide" disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          await grantPermit(party).then(() => granted(party), (e: unknown) => setError(explain(e)));
          setBusy(false);
        }}
      >
        {busy ? "Check your wallet" : "Sign to read"}
      </button>
      {error && <p className="alert" role="alert">{error}</p>}
      <Sight>The permission lasts 30 days and stays on this device.</Sight>
    </>
  );
}

// The third one is past the limit on purpose. After it, one that fits what's left.
const PRACTICE_ASKS = [20_000, 18_000, 18_000];
const PRACTICE_AFTER = 10_000;

function Ask({ party, loans, room, limit, owed, preview }: { party: Party; loans: Loan[]; room: number | null; limit: number | null; owed: number | null; preview: (d: Draft) => void }) {
  const session = useSession();
  const router = useRouter();
  const names = useNames();
  const cast = session.status === "practice" ? session.cast : null;
  const asked = new Set(loans.map((l) => l.lender));
  // In a practice run the form is ready to send: the next lender, and an amount that tells the story.
  const unasked = cast ? cast.findIndex((p, i) => i > 0 && !asked.has(p.address)) : -1;
  const nextUp = unasked > 0 ? unasked : 3;
  const first = !cast ? 0 : unasked > 0 ? PRACTICE_ASKS[unasked - 1] : PRACTICE_AFTER;
  const [lender, setLender] = useState(cast ? cast[nextUp].address : "");
  const [name, setName] = useState("");
  const [receive, setReceive] = useState(first ? fmt(first) : "");
  const [back, setBack] = useState(first ? fmt(first * (1 + FEE)) : "");
  const [backTouched, setBackTouched] = useState(false);
  const [due, setDue] = useState(() => isoDay(Date.now() + 30 * DAY * 1000));
  const [tomorrow] = useState(() => isoDay(Date.now() + DAY * 1000));
  const [errors, setErrors] = useState<{ lender?: string; receive?: string; back?: string; due?: string }>({});
  const task = useTask();
  const form = useRef<HTMLFormElement>(null);

  const usd = parseUsd(receive);
  const usdBack = parseUsd(back);
  const who = name.trim() || (isAddress(lender) ? names(lender) : "Lender");
  useEffect(() => {
    preview(usd && usdBack ? { amount: usdBack, size: usdBack, name: who } : null);
    return () => preview(null);
  }, [usd, usdBack, who, preview]);

  const after = room === null || !usdBack ? null : room - usdBack;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (!isAddress(lender)) found.lender = "Paste the lender’s wallet address. It starts with 0x.";
    else if (getAddress(lender) === party.address) found.lender = "That’s your own address. Paste the lender’s.";
    if (!usd) found.receive = "Type an amount above 0.";
    if (!usdBack) found.back = "Type what you’ll pay back.";
    else if (usd && usdBack < usd) found.back = "This has to be at least what you receive.";
    if (!due || due < tomorrow) found.due = "Pick tomorrow or later.";
    setErrors(found);
    const bad = Object.keys(found)[0];
    if (bad) return (form.current?.elements.namedItem(bad) as HTMLElement | null)?.focus();
    const to = getAddress(lender);
    if (name.trim()) nameAddress(to, name);
    let sealed: Awaited<ReturnType<typeof encrypt>>;
    let id = 0;
    const ok = await task.run([
      { label: "Encrypt both amounts in this browser", do: async () => void (sealed = await encrypt(party, [usd!, usdBack!])) },
      {
        label: `Send the request to ${who}`,
        do: async () => {
          const dueAt = Math.floor(Date.parse(`${due}T23:59:00Z`) / 1000);
          const sent = await ask(party, to, dueAt, sealed.encryptedValues[0], sealed.encryptedValues[1], sealed.inputProof);
          id = sent.id;
          return sent.hash;
        },
      },
    ]);
    if (ok) router.push(`/borrow?loan=${id}`, { scroll: false });
  };

  return (
    <>
      <form ref={form} onSubmit={submit} noValidate>
        <h1>Ask a lender</h1>
        {cast ? (
          <fieldset className="field" disabled={task.running}>
            <legend>Lender</legend>
            <div className="chips">
              {cast.slice(1).map((p) => (
                <label key={p.address}>
                  <input type="radio" name="lender" value={p.address} checked={lender === p.address} onChange={() => setLender(p.address)} />
                  <span>{p.name.replace("Lender ", "")}<span className="sr-only"> {p.name}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <Names lender={lender} setLender={(v) => { setLender(v); setName(""); setErrors({ ...errors, lender: undefined }); }} name={name} setName={setName} error={errors.lender} busy={task.running} />
        )}
        <Amount
          label="You receive" name="receive" value={receive} error={errors.receive} disabled={task.running}
          onChange={(e) => {
            const next = parseUsd(e.target.value);
            setReceive(e.target.value);
            if (!backTouched) setBack(next ? fmt(next * (1 + FEE)) : "");
            setErrors({ ...errors, receive: undefined, back: undefined });
          }}
          onBlur={() => usd && setReceive(fmt(usd))}
        />
        <div className="pair">
          <Amount
            label="You pay back" name="back" value={back} error={errors.back} disabled={task.running}
            onChange={(e) => { setBack(e.target.value); setBackTouched(true); setErrors({ ...errors, back: undefined }); }}
            onBlur={() => usdBack && setBack(fmt(usdBack))}
          />
          <Field label="Due" type="date" name="due" value={due} min={tomorrow} error={errors.due} disabled={task.running} onChange={(e) => { setDue(e.target.value); setErrors({ ...errors, due: undefined }); }} />
        </div>
        <p className="fit" data-fits={after === null ? undefined : after >= 0} aria-live="polite">
          {room === null ? <Sealed>Reading your line</Sealed>
            : after === null ? <>You have <b>{fmt(room)}</b> of room.</>
            : after >= 0 ? <>It fits. <b>{fmt(after)}</b> of room left after it.</>
            : <>It’s <b>{fmt(-after)}</b> over your limit, so it would pay out 0. You can still send it{cast ? " and see what happens" : ""}.</>}
        </p>
        <button className="btn btn-primary btn-wide" disabled={task.running}>
          {task.running ? "Sending" : isAddress(lender) && usd ? `Ask ${who} for ${fmt(usd)}` : "Send the request"}
        </button>
        <Steps task={task} />
        <Sight>This lender will read these amounts and your limit. Nobody else will.</Sight>
      </form>
      {limit !== null && owed !== null && <Lower party={party} limit={limit} owed={owed} />}
    </>
  );
}

function Names({ lender, setLender, name, setName, error, busy }: { lender: string; setLender: (v: string) => void; name: string; setName: (v: string) => void; error?: string; busy: boolean }) {
  const { names } = useNotes();
  const known = Object.entries(names);
  return (
    <>
      <Field
        label="Lender’s wallet address" name="lender" value={lender} error={error} disabled={busy} list="known-lenders" placeholder="0x"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setLender(e.target.value.trim())}
      />
      <datalist id="known-lenders">{known.map(([address, label]) => <option key={address} value={address}>{label}</option>)}</datalist>
      {isAddress(lender) && !names[lender.toLowerCase()] && (
        <Field label="Name them (optional)" name="name" value={name} disabled={busy} maxLength={40} hint="Only saved on this device." onChange={(e) => setName(e.target.value)} />
      )}
    </>
  );
}

function Lower({ party, limit, owed }: { party: Party; limit: number; owed: number }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const task = useTask();
  const usd = parseUsd(text);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!usd || usd >= limit) return setError(`Type an amount below ${fmt(limit)}.`);
    let sealed: Awaited<ReturnType<typeof encrypt>>;
    const ok = await task.run([
      { label: "Encrypt the new limit", do: async () => void (sealed = await encrypt(party, [usd])) },
      { label: "Lower it onchain", do: async () => (await lowerLimit(party, sealed.encryptedValues[0], sealed.inputProof)).transactionHash },
    ]);
    if (ok) setText("");
  };
  return (
    <details className="more">
      <summary>Lower your limit</summary>
      <form onSubmit={submit} noValidate>
        <Amount
          label="New limit" name="lower" value={text} error={error} disabled={task.running} onChange={(e) => { setText(e.target.value); setError(null); }}
          hint={usd && usd < owed ? `You owe ${fmt(owed)}. No new loan will fit until you’re under ${fmt(usd)}.` : "This can’t be undone. Lenders you already asked have to refresh to read it."}
        />
        <button className="btn btn-secondary btn-wide" disabled={task.running}>{usd && usd < limit ? `Lower it to ${fmt(usd)} for good` : "Lower it for good"}</button>
        <Steps task={task} />
      </form>
    </details>
  );
}

export function Receipts({ loan }: { loan: number }) {
  const receipts = useNotes().receipts.filter((r) => r.loan === loan);
  if (receipts.length === 0) return null;
  return <Row name="Receipts">{receipts.map((r) => <TxLink key={r.hash} hash={r.hash}>{r.what}</TxLink>)}</Row>;
}

const SAY: Record<Phase, (who: string) => { title: string; text: string }> = {
  waiting: (who) => ({ title: `Waiting for ${who}`, text: "Nothing moves until they fund it." }),
  expired: () => ({ title: "This request has expired", text: "Its due date passed before it was funded. Withdraw it, or ask again with a later date." }),
  sealed: () => ({ title: "Reading the result", text: "The loan is decided. Its outcome is encrypted for you and this lender." }),
  open: (who) => ({ title: `${who} paid out`, text: "The money is in your wallet, and your line carries the loan." }),
  refused: (who) => ({ title: `${who} paid 0`, text: "It didn’t go through, and you owe nothing. Most often it means the loan was larger than your room." }),
  repaid: () => ({ title: "Repaid", text: "You owe nothing on this loan, and its room is free again." }),
  forgiven: (who) => ({ title: "Written off", text: `${who} gave up what was left. Its room is free again.` }),
  withdrawn: () => ({ title: "Withdrawn", text: "This request was taken back before it was decided." }),
};

function LoanPanel({ party, loan, phase, values, balance }: { party: Party; loan: Loan; phase: Phase; values: Opened["values"]; balance?: { balance: `0x${string}`; allowed: boolean } }) {
  const names = useNames();
  const task = useTask();
  const who = names(loan.lender);
  const { title, text } = SAY[phase](who);
  const val = (h: `0x${string}`) => (values[h] === undefined ? <Sealed /> : fmt(values[h]));
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/lend?loan=${loan.id}`;
  return (
    <>
      <h1>{title}</h1>
      <p className="lead">{text}</p>
      <Rows>
        <Row name={loan.decidedAt ? "You received" : "You’d receive"}>{loan.decidedAt ? val(loan.paidOut) : val(loan.principal)}</Row>
        {phase === "refused" ? <Row name="You asked for">{val(loan.principal)}</Row> : <Row name={loan.decidedAt ? "Still owed" : "You’d pay back"}>{val(loan.decidedAt ? loan.outstanding : loan.owed)}</Row>}
        <Row name="Due">{fmtDay(loan.due)}</Row>
        <Receipts loan={loan.id} />
      </Rows>
      {phase === "waiting" && party.kind === "wallet" && (
        <div className="stack">
          <p className="quiet">Send them this link. It opens your request, and only their wallet can read it.</p>
          <Copy text={link}>Copy the link</Copy>
        </div>
      )}
      <NextStep here="borrow" />
      {phase === "open" && <Repay party={party} loan={loan} owed={values[loan.outstanding]} purse={balance} />}
      {(phase === "waiting" || phase === "expired") && (
        <button
          type="button" className="btn btn-secondary btn-wide" disabled={task.running}
          onClick={() => task.run([{ label: "Withdraw the request", do: async () => (await withdrawAsk(party, loan.id)).transactionHash }])}
        >
          Withdraw this request
        </button>
      )}
      <Steps task={task} />
      <Sight>{who} can read this loan and your limit. Nobody else can.</Sight>
      <Link className="back" href="/borrow" scroll={false}>Ask another lender</Link>
    </>
  );
}

function Repay({ party, loan, owed, purse }: { party: Party; loan: Loan; owed: number; purse?: { balance: `0x${string}`; allowed: boolean } }) {
  const [text, setText] = useState(fmt(owed));
  const [error, setError] = useState<string | null>(null);
  const task = useTask();
  const wallet = useOpened(party, purse ? [{ handle: purse.balance, contract: CUSDC_MOCK }] : [], true);
  const holds = purse ? (wallet.values[purse.balance] ?? 0) : 0;
  const usd = parseUsd(text);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!usd || usd > owed) return setError(`Type an amount up to ${fmt(owed)}.`);
    if (!purse || wallet.busy) return setError("Still reading your balance. Try again in a moment.");
    let sealed: Awaited<ReturnType<typeof encrypt>>;
    await task.run([
      ...(holds < usd ? [{ label: `Get ${fmt(Math.ceil(usd - holds))} more test dollars`, do: async () => (await getDollars(party, Math.ceil(usd - holds))).transactionHash }] : []),
      ...(purse.allowed ? [] : [{ label: "Let Loadline move your test dollars", do: async () => (await allow(party)).transactionHash }]),
      { label: "Encrypt the amount", do: async () => void (sealed = await encrypt(party, [usd])) },
      { label: "Repay onchain", do: async () => (await repay(party, loan.id, sealed.encryptedValues[0], sealed.inputProof)).transactionHash },
    ]);
  };
  return (
    <details className="more">
      <summary>Repay</summary>
      <form onSubmit={submit} noValidate>
        <Amount label="Amount" name="repay" value={text} error={error} disabled={task.running} hint={usd ? `Frees ${fmt(Math.min(usd, owed))} of room.` : undefined} onChange={(e) => { setText(e.target.value); setError(null); }} />
        <button className="btn btn-secondary btn-wide" disabled={task.running}>{task.running ? "Repaying" : usd ? `Repay ${fmt(usd)}` : "Repay"}</button>
        <Steps task={task} />
      </form>
    </details>
  );
}
