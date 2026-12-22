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
