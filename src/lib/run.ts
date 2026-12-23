import data from "@/data/run.json";

/** One loan of the published run. Amounts are whole test dollars; `tx` is the funding transaction. */
export type RunLoan = { id: number; owed: number; paid: number; tx: string; gas: number };

/**
 * A real run on BSC testnet. We play every party, so we can decrypt each value and publish it.
 * The file stays `null` until that run has happened: never put invented numbers in it.
 */
export type Run = {
  contract: string;
  block: number;
  limit: number;
  /** The running total, as decrypted by the borrower. */
  drawn: number;
  loans: RunLoan[];
};

export const run = data as Run | null;

export const explorer = "https://testnet.bscscan.com";
