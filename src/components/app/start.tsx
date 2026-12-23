"use client";

import Image from "next/image";
import { useState } from "react";
import { explain } from "@/lib/errors";
import { connect, startPractice, switchToTestnet, useWallets, type Party } from "@/lib/session";
import { getGas, LOW_GAS } from "@/lib/gas";
import { fetchTools } from "@/lib/zama";
import { useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/book";
import { Icon, Waiting } from "./parts";

/** The first thing anyone meets: two ways in, and neither needs an account. */
export function Start({ title, children }: { title: string; children: React.ReactNode }) {
  const wallets = useWallets();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(explain(cause));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <h1>{title}</h1>
      <p className="lead">{children}</p>
      <div className="stack">
        <button type="button" className="btn btn-primary btn-wide" disabled={busy !== null} onClick={() => { fetchTools(); void go("practice", startPractice); }}>
          Start a practice run
        </button>
        {busy === "practice" ? (
          <Waiting>Making four wallets and sending them test money</Waiting>
        ) : (
          <p className="quiet">You play a borrower and three lenders on the real test network. No wallet, no sign-up, no real money.</p>
        )}
      </div>
      <div className="stack">
        <h2>Or use your own wallet</h2>
        {wallets.length === 0 && (
          <p className="quiet">
            No wallet found in this browser. <a className="link" href="https://ethereum.org/en/wallets/find-wallet/">Find one <Icon name="out" /></a>
          </p>
        )}
        {wallets.map((w) => (
          <button key={w.info.uuid} type="button" className="btn btn-secondary btn-wide btn-icon" disabled={busy !== null} onClick={() => go(w.info.uuid, () => connect(w))}>
            {w.info.icon.startsWith("data:image/") && <Image src={w.info.icon} alt="" width={20} height={20} unoptimized />}
            {busy === w.info.uuid ? "Check your wallet" : `Connect ${w.info.name}`}
          </button>
        ))}
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
    </>
  );
}

/** Things a connected wallet needs before it can act. */
export function WalletNeeds({ party, chainOk, gas }: { party: Party; chainOk: boolean; gas?: bigint }) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    await work().then(() => refresh(client), (e: unknown) => setError(explain(e)));
    setBusy(false);
  };
  // Practice wallets are topped up as they go, so only a person's own wallet is ever told to act.
  if (party.kind === "practice" || (chainOk && (gas === undefined || gas >= LOW_GAS))) return null;
  return (
    <div className="need">
      {!chainOk ? (
        <>
          <p>Your wallet is on another network.</p>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act(() => switchToTestnet(party.provider!))}>Switch to BSC testnet</button>
        </>
      ) : (
        <>
          <p>This wallet {gas === 0n ? "has no" : "is almost out of"} test BNB to pay for gas.</p>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act(() => getGas(party.address))}>{busy ? "Sending" : "Send me some"}</button>
        </>
      )}
      {error && <p className="alert" role="alert">{error}</p>}
    </div>
  );
}
