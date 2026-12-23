// Can an outsider tell a refused loan from a paid one? Needs no wallet and no key.
//
//   node scripts/check-refusal.mts           reads the receipts from BSC testnet
//   node scripts/check-refusal.mts --saved   reads the copies in docs/evidence
//
// In each run below, both loans asked for 18,000 test dollars. The first paid out. The second went
// over the borrower's limit and paid 0. Their receipts should differ only in the lender, the loan
// number and the handles, which are random-looking names for encrypted values.
import { readFileSync } from "node:fs";

const RUNS = [
  {
    name: "Published run",
    folder: "run-2026-12-23-paid-out",
    paid: "0x610a88c396cad4458517ebaf119123c9c6baee5540ca1381309ae163df9637b4",
    refused: "0xd6ec75eb15c9fa038910549cfcd51f17a6521fe71bd8714d2004f5d8b8004da7",
  },
  {
    name: "Filmed run",
    folder: "run-2026-12-23-filmed",
    paid: "0xb8a671e0db559fa39dbb82911c08e3c454d6d37e19afd7d57655cc2736b919bd",
    refused: "0x86e8a7cadcf8112aad849acd7ead8b324307f19933a4e9d8e2019715cba4de64",
  },
];

type Log = { address: string; topics: string[]; data: string };
type Receipt = { status: string; gasUsed: string; from: string; to: string; logs: Log[] };

const saved = process.argv.includes("--saved");
// BNB Chain's own nodes. Some public nodes drop receipts after a few hours.
const nodes = process.env.BSC_TESTNET_RPC
  ? [process.env.BSC_TESTNET_RPC]
  : ["https://bsc-testnet.bnbchain.org", "https://bsc-testnet-dataseed.bnbchain.org", "https://data-seed-prebsc-1-s1.bnbchain.org:8545"];

async function receiptOf(hash: string, folder: string): Promise<Receipt> {
  if (saved) {
    const all = JSON.parse(readFileSync(new URL(`../docs/evidence/${folder}/transactions.json`, import.meta.url), "utf8"));
    return all.find((entry: { hash: string }) => entry.hash === hash).receipt;
  }
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [hash] });
  for (const node of nodes) {
    try {
      const response = await fetch(node, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      const { result } = await response.json();
      if (result) return result;
    } catch {
      // Try the next node.
    }
  }
  throw new Error(`No node returned a receipt for ${hash}. Run it again with --saved.`);
}

/** Every event as its emitter, its type and its 32-byte values. */
const events = (receipt: Receipt) =>
  receipt.logs.map((log) => ({
    kind: `${log.address} ${log.topics[0]}`,
    words: [...log.topics.slice(1).map((topic) => topic.slice(2)), ...(log.data.slice(2).match(/.{1,64}/g) ?? [])],
  }));

// A handle ends in the chain (97), the type (a yes/no or a 64-bit number) and a version. The type is
// public, so it has to match too.
const handle = /0000000000000061(00|05)00$/;

/** The public values that differ for a reason an outsider doesn't already know. */
function unexplained(paid: Receipt, refused: Receipt) {
  const [a, b] = [events(paid), events(refused)];
  const known = (words: string[], other: string[], i: number) => {
    const types = [words[i], other[i]].map((word) => word?.match(handle)?.[1]);
    if (types[0] && types[0] === types[1]) return true;
    const isLender = words[i] === pad(paid.from) && other[i] === pad(refused.from);
    const isLoan = words[i] === loanOf(paid) && other[i] === loanOf(refused);
    return isLender || isLoan;
  };
  let count = Math.abs(a.length - b.length);
  a.forEach((event, n) => {
    const other = b[n];
    if (!other) return;
    if (event.kind !== other.kind || event.words.length !== other.words.length) count++;
    else event.words.forEach((word, i) => void (word !== other.words[i] && !known(event.words, other.words, i) && count++));
  });
  return count;
}
const pad = (address: string) => address.slice(2).toLowerCase().padStart(64, "0");
const loanOf = (receipt: Receipt) => receipt.logs.at(-1)?.topics[1]?.slice(2); // Loadline's own event comes last

console.log(saved ? "Reading the saved copies in docs/evidence." : "Reading the receipts from BSC testnet.");
let same = true;
for (const run of RUNS) {
  const [paid, refused] = await Promise.all([receiptOf(run.paid, run.folder), receiptOf(run.refused, run.folder)]);
  const rows: [string, string | number, string | number][] = [
    ["Status", Number(paid.status), Number(refused.status)],
    ["Gas used", Number(paid.gasUsed), Number(refused.gasUsed)],
    ["Events", paid.logs.length, refused.logs.length],
  ];
  const other = unexplained(paid, refused);
  console.log(`\n${run.name}, contract ${paid.to}`);
  console.log(`${"".padEnd(14)}${"paid 18,000".padEnd(14)}paid 0`);
  for (const [label, a, b] of rows) console.log(`${label.padEnd(14)}${String(a).padEnd(14)}${b}`);
  console.log(`Other differences besides the lender, the loan number and encrypted values: ${other}`);
  same &&= other === 0 && rows.every(([, a, b]) => a === b);
}
console.log(same ? "\nThe refused loans look the same as the paid ones." : "\nThe loans can be told apart.");
process.exitCode = same ? 0 : 1;
