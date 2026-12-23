"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Address } from "viem";
import { CUSDC_MOCK, dollarAbi, loadlineAbi } from "./abi";
import { LOADLINE, pub } from "./chain";
import type { Line, Loan } from "./loan";
import type { Party } from "./session";
import { decrypt, hasPermit, type Opened, type Sealed } from "./zama";

// What the chain says, kept fresh. Everything comes from contract state: public nodes only keep
// about an hour of event logs, so logs can't be relied on.

const at = { address: LOADLINE, abi: loadlineAbi } as const;
const PAGE = 250;

// Who a loan is between never changes, so each loan is looked up once and only our own are re-read.
const between: { borrower: Address; lender: Address }[] = [];

async function readLoans(ids: number[]): Promise<Loan[]> {
  const loans: Loan[] = [];
  for (let i = 0; i < ids.length; i += PAGE) {
    const page = ids.slice(i, i + PAGE);
    const rows = await pub.multicall({ allowFailure: false, contracts: page.map((id) => ({ ...at, functionName: "loanOf" as const, args: [BigInt(id)] as const })) });
    rows.forEach((row, n) => loans.push({ id: page[n], ...row }));
  }
  return loans;
}

export type Book = { line: Line; borrowed: Loan[]; lent: Loan[]; lines: Record<Address, Line> };

export async function readBook(who: Address): Promise<Book> {
  const [[open, limit, drawn], count] = await pub.multicall({
    allowFailure: false,
    contracts: [{ ...at, functionName: "lineOf", args: [who] }, { ...at, functionName: "loanCount" }],
  });
  const known = between.length;
  const fresh = await readLoans(Array.from({ length: Math.max(0, Number(count) - known) }, (_, i) => known + i + 1));
  for (const loan of fresh) between[loan.id - 1] = { borrower: loan.borrower, lender: loan.lender };
  const ours = between.flatMap((b, i) => (b.borrower === who || b.lender === who ? [i + 1] : []));
  const loans = [...(await readLoans(ours.filter((id) => id <= known))), ...fresh.filter((l) => ours.includes(l.id))].sort((a, b) => b.id - a.id);
  const lent = loans.filter((l) => l.lender === who);
  const borrowers = [...new Set(lent.map((l) => l.borrower))];
  const lines = await pub.multicall({ allowFailure: false, contracts: borrowers.map((b) => ({ ...at, functionName: "lineOf" as const, args: [b] as const })) });
  return {
    line: { open, limit, drawn },
    borrowed: loans.filter((l) => l.borrower === who),
    lent,
    lines: Object.fromEntries(borrowers.map((b, i) => [b, { open: lines[i][0], limit: lines[i][1], drawn: lines[i][2] }])),
  };
}

export const useBook = (who?: Address) =>
  useQuery({ queryKey: ["chain", "book", who], queryFn: () => readBook(who!), enabled: !!who, refetchInterval: 5_000 });

/** What a party holds: test dollars (encrypted), test BNB for gas, and whether Loadline may move the dollars. */
export const usePurse = (who?: Address) =>
  useQuery({
    queryKey: ["chain", "purse", who],
    enabled: !!who,
    refetchInterval: 15_000,
    queryFn: async () => {
      const token = { address: CUSDC_MOCK, abi: dollarAbi } as const;
      const [gas, [balance, allowed]] = await Promise.all([
        pub.getBalance({ address: who! }),
        pub.multicall({
          allowFailure: false,
          contracts: [
            { ...token, functionName: "confidentialBalanceOf", args: [who!] },
            { ...token, functionName: "isOperator", args: [who!, LOADLINE] },
          ],
        }),
      ]);
      return { gas, balance, allowed };
    },
  });

export const refresh = (client: QueryClient) => client.invalidateQueries({ queryKey: ["chain"] });

/** Practice wallets sign for themselves. A real wallet is asked once, by a button, never on arrival. */
export function usePermit(party?: Party) {
  const query = useQuery({
    queryKey: ["permit", party?.address],
    queryFn: () => hasPermit(party!),
    enabled: party?.kind === "wallet",
    staleTime: Infinity,
  });
  return party?.kind === "practice" ? true : query.data;
}
export function usePermitGranted() {
  const client = useQueryClient();
  return (party: Party) => client.setQueryData(["permit", party.address], true);
}

const NOTHING: Opened = { values: {}, denied: [] };

/** Decrypts what this party may read. Values already opened stay on screen while new ones load. */
export function useOpened(party: Party | undefined, items: Sealed[], allowed: boolean | undefined) {
  const handles = items.map((i) => i.handle).sort();
  const query = useQuery({
    queryKey: ["opened", party?.address, ...handles],
    queryFn: () => decrypt(party!, items),
    enabled: !!party && !!allowed && items.length > 0,
    staleTime: Infinity,
    placeholderData: (previous, last) => (last?.queryKey[1] === party?.address ? previous : undefined),
    retry: 3,
    retryDelay: 2_500,
  });
  return { ...(query.data ?? NOTHING), busy: query.isFetching, error: query.error, retry: query.refetch };
}

/** Reads a value this party has just been given the right to. The right takes a moment to reach Zama. */
export function useReopen() {
  const client = useQueryClient();
  return async (party: Party, item: Sealed) => {
    for (let tries = 0; (await decrypt(party, [item])).denied.length > 0; tries++) {
      if (tries === 10) throw new Error("Zama hasn’t caught up with your request yet. Try again in a minute.");
      await new Promise((r) => setTimeout(r, 2_000));
    }
    await client.invalidateQueries({ queryKey: ["opened", party.address] });
  };
}

/** Seconds since 1970, refreshed twice a minute. Zero on the server, where the time isn't known. */
let second = 0;
const tick = (listener: () => void) => {
  const update = () => {
    second = Math.floor(Date.now() / 1000);
    listener();
  };
  update();
  const timer = setInterval(update, 30_000);
  return () => clearInterval(timer);
};
export const useNow = () => useSyncExternalStore(tick, () => second, () => 0);
