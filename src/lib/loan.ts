import type { Address, Hex } from "viem";
import type { Opened } from "./zama";

/** A loan as the chain holds it. Amounts are handles to encrypted values. */
export type Loan = {
  id: number;
  borrower: Address;
  lender: Address;
  askedAt: number;
  decidedAt: number;
  due: number;
  status: number;
  principal: Hex;
  owed: Hex;
  paidOut: Hex;
  outstanding: Hex;
};
export type Line = { open: boolean; limit: Hex; drawn: Hex };

export type Phase = "waiting" | "expired" | "sealed" | "open" | "refused" | "repaid" | "forgiven" | "withdrawn";

const ASKED = 1;
const CLOSED = 3;

/** Where a loan stands, for someone who can read it. "sealed" means decided but not yet decrypted. */
export function phaseOf(loan: Loan, values: Opened["values"], now: number): Phase {
  if (loan.status === ASKED) return loan.due <= now ? "expired" : "waiting";
  if (loan.status === CLOSED && loan.decidedAt === 0) return "withdrawn";
  const paid = values[loan.paidOut];
  const left = values[loan.outstanding];
  if (paid === 0) return "refused";
  if (loan.status === CLOSED) return "forgiven";
  if (paid === undefined || left === undefined) return "sealed";
  return left === 0 ? "repaid" : "open";
}

export const PHASE_WORD: Record<Phase, string> = {
  waiting: "Waiting",
  expired: "Expired",
  sealed: "Reading",
  open: "Paid out",
  refused: "Paid 0",
  repaid: "Repaid",
  forgiven: "Written off",
  withdrawn: "Withdrawn",
};

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const fmtDay = (seconds: number) => day.format(seconds * 1000);
export const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
