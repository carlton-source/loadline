"use client";

import { useSyncExternalStore } from "react";
import { createWalletClient, custom, getAddress, http, numberToHex, type Address, type EIP1193Provider, type Hex, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { chain, RPC } from "./chain";
import { askForTestMoney } from "./gas";

// Who the app is acting as. Either one connected wallet, or a practice cast: a borrower and three
// lenders whose keys are made in this browser and only ever hold test money.

export type Party = { address: Address; name: string; kind: "practice" | "wallet"; wallet: WalletClient; provider?: EIP1193Provider };
export type LenderNo = 1 | 2 | 3;
export const ROLES = ["Borrower", "Lender 1", "Lender 2", "Lender 3"] as const;

export type Session =
  | { status: "loading" }
  | { status: "none" }
  | { status: "practice"; cast: Party[]; lender: LenderNo }
  | { status: "wallet"; party: Party; walletName: string; chainId: number };

type Detail = { info: { uuid: string; name: string; icon: string; rdns: string }; provider: EIP1193Provider };

const CAST = "loadline.practice.v1";
const WALLET = "loadline.wallet.v1";
const LOADING: Session = { status: "loading" };

let session: Session = LOADING;
let wallets: Detail[] = [];
const NO_WALLETS: Detail[] = [];
const listeners = new Set<() => void>();
const set = (next: Session) => {
  session = next;
  listeners.forEach((l) => l());
};

function store(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse storage. The session still works until the tab closes.
  }
}
function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function practiceParty(key: Hex, i: number): Party {
  const account = privateKeyToAccount(key);
  return { address: account.address, name: ROLES[i], kind: "practice", wallet: createWalletClient({ account, chain, transport: http(RPC) }) };
}

let started = false;
function start() {
  if (started) return;
  started = true;
  window.addEventListener("eip6963:announceProvider", (event) => {
    const detail = (event as CustomEvent<Detail>).detail;
    if (wallets.some((w) => w.info.uuid === detail.info.uuid)) return;
    wallets = [...wallets, detail];
    listeners.forEach((l) => l());
    // Come back to the wallet used last time, without asking again.
    if (session.status !== "practice" && load<string>(WALLET) === detail.info.rdns) void connect(detail, true);
  });
  const saved = load<{ keys: Hex[]; lender?: LenderNo }>(CAST);
  if (saved?.keys?.length === 4) set({ status: "practice", cast: saved.keys.map(practiceParty), lender: saved.lender ?? 1 });
  else if (!load(WALLET)) set({ status: "none" });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  // A remembered wallet that has been uninstalled never answers.
  setTimeout(() => session.status === "loading" && set({ status: "none" }), 1_200);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => void listeners.delete(listener);
}

export const useSession = () => useSyncExternalStore(subscribe, () => session, () => LOADING);
export const useWallets = () => useSyncExternalStore(subscribe, () => wallets, () => NO_WALLETS);

/** Makes four fresh wallets and has the server give them gas and test dollars. */
export async function startPractice(): Promise<Hex> {
  const keys = ROLES.map(() => generatePrivateKey());
  const cast = keys.map(practiceParty);
  const hash = await askForTestMoney(cast.map((p) => p.address));
  store(CAST, { keys, lender: 1 });
  store(WALLET, null);
  set({ status: "practice", cast, lender: 1 });
  return hash;
}

/** Which of the three practice lenders the lender's screen shows. */
export function playLender(lender: LenderNo) {
  if (session.status !== "practice") return;
  const saved = load<{ keys: Hex[] }>(CAST);
  if (saved) store(CAST, { ...saved, lender });
  set({ ...session, lender });
}

export function leave() {
  store(CAST, null);
  store(WALLET, null);
  set({ status: "none" });
}

const watched = new WeakSet<EIP1193Provider>();

export async function connect({ info, provider }: Detail, quiet = false) {
  const accounts = await provider.request({ method: quiet ? "eth_accounts" : "eth_requestAccounts" });
  if (!accounts[0]) return set({ status: "none" });
  const chainId = Number(await provider.request({ method: "eth_chainId" }));
  const adopt = (given: Address, id: number) => {
    // MetaMask gives addresses in lower case and the contract in mixed case. Keep one form everywhere.
    const address = getAddress(given);
    set({
      status: "wallet",
      walletName: info.name,
      chainId: id,
      party: { address, name: "You", kind: "wallet", provider, wallet: createWalletClient({ account: address, chain, transport: custom(provider) }) },
    });
  };
  adopt(accounts[0], chainId);
  store(WALLET, info.rdns);
  if (watched.has(provider)) return;
  watched.add(provider);
  provider.on("accountsChanged", ([next]) => {
    if (session.status !== "wallet" || session.party.provider !== provider) return;
    if (next) adopt(next, session.chainId);
    else leave();
  });
  provider.on("chainChanged", (id) => {
    if (session.status === "wallet" && session.party.provider === provider) adopt(session.party.address, Number(id));
  });
}

/** Opens the wallet's own account picker. The page follows whatever is chosen there. */
export async function chooseAccount() {
  if (session.status !== "wallet") return;
  const { party, walletName } = session;
  const detail = wallets.find((w) => w.provider === party.provider);
  const byHand = new Error(`Switch accounts in ${walletName}, and this page will follow.`);
  if (!detail) throw byHand;
  await detail.provider.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] }).catch((e: { code?: number }) => {
    // Not every wallet has a picker that a site can open.
    throw e?.code === 4001 ? e : byHand;
  });
  await connect(detail, true);
}

export async function switchToTestnet(provider: EIP1193Provider) {
  const chainId = numberToHex(chain.id);
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    // The wallet doesn't know this chain. The standard code is 4902, but Rabby sends -32603 and says so in words.
    const { code, message = "" } = error as { code?: number; message?: string };
    if (code !== 4902 && !/unrecognized chain|adding the chain/i.test(message)) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: "BNB Smart Chain Testnet", nativeCurrency: chain.nativeCurrency, rpcUrls: [RPC], blockExplorerUrls: [chain.blockExplorers.default.url] }],
    });
  }
}
