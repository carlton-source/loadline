"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { BaseError, encodeFunctionData, parseEventLogs, type Abi, type Address, type ContractFunctionArgs, type ContractFunctionName, type Hex, type TransactionReceipt } from "viem";
import { CUSDC_MOCK, dollarAbi, loadlineAbi, USDC_MOCK } from "./abi";
import { refresh } from "./book";
import { chain, LOADLINE, MULTICALL3, pub } from "./chain";
import { explain } from "./errors";
import { getGas, LOW_GAS } from "./gas";
import { toUnits } from "./money";
import { addReceipt } from "./notes";
import { switchToTestnet, type Party } from "./session";
import { parseAbi } from "viem";

export type Step = { label: string; state: "next" | "now" | "done" | "failed"; hash?: Hex };
type Todo = { label: string; do: () => Promise<Hex | void> };

/** Runs a few steps in order and says where they are. A step is done only when the chain says so. */
export function useTask() {
  const client = useQueryClient();
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const busy = useRef(false);

  const run = async (todos: Todo[]): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    setRunning(true);
    setError(null);
    setSteps(todos.map(({ label }, i) => ({ label, state: i === 0 ? "now" : "next" })));
    const mark = (index: number, state: Step["state"], hash?: Hex) =>
      setSteps((all) => all.map((s, i) => (i === index ? { ...s, state, hash } : i === index + 1 && state === "done" ? { ...s, state: "now" } : s)));
    try {
      for (const [i, todo] of todos.entries()) {
        try {
          mark(i, "done", (await todo.do()) || undefined);
        } catch (cause) {
          console.warn(cause);
          mark(i, "failed");
          setError(explain(cause));
          return false;
        }
      }
      return true;
    } finally {
      // Still running until the screen shows what changed, so nothing can be sent twice.
      await refresh(client);
      busy.current = false;
      setRunning(false);
    }
  };
  return { steps, error, running, run, clear: () => (setSteps([]), setError(null)) };
}
export type Task = ReturnType<typeof useTask>;

/** Sends one contract call and waits until it is confirmed. */
export async function send<const TAbi extends Abi, TName extends ContractFunctionName<TAbi, "nonpayable" | "payable">>(
  party: Party,
  call: { address: Address; abi: TAbi; functionName: TName; args: ContractFunctionArgs<TAbi, "nonpayable" | "payable", TName> },
  note: { what: string; loan?: number; decided?: boolean },
): Promise<TransactionReceipt> {
  if (party.provider && Number(await party.provider.request({ method: "eth_chainId" })) !== chain.id) await switchToTestnet(party.provider);
  const account = party.wallet.account!;
  // Estimating first turns a refusal by the contract into its named reason, before anything is signed.
  const [gas, price] = await Promise.all([
    pub.estimateContractGas({ ...call, account } as unknown as Parameters<typeof pub.estimateContractGas>[0]),
    pub.getGasPrice(),
  ]);
  if (party.kind === "practice") {
    const holds = await pub.getBalance({ address: party.address });
    if (holds < LOW_GAS && holds < gas * price * 2n) await getGas(party.address);
  }
  const data = encodeFunctionData(call as unknown as Parameters<typeof encodeFunctionData>[0]);
  // Name the fee. Left to itself, MetaMask offers ten times what this network charges.
  const fee = (price * 12n) / 10n;
  const hash = await party.wallet.sendTransaction({
    account, chain, to: call.address, data, gas: (gas * 115n) / 100n, maxFeePerGas: fee, maxPriorityFeePerGas: fee,
  });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new BaseError("The transaction was reverted.");
  addReceipt({ hash, at: Math.floor(Date.now() / 1000), ...note });
  return receipt;
}

const loadline = { address: LOADLINE, abi: loadlineAbi } as const;

export const openLine = (p: Party, limit: Hex, proof: Hex) => send(p, { ...loadline, functionName: "openLine", args: [limit, proof] }, { what: "Opened the line" });
export const lowerLimit = (p: Party, limit: Hex, proof: Hex) => send(p, { ...loadline, functionName: "lowerLimit", args: [limit, proof] }, { what: "Lowered the limit" });
export async function ask(p: Party, lender: Address, due: number, principal: Hex, owed: Hex, proof: Hex) {
  const receipt = await send(p, { ...loadline, functionName: "ask", args: [lender, due, principal, owed, proof] }, { what: "Asked for a loan" });
  const [log] = parseEventLogs({ abi: loadlineAbi, eventName: "LoanAsked", logs: receipt.logs });
  return { hash: receipt.transactionHash, id: Number(log.args.id) };
}
export const fund = (p: Party, id: number) => send(p, { ...loadline, functionName: "fund", args: [BigInt(id)] }, { what: "Decided", loan: id, decided: true });
export const repay = (p: Party, id: number, amount: Hex, proof: Hex) => send(p, { ...loadline, functionName: "repay", args: [BigInt(id), amount, proof] }, { what: "Repayment", loan: id });
export const forgive = (p: Party, id: number) => send(p, { ...loadline, functionName: "forgive", args: [BigInt(id)] }, { what: "Written off", loan: id });
export const withdrawAsk = (p: Party, id: number) => send(p, { ...loadline, functionName: "withdrawAsk", args: [BigInt(id)] }, { what: "Withdrawn", loan: id });
export const refreshLimit = (p: Party, borrower: Address) => send(p, { ...loadline, functionName: "refreshLimit", args: [borrower] }, { what: "Read the new limit" });

/** Lets Loadline move this wallet's test dollars for 30 days. It only ever does so when they fund or repay. */
export const allow = (p: Party) =>
  send(p, { address: CUSDC_MOCK, abi: dollarAbi, functionName: "setOperator", args: [LOADLINE, Math.floor(Date.now() / 1000) + 30 * 86_400] }, { what: "Let Loadline move test dollars" });

const batchAbi = parseAbi(["struct Call { address target; bool allowFailure; bytes callData; }", "function aggregate3(Call[] calls) payable returns ((bool success, bytes returnData)[])"]);

/** Mints test dollars and encrypts them into this wallet, in one transaction instead of three. */
export function getDollars(p: Party, usd: number) {
  const units = toUnits(usd);
  const step = (target: Address, callData: Hex) => ({ target, allowFailure: false, callData });
  return send(
    p,
    {
      address: MULTICALL3,
      abi: batchAbi,
      functionName: "aggregate3",
      args: [[
        step(USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "mint", args: [MULTICALL3, units] })),
        step(USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "approve", args: [CUSDC_MOCK, units] })),
        step(CUSDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "wrap", args: [p.address, units] })),
      ]],
    },
    { what: "Got test dollars" },
  );
}
