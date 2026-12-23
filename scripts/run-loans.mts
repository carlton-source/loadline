// Runs the real thing on BSC testnet: one borrower, three lenders, one limit. Two loans fit, the
// third does not. Every party then decrypts what it is allowed to read, and the script proves that
// the others can't. The result goes to src/data/run.json, which the landing page draws.
//
//   node --env-file=.env.local scripts/run-loans.mts --check          sends nothing, needs no gas
//   node --env-file=.env.local scripts/run-loans.mts                  the run
//   node --env-file=.env.local scripts/run-loans.mts --at 0x...       resume on a deployed contract
//
// Build the contract first: `npm run gate` in contracts/.
import { readFileSync, writeFileSync } from "node:fs";
import {
  createPublicClient, createWalletClient, encodeDeployData, encodeFunctionData, formatEther, getContractAddress, http, isAddress, parseEther,
  getAddress, type Address, type Hex,
} from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { bscTestnet as chain } from "viem/chains";
import { NotEntitledError, ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet as fheChain } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";
import { CUSDC_MOCK, USDC_MOCK, dollarAbi, loadlineAbi } from "../src/lib/abi.ts";

const LIMIT = 50_000;
const LOANS = [20_000, 18_000, 18_000];
const FLOAT = 25_000; // each lender's balance, so a refusal can only come from the limit
const GAS_FLOAT = parseEther("0.0003");
const DECIDED = 2;

const url = process.env.BSC_TESTNET_RPC ?? "https://bsc-testnet-rpc.publicnode.com";
const mnemonic = process.env.TESTNET_MNEMONIC;
if (!mnemonic) throw new Error("TESTNET_MNEMONIC is missing. Run with --env-file=.env.local.");
const args = process.argv.slice(2);

const pub = createPublicClient({ chain, transport: http(url) });
const units = (dollars: number) => BigInt(dollars) * 1_000_000n;
const dollars = (value: unknown) => Number(BigInt(value as bigint) / 1_000_000n);
const started = performance.now();
const log = (text: string) => console.log(`${((performance.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);
function must(ok: boolean, what: string): asserts ok {
  if (!ok) throw new Error(`Check failed: ${what}`);
  log(`ok  ${what}`);
}

function party(index: number) {
  const account = mnemonicToAccount(mnemonic!, { addressIndex: index });
  const wallet = createWalletClient({ account, chain, transport: http(url) });
  const net = { ...fheChain, network: url };
  const sdk = new ZamaSDK(createConfig({ chains: [net], publicClient: pub, walletClient: wallet, relayers: { [net.id]: node() } }));
  return { account, wallet, sdk, address: account.address };
}
type Party = ReturnType<typeof party>;

const deployer = party(0);
// Each full run needs wallets with no earlier balance, or the payout check can't be exact.
const FIRST = 11;
const borrower = party(FIRST);
const lenders = [party(FIRST + 1), party(FIRST + 2), party(FIRST + 3)];

const artifact = JSON.parse(readFileSync("contracts/out/Loadline.sol/Loadline.json", "utf8"));
const deployData = encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex, args: [CUSDC_MOCK] });

async function send(from: Party, to: Address | null, data: Hex, what: string) {
  const hash = await from.wallet.sendTransaction({ to, data });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${what} reverted: ${hash}`);
  log(`${what}  gas ${receipt.gasUsed}  ${hash}`);
  return receipt;
}

const encrypt = (who: Party, contract: Address, amounts: number[]) =>
  who.sdk.encrypt({
    values: amounts.map((a) => ({ value: units(a), type: "euint64" as const })),
    contractAddress: contract,
    userAddress: who.address,
  });

/** The clear value, read with this party's own signature. */
async function read(who: Party, contract: Address, handle: Hex) {
  const values = await who.sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress: contract }]);
  return dollars(values[handle]);
}

async function cannotRead(who: Party, contract: Address, handle: Hex, what: string) {
  const reason: unknown = await read(who, contract, handle).then(() => null, (e: unknown) => e);
  // Only a refusal counts. A timeout or a network fault would prove nothing.
  if (reason !== null && !(reason instanceof NotEntitledError)) throw reason;
  must(reason !== null, what);
}

/**
 * The whole run, simulated by a live node in one block: real verifier, real token, real encrypted
 * inputs, nothing sent. Decryption is the one part it can't cover, because no value is stored.
 */
