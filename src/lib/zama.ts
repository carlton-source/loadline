"use client";

import type { ZamaSDK } from "@zama-fhe/sdk";
import type { Address, Hex } from "viem";
import { CUSDC_MOCK } from "./abi";
import { LOADLINE, pub, RPC } from "./chain";
import { toUnits, toUsd } from "./money";
import type { Party } from "./session";
import { forgetKey, loadKey } from "./zama-key";
import { prepareWorker, workerSource } from "./zama-worker";

// Everything that touches Zama's SDK. It is loaded on demand: the encryption code and its keys
// weigh several megabytes, and a visitor who only reads the page shouldn't pay for them.

const readers = new Map<Address, Promise<ZamaSDK>>();
const writers = new Map<Address, Promise<ZamaSDK>>();

async function build(party: Party, encrypts: boolean) {
  const [{ ZamaSDK }, { web }, { createConfig }, { bscTestnet }] = await Promise.all([
    import("@zama-fhe/sdk"), import("@zama-fhe/sdk/web"), import("@zama-fhe/sdk/viem"), import("@zama-fhe/sdk/chains"),
  ]);
  // Asked for together, so neither waits for the other. No fallback to the page: we try again instead.
  const [fheEncryptionKey, offloadWorker] = encrypts ? await Promise.all([loadKey(bscTestnet.relayerUrl, bscTestnet.id), workerSource()]) : [];
  return new ZamaSDK(
    createConfig({
      chains: [{ ...bscTestnet, network: RPC }],
      publicClient: pub,
      walletClient: party.wallet,
      relayers: { [bscTestnet.id]: web(encrypts ? { fheEncryptionKey, offloadWorker, offloadEncrypt: true } : {}) },
      // Practice runs switch between four wallets, so permissions outlive a switch.
      clearCredentialsOnWalletChange: false,
      telemetry: "off",
    }),
  );
}
function once(map: typeof readers, party: Party, encrypts: boolean) {
  let sdk = map.get(party.address);
  if (!sdk) {
    sdk = build(party, encrypts);
    sdk.catch(() => map.delete(party.address));
    map.set(party.address, sdk);
  }
  return sdk;
}
const reader = (party: Party) => once(readers, party, false);
const writer = (party: Party) => once(writers, party, true);

/** Starts on the encryption code and the key files before there is even a wallet to use them. */
export function fetchTools() {
  prepareWorker().catch(() => undefined);
  import("@zama-fhe/sdk/chains").then(({ bscTestnet }) => loadKey(bscTestnet.relayerUrl, bscTestnet.id)).catch(() => undefined);
}

/** Fetches the encryption code and keys while the person is still reading the form. */
export const warmUp = (party: Party) => void writer(party).catch(() => undefined);

const damagedKey = (error: unknown): boolean =>
  error instanceof Error && (`${error.name} ${error.message}`.includes("KeyVerification") || damagedKey(error.cause));

/** Proving an amount takes seconds. Two minutes without an answer means it isn't coming. */
class Stalled extends Error {
  name = "EncryptionFailed";
}
const within = <T>(work: Promise<T>, ms: number) => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Stalled("Encryption took too long.")), ms)));
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

/** Encrypts amounts that travel in one call. They share a proof, so they are encrypted together. */
export async function encrypt(party: Party, amounts: number[]) {
  for (let tries = 0; ; tries++) {
    const sdk = await writer(party);
    try {
      return await within(
        sdk.encrypt({
          values: amounts.map((usd) => ({ value: toUnits(usd), type: "euint64" as const })),
          contractAddress: LOADLINE,
          userAddress: party.address,
        }),
        120_000,
      );
    } catch (error) {
      const damaged = damagedKey(error);
      const lost = error instanceof Stalled || (error as Error).name === "EncryptOffloadUnavailableError";
      if (tries === 2 || !(damaged || lost)) throw error;
      sdk.dispose();
      writers.clear();
      if (damaged) await forgetKey();
    }
  }
}

/** One signature lets this browser read the party's own numbers for 30 days. It costs nothing. */
export const PERMIT: Address[] = [LOADLINE, CUSDC_MOCK];
export const hasPermit = async (party: Party) => (await reader(party)).permits.hasPermit(PERMIT);
export const grantPermit = async (party: Party) => (await reader(party)).permits.grantPermit(PERMIT);

export type Sealed = { handle: Hex; contract: Address };
const opened = new Map<string, number>();
const EMPTY = /^0x0*$/;

export type Opened = { values: Record<Hex, number>; denied: Hex[] };

/**
 * The clear values this party may read, by handle, in dollars. An unset handle has no value, and
 * one this party has no right to is listed as denied instead of failing the rest.
 */
export async function decrypt(party: Party, items: Sealed[]): Promise<Opened> {
  const key = (h: Hex) => `${party.address}:${h}`;
  const wanted = [...new Map(items.filter((i) => !EMPTY.test(i.handle)).map((i) => [i.handle, i])).values()];
  const missing = wanted.filter((i) => !opened.has(key(i.handle)));
  const denied: Hex[] = [];
  if (missing.length > 0) {
    const sdk = await reader(party);
    const { NotEntitledError } = await import("@zama-fhe/sdk");
    const open = async (some: Sealed[]) => {
      const values = await sdk.decryption.decryptValues(some.map((i) => ({ encryptedValue: i.handle, contractAddress: i.contract })));
      for (const { handle } of some) opened.set(key(handle), toUsd(BigInt(values[handle] as bigint)));
    };
    try {
      await open(missing);
    } catch (error) {
      if (!(error instanceof NotEntitledError)) throw error;
      if (missing.length === 1) denied.push(missing[0].handle);
      else {
        // One value we can't read fails the whole batch, so ask for each on its own.
        for (const item of missing) {
          await open([item]).catch((e: unknown) => {
            if (!(e instanceof NotEntitledError)) throw e;
            denied.push(item.handle);
          });
        }
      }
    }
  }
  return {
    denied,
    values: Object.fromEntries(wanted.filter((i) => opened.has(key(i.handle))).map((i) => [i.handle, opened.get(key(i.handle))!])),
  };
}
