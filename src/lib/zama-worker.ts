import { report } from "./zama-key";

// Encrypting runs in a worker, and the worker is 2.9 MB of code. The SDK gives it ten seconds to
// start and then encrypts on the page itself, which freezes it. So we start the worker, wait as long
// as the connection needs, and hand it over once it says it is ready.

const READY = "zama-encrypt-worker-ready"; // what the SDK's worker posts when its code has loaded
const PATIENCE = 90_000;
const TRIES = 3;

const start = () =>
  new Worker(new URL("../../node_modules/@zama-fhe/sdk/dist/esm/encrypt.worker.js", import.meta.url), { type: "module", name: "zama-fhe-encrypt" });

function settled(worker: Worker): Promise<Worker> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      if (!error) return resolve(worker);
      worker.terminate();
      reject(error);
    };
    const onMessage = (event: MessageEvent) => event.data === READY && finish();
    const onError = () => finish(new Error("The encryption code didn’t load."));
    const timer = setTimeout(() => finish(new Error("The encryption code took too long to load.")), PATIENCE);
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
  });
}

let next: Promise<Worker> | undefined;

/** Starts a worker ahead of time. Calling it again while one is waiting does nothing. */
export function prepareWorker(): Promise<Worker> {
  next ??= (async () => {
    report({ code: true });
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          return await settled(start());
        } catch (error) {
          if (attempt === TRIES) throw error;
        }
      }
    } finally {
      report({ code: false });
    }
  })();
  next.catch(() => (next = undefined));
  return next;
}

/** A source for the SDK that hands over the waiting worker, and says "ready" again for it to hear. */
export async function workerSource(): Promise<() => Worker> {
  let waiting: Worker | undefined = await prepareWorker();
  next = undefined;
  return () => {
    const worker = waiting ?? start();
    if (waiting) queueMicrotask(() => worker.dispatchEvent(new MessageEvent("message", { data: READY })));
    waiting = undefined;
    return worker;
  };
}