async function check() {
  const nonce = await pub.getTransactionCount({ address: deployer.address });
  const at = getContractAddress({ from: deployer.address, nonce: BigInt(nonce) });
  const [line, ...asks] = await Promise.all([encrypt(borrower, at, [LIMIT]), ...LOANS.map((a) => encrypt(borrower, at, [a, a]))]);
  log("the relayer accepted the limit and three loans");

  const until = Math.floor(Date.now() / 1000) + 30 * 86_400;
  const amount = units(FLOAT);
  const dollar = (to: Address, functionName: "mint" | "approve" | "wrap" | "setOperator", args: readonly [Address, bigint | number]) => ({
    to, data: encodeFunctionData({ abi: dollarAbi, functionName, args } as Parameters<typeof encodeFunctionData>[0]),
  });
  const openLine = encodeFunctionData({ abi: loadlineAbi, functionName: "openLine", args: [line.encryptedValues[0], line.inputProof] });

  const steps: { what: string; from: Party; to?: Address; data: Hex; reverts?: boolean }[] = [
    { what: "deploy Loadline", from: deployer, data: deployData },
    { what: "another wallet can't reuse the encrypted limit", from: deployer, to: at, data: openLine, reverts: true },
    { what: "borrower opens a line", from: borrower, to: at, data: openLine },
    ...lenders.flatMap((from, i) => [
      { what: `lender ${i + 1} mints`, from, ...dollar(USDC_MOCK, "mint", [from.address, amount]) },
      { what: `lender ${i + 1} approves`, from, ...dollar(USDC_MOCK, "approve", [CUSDC_MOCK, amount]) },
      { what: `lender ${i + 1} encrypts the balance`, from, ...dollar(CUSDC_MOCK, "wrap", [from.address, amount]) },
      { what: `lender ${i + 1} lets Loadline pay out`, from, ...dollar(CUSDC_MOCK, "setOperator", [at, until]) },
    ]),
    ...lenders.flatMap((from, i) => {
      const { encryptedValues: v, inputProof } = asks[i];
      const id = BigInt(i + 1);
      return [
        { what: `borrower asks lender ${id}`, from: borrower, to: at, data: encodeFunctionData({ abi: loadlineAbi, functionName: "ask", args: [from.address, until, v[0], v[1], inputProof] }) },
        { what: `lender ${id} funds`, from, to: at, data: encodeFunctionData({ abi: loadlineAbi, functionName: "fund", args: [id] }) },
      ];
    }),
  ];

  const blocks = await pub.simulateBlocks({
    blocks: steps.map((s, i) => ({
      calls: [{ account: s.from.address, to: s.to, data: s.data }],
      ...(i === 0 && { stateOverrides: [deployer, borrower, ...lenders].map((p) => ({ address: p.address, balance: parseEther("1") })) }),
    })),
  });
  let total = 0n;
  for (const [i, step] of steps.entries()) {
    const result = blocks[i].calls[0];
    if (!step.reverts && result.status !== "success") console.error(result);
    must((result.status === "success") === !step.reverts, `${step.what} (${result.gasUsed} gas)`);
    total += result.gasUsed;
  }
  const price = await pub.getGasPrice();
  log(`the whole run costs about ${formatEther(total * price)} tBNB; the deployer holds ${formatEther(await pub.getBalance({ address: deployer.address }))}`);
}

