# Evidence

## Claims
| # | Claim | Proof | Status | Checked |
|---|---|---|---|---|
| C-1 | Lenders share one debt limit without showing each other a single loan. | E-001, E-009 | verified on BSC testnet, with test dollars and us playing every party. Who asked whom, and when, is public | 2026-12-23 |
| C-2 | A refusal looks the same as an approval from outside. | E-001, E-009 | verified for one pair on testnet: same events, layout, status and gas. Encrypted contents and IDs differ. Later activity, such as a repayment, could still hint at the outcome | 2026-12-23 |
| C-3 | Anyone can try the whole thing from the site, with their own wallet or without one. | E-010, E-011 | verified on the live site while the sponsor wallet has test BNB. The wallet was a simulated one, not a real extension | 2026-12-23 |
| C-4 | Tricolor allegedly pledged about $2.2 billion of collateral and had about $1.4 billion; its former operating chief pleaded guilty and its founder pleaded not guilty. | E-015 | verified from the prosecutors' release and Bloomberg's report. The founder's trial is pending: check again before publishing | 2026-12-23 |
| C-5 | The contract needs no code change for BNB Smart Chain mainnet, and Zama's contracts are live there. | E-016 | verified by reading the installed source and the chain. Loadline has not been deployed there | 2026-12-23 |
| C-6 | Funding a loan uses about 8% of the encrypted computation Zama allows in one transaction. | E-004 | verified locally: 1,668,096 of 20,000,000 | 2026-12-23 |

## Proofs
| # | Date | What | Proof |
|---|---|---|---|
| E-001 | 2026-12-22 | 18 contract tests pass, one of them fuzzed over 40 runs | `npm run gate` in `contracts/` |
| E-002 | 2026-12-22 | Showing lenders the total fails 2 of 2 privacy tests run; removing the limit check fails 3 of 3 limit tests run | Manual edits, reverted; not in CI |
| E-003 | 2026-12-22 | Encryption through the BSC testnet relayer: 23.0 s first, then 5.1 s and 4.6 s | One run of `@zama-fhe/sdk` 3.10.0 in Node |
| E-004 | 2026-12-22 | Funding a loan uses 1,668,096 HCU, with a deepest chain of 988,000. Zama's docs give limits of 20,000,000 and 5,000,000 | Measured locally with `@fhevm/forge` |
| E-005 | 2026-12-22 | Landing page, local production build: no sideways scroll from 320 to 1920 px, every text at or above WCAG AA contrast measured on rendered pixels at 375 and 1440 px, keyboard switch works, motion ends within 5 s and is off under reduced motion | Browser checks run by hand |
| E-006 | 2026-12-22 | The whole run simulated on BSC testnet by a live node, with real encrypted inputs: 21 of 21 steps behave as expected, and another wallet can't reuse the borrower's encrypted limit. Nothing was sent, and nothing was decrypted. In that simulation, funding loan 2 (fits) and loan 3 (does not) used the same gas, 804,923 | `node --env-file=.env.local scripts/run-loans.mts --check` |
| E-007 | 2026-12-23 | Real run on BSC testnet, contract `0xb4513DbFd523c0D90711f676AaAc1E5C5F4c965E`: 20 of 20 transactions succeeded. Loans 1 and 2 paid 20,000 and 18,000; loan 3 paid 0. The borrower read 38,000 of 50,000. 8 of 8 forbidden reads were refused as not entitled. Loan 2 (paid) and loan 3 (refused) emitted 33 logs of the same layout and used 804,923 gas each | `docs/evidence/run-2026-12-23/` |
| E-008 | 2026-12-23 | The page is live at https://loadline-alpha.vercel.app and opens logged out: the thesis is in the HTML, the link preview image loads, the console is clean, and nothing scrolls sideways from phone to desktop | Browser checks run by hand on the live address |
| E-009 | 2026-12-23 | Second real run, on the updated contract `0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610`, which also records what each loan paid out: 20 of 20 transactions succeeded. Loans 1 and 2 paid 20,000 and 18,000; loan 3 paid 0. The borrower read 38,000 of 50,000. 11 of 11 forbidden reads were refused as not entitled. Loan 2 (paid) and loan 3 (refused) emitted 36 logs of the same layout and used 870,333 gas each. 20 contract tests pass | `docs/evidence/run-2026-12-23-paid-out/` |
| E-010 | 2026-12-23 | The whole practice run, played on the live site by a script at 1440 and 375 px: a limit of 50,000, loans of 20,000 and 18,000 paid out, a third of 18,000 paid 0, then the public view. About three minutes each, clean console | Browser script, run by hand |
| E-011 | 2026-12-23 | A simulated browser wallet on the live site: wrong network, no gas, a rejected signature, opening a line, asking a named lender, copying the link, a reload, and a request meant for someone else | Browser script, run by hand |
| E-012 | 2026-12-23 | Repay part of a loan, lower the limit, refresh it as a lender, write off, withdraw and decline, each a real transaction on BSC testnet | Browser script against a local production build |
| E-013 | 2026-12-23 | The app opens a line when the encryption code arrives 15 s late, and when its first download is dropped. Four requests for test money at the same moment all succeed | Browser scripts against a local production build |
| E-014 | 2026-12-23 | axe finds no violations on the borrower, lender and public screens at 320, 768, 1024 and 1920 px, and nothing scrolls sideways. It does flag two faults added on purpose | Browser script against a local production build |
| E-015 | 2026-12-23 | Tricolor: figures in the [prosecutors' release](https://fdicoig.gov/news/investigations-press-releases/ceo-cfo-coo-charged-connection-billion-dollar-collapse-tricolor) of 17 December 2025; the operating chief's plea of 24 June 2026 in [Transport Topics](https://www.ttnews.com/articles/ex-tricolor-coo-pleads-guilty). A judge moved the founder's trial to 25 January 2027 | Read from the sources |
| E-016 | 2026-12-23 | `ZamaMultiChainConfig` in `@fhevm/solidity` 0.14.9 handles chain 56, its addresses match [Zama's list](https://docs.zama.org/protocol/addresses/mainnet/core.md), and each of the four has code on BNB Smart Chain. Zama's token list has none on that chain | `eth_getCode` and the installed source |
| E-017 | 2026-12-23 | After the type change and the docs page, on the live site: the whole practice run at 375 px in under three minutes, the third loan paid 0; axe finds no violations on the landing and docs pages from 320 to 1440 px; the first-screen audit has no failures | Browser scripts, run by hand |
