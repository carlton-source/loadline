import type { Address, Hex } from "viem";

/** Below this, in wei, a wallet may not manage its next transaction, and we will top it up. */
export const LOW_GAS = 100_000_000_000_000n;

/** Asks the server for test money: gas for one wallet, or a whole practice cast. */
export async function askForTestMoney(addresses: Address[]): Promise<Hex> {
  const response = await fetch("/api/practice", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ addresses }),
  }).catch(() => null);
  const body = (await response?.json().catch(() => null)) as { hash?: Hex; error?: string } | null;
  if (!body?.hash) throw new Error(body?.error ?? "The test money didn’t arrive. Check your connection and try again.");
  return body.hash;
}
export const getGas = (address: Address) => askForTestMoney([address]);
