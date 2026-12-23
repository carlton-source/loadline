import {
  createWalletClient, encodeFunctionData, http, isAddress, parseAbi, parseEther, type Address, type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CUSDC_MOCK, USDC_MOCK, dollarAbi } from "@/lib/abi";
import { LOW_GAS } from "@/lib/gas";
import { chain, MULTICALL3, pub, RPC } from "@/lib/chain";
import { toUnits } from "@/lib/money";

// Gives test wallets what they need to start, from one sponsor wallet that holds only test BNB.
//   { addresses: [borrower, lender, lender, lender] }  gas for all four, and encrypted test dollars
//   { addresses: [wallet] }                            gas for one connected wallet
// Everything goes out in one transaction. The limits below bound what a flood of calls can drain.

const BORROWER_GAS = parseEther("0.0004");
const LENDER_GAS = parseEther("0.00013");
const FLOOR = parseEther("0.003");
const PER_HOUR = 30;
const HOUR_IN_BLOCKS = 8_000n;
const PER_VISITOR = 8;
const LENDER_USD = 25_000;
const BORROWER_USD = 5_000;

const multicallAbi = parseAbi([
  "struct Call { address target; bool allowFailure; uint256 value; bytes callData; }",
  "function aggregate3Value(Call[] calls) payable returns ((bool success, bytes returnData)[])",
]);

const visits = new Map<string, number[]>(); // per server instance: a first filter, not the real limit

/**
 * Two people can start in the same second. Sends from one server go out one at a time, and when
 * another server takes our transaction number first, we take the next one.
 */
let last: Promise<unknown> = Promise.resolve();
let used = -1;
const TAKEN = /nonce too low|replacement transaction underpriced|already known/i;
function inTurn(address: Address, write: (nonce: number) => Promise<Hex>): Promise<Hex> {
  const turn = last.then(async () => {
    for (let tries = 0; ; tries++) {
      const next = await pub.getTransactionCount({ address, blockTag: "pending" });
      // A node can be a moment behind our own last send.
      const nonce = tries === 0 ? Math.max(next, used + 1) : next + (tries > 1 ? 1 : 0);
      try {
        const hash = await write(nonce);
        used = nonce;
        return hash;
      } catch (error) {
        used = -1;
        if (tries === 5 || !TAKEN.test(String(error))) throw error;
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 1_200));
      }
    }
  });
  last = turn.catch(() => undefined);
  return turn;
}

const no = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return no("This only works from the Loadline site.", 403);
  const key = process.env.GAS_SPONSOR_KEY as Hex | undefined;
  if (!key) return no("Practice runs aren’t switched on here. Connect a wallet instead.", 503);

  const body = (await request.json().catch(() => null)) as { addresses?: unknown } | null;
  const list = Array.isArray(body?.addresses) ? body.addresses : [];
  const addresses = [...new Set(list.filter((a): a is Address => typeof a === "string" && isAddress(a)))];
  if (addresses.length !== list.length || (addresses.length !== 1 && addresses.length !== 4)) return no("Send one wallet address, or four.", 400);

  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const recent = (visits.get(visitor) ?? []).filter((t) => t > Date.now() - 3_600_000);
  if (recent.length >= PER_VISITOR) return no("You’ve had a lot of test BNB this hour. Try again a little later.", 429);

  const account = privateKeyToAccount(key);
  const block = await pub.getBlockNumber();
  const [balance, sent, sentBefore, ...holdings] = await Promise.all([
    pub.getBalance({ address: account.address }),
    pub.getTransactionCount({ address: account.address }),
    // How many went out in the last hour, read from the chain, so every server instance agrees.
    pub.getTransactionCount({ address: account.address, blockNumber: block - HOUR_IN_BLOCKS }).catch(() => null),
    ...addresses.map((address) => pub.getBalance({ address })),
  ]);
  if (balance < FLOOR) return no("We’ve run out of test BNB for practice runs. Connect a wallet that has some.", 503);
  if (sentBefore !== null && sent - sentBefore >= PER_HOUR) return no("Many people are practising right now. Try again in a few minutes.", 429);
  if (holdings.some((h) => h >= LOW_GAS)) return no("That wallet already has test BNB.", 409);

  const cast = addresses.length === 4;
  const gift = (i: number) => (i === 0 ? BORROWER_GAS : LENDER_GAS);
  const call = (target: Address, callData: Hex = "0x", value = 0n) => ({ target, allowFailure: false, value, callData });
  const dollars = (i: number) => toUnits(i === 0 ? BORROWER_USD : LENDER_USD);
  const total = addresses.reduce((sum, _, i) => sum + dollars(i), 0n);
  const calls = addresses.map((address, i) => call(address, "0x", gift(i)));
  if (cast) {
    calls.push(
      call(USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "mint", args: [MULTICALL3, total] })),
      call(USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "approve", args: [CUSDC_MOCK, total] })),
      ...addresses.map((address, i) => call(CUSDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "wrap", args: [address, dollars(i)] }))),
    );
  }

  const wallet = createWalletClient({ account, chain, transport: http(RPC) });
  try {
    const hash = await inTurn(account.address, (nonce) =>
      wallet.writeContract({
        address: MULTICALL3,
        abi: multicallAbi,
        functionName: "aggregate3Value",
        args: [calls],
        value: addresses.reduce((sum, _, i) => sum + gift(i), 0n),
        nonce,
      }),
    );
    const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 30_000 });
    if (receipt.status !== "success") throw new Error(`Reverted: ${hash}`);
    visits.set(visitor, [...recent, Date.now()]);
    return Response.json({ hash });
  } catch (error) {
    used = -1; // it may never have landed, so ask the chain again next time
    console.error("practice run failed", error);
    return no("The test network didn’t accept that. Try again in a moment.", 502);
  }
}
