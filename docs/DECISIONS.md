# Decisions
Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · A shared encrypted debt limit, Zama track · 2026-12-22 · accepted
**Decision:** Several lenders fund one borrower against one encrypted limit, enforced in the contract that moves the money.
**Why:** The total combines secrets from rival lenders, so it needs computation on encrypted data.
**Revisit if:** a funded loan with decryption is unreliable on BSC testnet.

## D-002 · A refused loan pays an encrypted zero · 2026-12-22 · accepted
**Decision:** `fund` never reverts for a limit breach and always emits the same event.
**Consequence:** Only the borrower and that lender can learn the outcome. A refused lender learns that the room left was less than the amount owed, so only the borrower can start a request.

## D-003 · One line per address, and the limit only goes down · 2026-12-22 · accepted
**Why:** A borrower who could open a second line or raise the limit would make it meaningless to lenders.
**Consequence:** A borrower can still use a second address. Tying a line to a real identity is outside this contract.

## D-004 · Contracts install with npm, forge-std is a pinned submodule · 2026-12-22 · accepted
**Why:** npm refuses packages fetched from git. A submodule pins the exact commit without loosening that.

## D-005 · The page is a ship's side, and loans are its cargo · 2026-12-22 · accepted
**Decision:** The signature is a ship seen from the side. The painted line is the limit, the water is the debt, each loan is a container drawn to scale, and a refused loan hangs above the line. The view switch shows what the borrower, each lender and the public can see.
**Alternatives rendered:** loans as containers on a yellow quay; one lamp per lender on a dark deck. The chosen design takes the ship from the first option and the containers from the quay.
**Type:** Big Shoulders for headlines, its stencil cut for anything painted on steel, Commissioner for text. All are OFL, self-hosted. Anton was rendered beside it; Big Shoulders won because the headline and the painted figures share one family.
**Colour:** one dark theme. Yellow means "act here", red means "refused", teal is debt.
**Privacy in the picture:** hidden loans are removed, never blurred, because a blurred container still shows its size. A lender's own loan stands on the keel, because its place in the stack would reveal the loans below it. The public view drops the scale, because a scale beside the line reveals the limit.
**Exception to the design rules:** `load-scene.css` uses raw black and white alphas for light and shade. Every hue is still a token.

## D-006 · The scene stays empty until a real run fills it · 2026-12-22 · accepted
**Decision:** `src/data/run.json` is `null` until three loans have run on BSC testnet. Until then the page says there are no loans onchain.
**Consequence:** the run's values are ours to publish, since we play every party. The page says so.

## D-007 · Each loan records what it paid out, and when · 2026-12-23 · accepted
**Decision:** a loan keeps an encrypted `paidOut`, readable by its borrower and lender only, and the times it was asked for and decided. The contract was redeployed; the first one is retired.
**Why:** a refused loan and a repaid one both owe zero, so neither side could tell them apart later. Old event logs can't fill the gap: the public nodes checked serve 10,000 blocks at most.
**Consequence:** the app reads everything from contract state.

## D-008 · A practice run needs no wallet · 2026-12-23 · accepted
**Decision:** a visitor can play the borrower and all three lenders with four keys made in their browser. A sponsor wallet that holds only test BNB pays for their gas, through one endpoint. A connected wallet works on the same screens.
**Why:** the product needs four parties. Asking someone to fund four wallets before they see it work would lose them.
**Consequence:** nothing is simulated: every loan is a real transaction, and the public view reads the same contract. The endpoint refuses calls from other sites, wallets that already have enough gas, more than 30 payments an hour in total, and any payment once the sponsor is nearly empty.

## D-009 · The site carries Zama's public key files · 2026-12-23 · accepted
**Decision:** the two public key files that encryption needs, 4.6 MB, are served from this site in 512 KB pieces, with retries. If Zama publishes new ones, the site passes them through from Zama's storage.
**Why:** four of six downloads from the storage bucket were cut short on a poor connection, and one browser run waited 90 seconds without finishing.
**Consequence:** trust doesn't move: the SDK checks the files against the key published onchain before using them.

## D-010 · The app reads contract state, never event logs · 2026-12-23 · accepted
**Decision:** loans, limits and outcomes come from contract calls. Receipts and the names people give lenders are kept in their own browser.
**Consequence:** someone opening the app on a second device sees every loan, but not the links to its transactions.

## D-011 · Solid figures, sentence case, and the stencil only in the name · 2026-12-23 · accepted
**Supersedes:** the type part of D-005. The families don't change: Big Shoulders for headlines and figures, Commissioner for everything you read. Both are OFL and self-hosted.
**Why:** the stencil cut puts breaks in the 4 and the 0, so amounts such as 10,400 were harder to read. Capitals made the headline read like a poster. In a money product the figures come first.
**Alternatives rendered:** the stencil kept on the limit only; Sofia Sans Condensed; Archivo, slightly condensed. Neither other family was clearer than our own solid cut, and both lost the look.

## D-012 · Say who is hurt, and what is missing · 2026-12-23 · accepted
**Decision:** the landing page and README open the problem with a public case, worded as allegations and pleas, and a docs page lists the limits and what is left before mainnet.
**Not doing:** identity checks, collateral checks or a bridge in the contract. The first is on the path to mainnet; the others are different products.
**Check before publishing:** the founder's trial may start in January 2027, which would change the wording.

## D-013 · The contract source is public · 2026-12-23 · accepted
**Decision:** published through Sourcify now, not in the last week, so anyone can check that the code matches the deployment.
**Scope:** lender interviews, identity checks and the mainnet work stay on the path to mainnet. They are not part of this hackathon entry.

## D-014 · The code is public · 2026-12-23 · accepted
**Decision:** the repository is open under the MIT licence, before judging rather than at the end.
**Why:** the track asks for clean, documented code, and a judge can't check code they can't open.

## D-015 · The app names the fee, and lets you pick the account · 2026-12-23 · accepted
**Decision:** every transaction carries a fee 20% above the network's price. "Use another account" opens the wallet's own picker.
**Why:** trying the real MetaMask showed it offering ten times the price, and gave no obvious way to change account. The product has a borrower and lenders, so people testing it alone will switch.

## D-016 · No domain of our own · 2026-12-23 · accepted
**Decision:** the site stays on its `vercel.app` address. MetaMask refuses transactions there until its scanner clears it.
**Why:** the domain would be bought for this one case. The practice run does everything without a wallet, and MetaMask works on a local copy.
**Consequence:** the README and claims table say so. The video's wallet steps are filmed on a local build against the real test network, and labelled.
