import type { WebRelayerOptions } from "@zama-fhe/sdk/web";

// Encrypting needs Zama's public key files, 4.6 MB. This site carries its own copy and passes any
// newer one through (see next.config.ts), because the storage bucket kept dropping long downloads.
// They arrive in pieces, so a dropped connection costs one piece, and stay in the browser after that.
// The SDK checks them against the key published onchain, so where they come from doesn't matter.

type Key = NonNullable<WebRelayerOptions["fheEncryptionKey"]>;
type KeyInfo = { dataId: string; urls: string[] };
type KeyUrls = { response: { fheKeyInfo: { fhePublicKey: KeyInfo }[]; crs: Record<string, KeyInfo> } };

export const KEY_HOST = "https://zama-mpc-testnet-public-efd88e2b.s3.eu-west-1.amazonaws.com";
const CACHE = "loadline-zama-keys";
const CAPACITY = 2048;
const PIECE = 512 * 1024;
const AT_ONCE = 4;
const TRIES = 6;

// What is still on its way: the encryption code, and how much of the key is here, from 0 to 1.
type Loading = { code: boolean; key: number | null };
let state: Loading = { code: false, key: null };
export const IDLE = state;
const listeners = new Set<() => void>();
export const report = (change: Partial<Loading>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};
export const loadingState = () => state;
export const onLoading = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Tries again, and never waits for an answer that isn't coming. */
async function persist<T>(work: (attempt: number, signal: AbortSignal) => Promise<T>, ms = 20_000): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work(attempt, AbortSignal.timeout(ms));
    } catch (error) {
      if (attempt === TRIES - 1) throw error;
      await new Promise((r) => setTimeout(r, 300 * attempt));
    }
  }
}

async function bytes(url: string, arrived: (count: number, of: number) => void): Promise<Uint8Array> {
  const cache = await globalThis.caches?.open(CACHE).catch(() => undefined);
  const kept = await cache?.match(url);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const ours = url.replace(KEY_HOST, "/zama-keys");
  // Every third try goes to Zama directly, in case the trouble is on our side.
  const from = (attempt: number) => (attempt % 3 === 2 ? url : ours);

  const size = await persist(async (attempt, signal) => {
    const head = await fetch(from(attempt), { method: "HEAD", cache: "no-store", signal });
    const length = Number(head.headers.get("content-length"));
    if (!head.ok || !length) throw new Error(`The key file answered ${head.status}`);
    return length;
  }, 8_000);

  const whole = new Uint8Array(size);
  const starts = Array.from({ length: Math.ceil(size / PIECE) }, (_, i) => i * PIECE);
  const fetchNext = async (): Promise<void> => {
    const start = starts.shift();
    if (start === undefined) return;
    const end = Math.min(size, start + PIECE);
    const piece = await persist(async (attempt, signal) => {
      const response = await fetch(from(attempt), { headers: { Range: `bytes=${start}-${end - 1}` }, cache: "no-store", signal });
      const body = new Uint8Array(await response.arrayBuffer());
      if (response.status === 206 && body.length === end - start) return body;
      if (response.status === 200 && body.length === size) return body.subarray(start, end); // a server that ignores ranges
      throw new Error(`A piece of the key was cut short (${response.status}, ${body.length} bytes)`);
    });
    whole.set(piece, start);
    arrived(piece.length, size);
    return fetchNext();
  };
  await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));
  await cache?.put(url, new Response(whole)).catch(() => undefined);
  return whole;
}

let loading: Promise<Key> | undefined;

/** Safe to call early and often: the files are fetched once. */
export function loadKey(relayerUrl: string, chainId: number): Promise<Key> {
  loading ??= (async () => {
    const { response } = await persist(async (_, signal) => {
      const answer = await fetch(`${relayerUrl.replace(/\/$/, "")}/v2/keyurl`, { signal });
      if (!answer.ok) throw new Error(`The key list answered ${answer.status}`);
      return (await answer.json()) as KeyUrls;
    }, 8_000);
    const pub = response.fheKeyInfo[0].fhePublicKey;
    const crs = response.crs[CAPACITY];
    let here = 0;
    const [publicKey, crsBytes] = await Promise.all([
      bytes(pub.urls[0], () => undefined),
      bytes(crs.urls[0], (count, of) => report({ key: (here += count) / of })),
    ]);
    return {
      publicKeyBytes: { id: pub.dataId, bytes: publicKey },
      crsBytes: { id: crs.dataId, capacity: CAPACITY, bytes: crsBytes },
      metadata: { relayerUrl, chainId },
    } as Key;
  })();
  loading.catch(() => (loading = undefined)).finally(() => report({ key: null }));
  return loading;
}

/** Throws the kept files away, for when the onchain check says one arrived damaged. */
export async function forgetKey() {
  loading = undefined;
  await globalThis.caches?.delete(CACHE).catch(() => undefined);
}
