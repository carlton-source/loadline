import { BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError } from "viem";

const REVERTS: Record<string, string> = {
  LineAlreadyOpen: "This wallet already has a line. Each address gets one.",
  NoLine: "Open a debt line first.",
  BadLender: "Choose a lender other than yourself.",
  BadDueDate: "The due date has passed. Ask again with a later one.",
  NotYours: "This wallet isn’t part of that loan. Switch to the wallet it was sent to.",
  WrongStatus: "This loan has already moved on. The page will catch up in a moment.",
};

/** What happened and what to do next, in plain words. */
export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data && REVERTS[revert.data.errorName]) return REVERTS[revert.data.errorName];
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "You cancelled in your wallet. Nothing was sent.";
    if (error.walk((e) => e instanceof InsufficientFundsError)) return "This wallet is out of test BNB for gas.";
  }
  const seen = new Set<unknown>();
  for (let e = error; e instanceof Error && !seen.has(e); e = e.cause) {
    seen.add(e);
    const { code } = e as { code?: unknown };
    if (code === 4001 || /user (rejected|denied)|SigningRejected/i.test(`${e.name} ${e.message}`)) return "You cancelled in your wallet. Nothing was sent.";
    if (code === 4100) return "Your wallet won’t let this site send anything. Allow the site in your wallet, or do a practice run instead.";
    if (/insufficient funds/i.test(e.message)) return "This wallet is out of test BNB for gas.";
    if (/EncryptionFailed/.test(e.name)) return "Your amount couldn’t be encrypted, so nothing was sent. Check your connection and try again.";
    if (/RelayerRequest|Decryption/.test(e.name)) return "Zama’s test network didn’t answer. Try again in a moment.";
  }
  if (error instanceof Error && error.name === "Error" && error.message.length < 160) return error.message;
  return "The test network didn’t answer. Try again in a moment.";
}
