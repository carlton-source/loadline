# Context
Checked facts about dependencies. Read before touching an integration.

| What | Value | Checked |
|---|---|---|
| Chain | BSC testnet, id 97 | RPC call |
| cUSDCMock (ERC-7984, 6 decimals) | `0xbD875FBC6048461f703691793049Da082CeF9e78` | code and metadata read onchain |
| USDCMock (underlying, 6 decimals) | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` | `underlying()`; `mint(address,uint256)` succeeds in an `eth_call` from no account |
| Zama relayer (testnet) | `https://relayer.testnet.zama.org` | key URL answers |
| Web SDK | `@zama-fhe/sdk` 3.10.0, chain preset `bscTestnet` | installed types |
| Solidity | `@fhevm/solidity` 0.14.9, `@fhevm/forge` 0.14.2, OpenZeppelin confidential 0.5.3 | installed |

## Traps
- npm's `latest` tag for `@fhevm/solidity` is 0.13.4; Zama's Foundry guide uses 0.14.9.
- OpenZeppelin confidential 0.5.3 declares a peer of `@fhevm/solidity` 0.11.1. It compiles and passes our tests with 0.14.9.
- Two encrypted inputs in one call must be encrypted together and share one proof.
- An ERC-7984 transfer sends everything or an encrypted zero; it does not revert on a short balance.
- After `vm.expectRevert()`, a view call in the arguments counts as the next call.
- The first encryption is slow. Load the keys before the user needs them.
- The Zama config is written to storage by the constructor, so placing only the runtime code in a call override makes every encrypted input revert. Simulate the deployment too (`eth_simulateV1`, which the public BSC testnet node supports).
- The run needs about 0.001 tBNB at 0.1 gwei. Faucets checked 2026-12-22: BNB Chain, QuickNode, Chainstack and Tatum all want a mainnet balance. The BNB Chain Telegram bot and GHOST don't, but both had reached their daily limit.
- Encrypting in a browser needs the page to be cross-origin isolated to use every core: about 5 s with `COOP: same-origin` and `COEP: credentialless`, about 13 s without.
- The key files come from Zama's storage bucket, and long downloads get cut short. A cut file still looks like a success, so check its length. Range requests work there and on this site.
- `https://bsc-testnet-rpc.publicnode.com` serves at most 10,000 blocks of logs a query, and answers old nonces about 8,000 blocks back.
- After `refreshLimit`, Zama can take a few seconds to accept the new right to read. Ask again; the first answer can be a refusal.
- One value a party can't read fails the whole decryption batch. Ask for the rest one by one.
- A practice run uses about 0.001 tBNB of the sponsor's money. Each action costs about 0.00005 tBNB at 0.1 gwei.
- The SDK gives its encryption worker (2.9 MB compressed) ten seconds to start, then encrypts on the page itself. On a slow connection that always happens. Start the worker first and pass it in with `offloadWorker`.
- Two transactions sent at once from one wallet take the same nonce, and the second is refused as "replacement transaction underpriced". Queue them.
- Two of Vercel's addresses (`216.198.79.3`, `64.29.17.3`) sometimes don't answer from the build network, for any `vercel.app` site. Compare with `curl --connect-to ::64.239.109.65:` before blaming a deploy.
- MetaMask blocks transactions from sites on `vercel.app`, `netlify.app`, `pages.dev`, `github.io`, `fly.dev` and `onrender.com` that its scanner hasn't cleared, with error 4100. It lets the same app through on `localhost`, and its scanner had no complaint about addresses on their own domain.
- MetaMask gives addresses in lower case; contract reads come back in mixed case. Compare them in one form (`getAddress`), or a wallet's own loans never appear.
- Left to itself, MetaMask offers about ten times this network's gas price, enough to warn that a small balance won't cover it. Name the fee in the transaction.
- Chrome no longer loads unpacked extensions from the command line. Chrome for Testing does.
- Rabby reports an unknown network as error -32603, not 4902, and says so only in the message. It connects and sends from `vercel.app` addresses, with a notice that the site is new.
