import { createPublicClient, fallback, http, type Address } from "viem";
import { bscTestnet } from "viem/chains";
import { run } from "./run";

/** Browser-safe public nodes: each answers cross-origin calls without a key. Checked 2026-12-23. */
export const RPC = "https://bsc-testnet-rpc.publicnode.com";
const BACKUP = "https://bsc-testnet.drpc.org";

export const chain = bscTestnet;
export const pub = createPublicClient({
  chain,
  transport: fallback([http(RPC, { retryCount: 2 }), http(BACKUP)]),
  pollingInterval: 1_000,
});

/** The contract the published run used is the one the app uses. */
export const LOADLINE = run!.contract as Address;
export const MULTICALL3 = chain.contracts.multicall3.address;