async function run(existing?: Address) {
  let contract = existing;
  if (!contract) {
    const receipt = await send(deployer, null, deployData, "deploy Loadline");
    contract = getAddress(receipt.contractAddress!);
    log(`contract ${contract}   resume with --at ${contract}`);
  }
  const at = contract;

  for (const p of [borrower, ...lenders]) {
    if ((await pub.getBalance({ address: p.address })) >= GAS_FLOAT / 2n) continue;
    const hash = await deployer.wallet.sendTransaction({ to: p.address, value: GAS_FLOAT });
    await pub.waitForTransactionReceipt({ hash });
  }
  log("every party has gas");

  const until = Math.floor(Date.now() / 1000) + 30 * 86_400;
  await Promise.all(
    lenders.map(async (p, i) => {
      if (await pub.readContract({ address: CUSDC_MOCK, abi: dollarAbi, functionName: "isOperator", args: [p.address, at] })) return;
      const amount = units(FLOAT);
      await send(p, USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "mint", args: [p.address, amount] }), `lender ${i + 1} mints test dollars`);
      await send(p, USDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "approve", args: [CUSDC_MOCK, amount] }), `lender ${i + 1} approves`);
      await send(p, CUSDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "wrap", args: [p.address, amount] }), `lender ${i + 1} encrypts the balance`);
      await send(p, CUSDC_MOCK, encodeFunctionData({ abi: dollarAbi, functionName: "setOperator", args: [at, until] }), `lender ${i + 1} lets Loadline pay out`);
    }),
  );

  const lineOf = () => pub.readContract({ address: at, abi: loadlineAbi, functionName: "lineOf", args: [borrower.address] });
  const loanOf = (id: number) => pub.readContract({ address: at, abi: loadlineAbi, functionName: "loanOf", args: [BigInt(id)] });

  if (!(await lineOf())[0]) {
    const e = await encrypt(borrower, at, [LIMIT]);
    await send(borrower, at, encodeFunctionData({ abi: loadlineAbi, functionName: "openLine", args: [e.encryptedValues[0], e.inputProof] }), "borrower opens a line");
  }

  const txs: Hex[] = [];
  for (const [i, amount] of LOANS.entries()) {
    const id = i + 1;
    if ((await pub.readContract({ address: at, abi: loadlineAbi, functionName: "loanCount" })) < BigInt(id)) {
      const e = await encrypt(borrower, at, [amount, amount]);
      const data = encodeFunctionData({ abi: loadlineAbi, functionName: "ask", args: [lenders[i].address, until, e.encryptedValues[0], e.encryptedValues[1], e.inputProof] });
      await send(borrower, at, data, `borrower asks lender ${id}`);
    }
    if ((await loanOf(id)).status !== DECIDED) {
      const r = await send(lenders[i], at, encodeFunctionData({ abi: loadlineAbi, functionName: "fund", args: [BigInt(id)] }), `lender ${id} funds`);
      txs[i] = r.transactionHash;
    } else {
      const block = await pub.getBlockNumber();
      const logs = await pub.getContractEvents({ address: at, abi: loadlineAbi, eventName: "LoanDecided", args: { id: BigInt(id) }, fromBlock: block - 40_000n });
      if (!logs[0]) throw new Error(`Loan ${id} was decided too long ago to find its transaction.`);
      txs[i] = logs[0].transactionHash;
    }
  }

  const block = await pub.getBlockNumber();
  const [, limitHandle, drawnHandle] = await lineOf();
  const limit = await read(borrower, at, limitHandle);
  const drawn = await read(borrower, at, drawnHandle);
  must(limit === LIMIT && drawn === LOANS[0] + LOANS[1], `borrower reads ${drawn} of ${limit}`);

  const loans = [];
  for (const [i, lender] of lenders.entries()) {
    const id = i + 1;
    const loan = await loanOf(id);
    const owed = await read(lender, at, loan.owed);
    const principal = await read(lender, at, loan.principal);
    const booked = await read(lender, at, loan.outstanding);
    const paid = await read(lender, at, loan.paidOut);
    must(owed === LOANS[i], `lender ${id} reads their own loan, ${owed}`);
    must((await read(lender, at, limitHandle)) === LIMIT, `lender ${id} reads the limit`);
    await cannotRead(lender, at, drawnHandle, `lender ${id} can't read the total`);
    await cannotRead(lender, at, (await loanOf((id % 3) + 1)).owed, `lender ${id} can't read lender ${(id % 3) + 1}'s loan`);
    await cannotRead(lender, at, (await loanOf((id % 3) + 1)).paidOut, `lender ${id} can't read what lender ${(id % 3) + 1} paid out`);
    must(paid === (booked === 0 ? 0 : principal), `lender ${id} reads what was paid out, ${paid}`);
    // The payout itself, from the lender's own balance: the token is the witness, not our ledger.
    const left = await read(lender, CUSDC_MOCK, await pub.readContract({ address: CUSDC_MOCK, abi: dollarAbi, functionName: "confidentialBalanceOf", args: [lender.address] }));
    must(left === FLOAT - paid, `lender ${id} paid out ${paid} and has ${left} left`);
    const { gasUsed } = await pub.getTransactionReceipt({ hash: txs[i] });
    loans.push({ id, owed, paid, tx: txs[i], gas: Number(gasUsed) });
  }
  must(loans[2].paid === 0, "the third loan paid out 0");
  await cannotRead(deployer, at, limitHandle, "an outsider can't read the limit");
  await cannotRead(deployer, at, drawnHandle, "an outsider can't read the total");

  writeFileSync("src/data/run.json", JSON.stringify({ contract: at, block: Number(block), limit, drawn, loans }, null, 2) + "\n");
  log("wrote src/data/run.json");
}

if ((await pub.getChainId()) !== 97) throw new Error("This only runs on BSC testnet, chain 97.");
const at = args[args.indexOf("--at") + 1];
if (args.includes("--at") && !isAddress(at)) throw new Error("--at needs a contract address.");
await (args.includes("--check") ? check() : run(args.includes("--at") ? (at as Address) : undefined));
process.exit(0); // the SDK keeps timers open
