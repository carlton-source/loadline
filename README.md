# Loadline

[![ci](https://github.com/carlton-source/loadline/actions/workflows/ci.yml/badge.svg)](https://github.com/carlton-source/loadline/actions/workflows/ci.yml)

**Lenders share one debt limit without showing each other a single loan.**

A borrower sets one encrypted debt limit. Each loan is added to an encrypted total onchain. A loan that would go over the limit pays out zero, and from outside it looks the same as one that was funded.

Built on the Zama Protocol for BNB Smart Chain testnet.

**Live:** [loadline-alpha.vercel.app](https://loadline-alpha.vercel.app) · **Demo video:** [2:44](https://youtu.be/NZEjwhP_LoA) · **Docs:** [how it works](https://loadline-alpha.vercel.app/docs) · **Contract:** [`0x28E4…2610`](https://testnet.bscscan.com/address/0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610)

## The judging criteria

The questions are [Zama's](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain). The tests and transactions behind these answers are in [docs/EVIDENCE.md](docs/EVIDENCE.md).

**Use case. "Does confidentiality unlock something that wasn't possible before? Would the application break if the data were public?"**
Rival lenders can enforce one limit on a shared borrower without a middleman who sees every loan. If the amounts were public, each lender would be publishing its book to its rivals, which is the reason they don't share today. See [Why](#why).

**Confidentiality design. "What stays encrypted, and who can decrypt it?"**
The limit, every loan amount and the total stay encrypted. The borrower reads all of them. A lender reads its own loan and the limit, and never the total. A refused loan doesn't revert, because a revert would publish the refusal. See [Who can read what](#who-can-read-what), the code that [grants access](contracts/src/Loadline.sol#L208-L226), and the [test that every other read fails](contracts/test/Loadline.t.sol#L164-L185).

**Functionality. "Does it work end-to-end on BNB Smart Chain testnet?"**
Yes. Opening a line, asking, funding, repaying, lowering the limit, writing off and withdrawing are all real transactions, sent from the site. The [video](https://youtu.be/NZEjwhP_LoA) was filmed on the live site. See [The run](#the-run).

**User experience. "Does it make working with encrypted state feel simple?"**
A practice run needs no wallet, no test money and no sign-up. Amounts are typed and read in dollars. Switching between borrower, lender and public shows what each one can and can't read. See [Try it](#try-it).

**Mainnet readiness. "Is the code clean, well-tested, and documented?"**
There are 20 contract tests, including attacks and a fuzz test, and 9 tests of the app's own logic. CI runs them on every push, with lint, types, a build and a scan for secrets. The contract picks Zama's addresses by network, so mainnet needs no code change. It has not been audited. See [Path to mainnet](#path-to-mainnet).

## Why

Rival lenders don't show each other their books, so each one relies on what the borrower tells it. That lets a borrower promise the same thing to several of them.

The car lender Tricolor collapsed in 2025. A [US indictment](https://fdicoig.gov/news/investigations-press-releases/ceo-cfo-coo-charged-connection-billion-dollar-collapse-tricolor) alleges it pledged about $2.2 billion of collateral to lenders and investors, and had about $1.4 billion. Its former operating chief [pleaded guilty to fraud](https://www.ttnews.com/articles/ex-tricolor-coo-pleads-guilty) in June 2026. Its founder has pleaded not guilty.

Loadline adds up every lender's loan without decrypting any of them, and checks the limit before the money moves. Rival lenders can hold a borrower to one limit, and none of them opens its books.

## How it works

This is the core of [`fund()`](contracts/src/Loadline.sol#L132-L154), which a lender calls to pay out a loan, with its lines wrapped to fit. Every amount in it is encrypted.

```solidity
euint64 next = FHE.add(line.drawn, loan.owed);
// Under the limit, and the sum didn't overflow.
ebool fits = FHE.and(FHE.le(next, line.limit), FHE.ge(next, line.drawn));
fits = FHE.and(fits, FHE.ge(loan.owed, loan.principal));

// The whole loan if it fits, zero if it doesn't.
euint64 amount = FHE.select(fits, loan.principal, FHE.asEuint64(0));
euint64 sent = _move(loan.lender, loan.borrower, amount);
```

The contract never learns whether the loan fit. It sends an encrypted amount that is either the whole loan or zero, runs the same steps, and emits the same event. The money is a confidential ERC-7984 token, so the transfer hides the amount too.

## Who can read what

| Value | Borrower | That loan's lender | Other lenders | Public |
|---|---|---|---|---|
| Debt limit | yes | yes | only if asked for a loan | no |
| One loan's amounts | yes | yes | no | no |
| Total debt | yes | no | no | no |
| Who asked whom, and when | yes | yes | yes | yes |

## The run

One borrower, three lenders, a limit of 50,000 test dollars. We played every party.

| Loan | Asked | Paid out | Funding transaction | Gas |
|---|---|---|---|---|
| 1 | 20,000 | 20,000 | [`0x933170cd…`](https://testnet.bscscan.com/tx/0x933170cddbc7354bba62038fb569e3c9bf416f3309e9cf32886bfc552d2f7afb) | 895,734 |
| 2 | 18,000 | 18,000 | [`0x610a88c3…`](https://testnet.bscscan.com/tx/0x610a88c396cad4458517ebaf119123c9c6baee5540ca1381309ae163df9637b4) | 870,333 |
| 3 | 18,000 | 0, it would have gone over the limit | [`0xd6ec75eb…`](https://testnet.bscscan.com/tx/0xd6ec75eb15c9fa038910549cfcd51f17a6521fe71bd8714d2004f5d8b8004da7) | 870,333 |

Each lender decrypted their own loan and the limit. The script then asked Zama for values each lender should not see, the total, another lender's loan and what that lender paid out, and was refused each time. The log and every transaction are saved in [docs/evidence/run-2026-12-23-paid-out](docs/evidence/run-2026-12-23-paid-out). The filmed run's [funding transactions](docs/evidence/run-2026-12-23-filmed) are saved too, and show the same thing.

## Check it yourself

This compares a paid loan with a refused one, from the receipts on BSC testnet. It needs Node 26, and no wallet, key or install:

```bash
git clone --recurse-submodules https://github.com/carlton-source/loadline
cd loadline
node scripts/check-refusal.mts           # add --saved to read the copies in docs/evidence
```

```
Published run, contract 0x28e44da4d22a75b83d1aecc4db95e50ca9f62610
              paid 18,000   paid 0
Status        1             1
Gas used      870333        870333
Events        36            36
Other differences besides the lender, the loan number and encrypted values: 0
```

The contract tests need [Foundry](https://getfoundry.sh):

```bash
cd contracts
npm ci
npm run gate
```

## Try it

1. Open [loadline-alpha.vercel.app/borrow](https://loadline-alpha.vercel.app/borrow) and press **Start a practice run**. The site makes four test wallets in your browser and sends them test money. You don't need a wallet.
2. Set a limit, ask Lender 1 and Lender 2, and answer as each of them. Both loans pay out.
3. Ask Lender 3 for more than the room left. That loan pays 0, and only you and Lender 3 can tell.
4. Open **Public** to see the same loans as everyone else does.

Every step is a real transaction with a link to its receipt. Encrypting an amount takes several seconds, because your browser proves it is well formed.

## Status

The contract runs on BSC testnet: [`0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610`](https://testnet.bscscan.com/address/0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610). Its source is public, and [Sourcify confirms](https://repo.sourcify.dev/97/0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610) it is exactly what is deployed. It uses test dollars and has not been audited. Every action in it works from the site in a practice run, which needs no wallet. The Rabby wallet works there too. MetaMask refuses transactions from `vercel.app` addresses its scanner hasn't cleared, so to use MetaMask, [run the site on your computer](#run-the-site).

## Limits

- It counts only loans made through this contract.
- It limits debt. It doesn't check collateral.
- One address has one line. A borrower could still use a second address.
- A refused lender learns that the room left was less than the amount owed.
- What happens later can hint at the outcome: a borrower who repays a loan was probably paid.
- Turning ordinary test dollars into encrypted ones is public, amount included.
- We haven't interviewed any lenders yet.

## Path to mainnet

Ready:

- The contract picks Zama's addresses by network, BNB Smart Chain mainnet included, so it needs no code change. Contracts are already deployed at [those addresses](https://docs.zama.org/protocol/addresses/mainnet/core.md), and [Zama plans to open that network in 2027](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain). We haven't deployed ours there.
- Funding a loan uses about 8% of the encrypted computation Zama allows in one transaction.

Still needed, in order:

1. Talk to credit desks, and run a testnet pilot with one borrower and its real lenders.
2. Tie each line to a verified company, so a second address stops being a way around the limit.
3. An independent audit of the contract.
4. A confidential dollar on BNB Smart Chain. Zama's [list of mainnet tokens](https://docs.zama.org/protocol/addresses/mainnet/apps.md) had none there on 23 December 2026. Loadline works with any ERC-7984 token.
5. A BNB Smart Chain mainnet setting in Zama's browser library. Version 3.10.0 has none.

## Run the site

```bash
pnpm install
pnpm dev
pnpm test   # the app's money, loan status and error messages
```

Practice runs also need `GAS_SPONSOR_KEY` in `.env.local`: the private key of a wallet that holds some test BNB. Without it, connect your own wallet. [.env.example](.env.example) lists every setting.

## Where things are

| Path | What it holds |
|---|---|
| [contracts/src/Loadline.sol](contracts/src/Loadline.sol) | The whole contract, 232 lines |
| [contracts/test/Loadline.t.sol](contracts/test/Loadline.t.sol) | Its tests |
| [src/lib/zama.ts](src/lib/zama.ts) | Encrypting and decrypting in the browser |
| [src/app](src/app) | The site: landing page, borrower, lender and public views, docs |
| [scripts/run-loans.mts](scripts/run-loans.mts) | Plays the whole run on testnet, forbidden reads included |
| [docs/EVIDENCE.md](docs/EVIDENCE.md) | Each public claim and its proof |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What we chose, and why |
| [docs/CONTEXT.md](docs/CONTEXT.md) | What we learned about Zama's tools |

[MIT licence](LICENSE)
