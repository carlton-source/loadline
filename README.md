# Loadline

**Lenders share one debt limit without showing each other a single loan.**

A borrower sets one encrypted debt limit. Each loan is added to an encrypted total onchain. A loan that would pass the limit pays out zero, and from outside it looks the same as one that was funded.

Built on the Zama Protocol for BNB Smart Chain testnet.

**Live:** [loadline-alpha.vercel.app](https://loadline-alpha.vercel.app)

## Status

The contract runs on BSC testnet: [`0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610`](https://testnet.bscscan.com/address/0x28E44dA4D22a75B83d1AECC4DB95E50Ca9F62610). It uses test dollars and has not been audited. The site shows a real run, but you can't open a line from it yet.

## The run

One borrower, three lenders, a limit of 50,000 test dollars. We played every party.

| Loan | Asked | Paid out | Funding transaction | Gas |
|---|---|---|---|---|
| 1 | 20,000 | 20,000 | [`0x933170cd…`](https://testnet.bscscan.com/tx/0x933170cddbc7354bba62038fb569e3c9bf416f3309e9cf32886bfc552d2f7afb) | 895,734 |
| 2 | 18,000 | 18,000 | [`0x610a88c3…`](https://testnet.bscscan.com/tx/0x610a88c396cad4458517ebaf119123c9c6baee5540ca1381309ae163df9637b4) | 870,333 |
| 3 | 18,000 | 0, it would have passed the limit | [`0xd6ec75eb…`](https://testnet.bscscan.com/tx/0xd6ec75eb15c9fa038910549cfcd51f17a6521fe71bd8714d2004f5d8b8004da7) | 870,333 |

Each lender decrypted their own loan and the limit. The script then asked Zama for values each lender should not see, the total, another lender's loan and what that lender paid out, and was refused each time. The log and every transaction are saved in [docs/evidence/run-2026-12-23-paid-out](docs/evidence/run-2026-12-23-paid-out).

## Who can read what

| Value | Borrower | That loan's lender | Other lenders | Public |
|---|---|---|---|---|
| Debt limit | yes | yes | only if asked for a loan | no |
| One loan's amounts | yes | yes | no | no |
| Total debt | yes | no | no | no |
| Who asked whom, and when | yes | yes | yes | yes |

## Limits

- It counts only loans made through this contract.
- One address has one line. A borrower could still use a second address.
- A refused lender learns that the room left was less than the amount owed.

## Run the site

```bash
pnpm install
pnpm dev
```

## Run the checks

```bash
git clone --recurse-submodules <this repository>
cd contracts
npm ci
npm run gate   # needs Foundry
```
