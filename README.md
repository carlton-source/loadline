# Loadline

**Lenders share one debt limit without showing each other a single loan.**

A borrower sets one encrypted debt limit. Each loan is added to an encrypted total onchain. A loan that would pass the limit pays out zero, and from outside it looks the same as one that was funded.

Built on the Zama Protocol for BNB Smart Chain testnet.

**Live:** [loadline-alpha.vercel.app](https://loadline-alpha.vercel.app)

## Status

The contract runs on BSC testnet: [`0xb4513DbFd523c0D90711f676AaAc1E5C5F4c965E`](https://testnet.bscscan.com/address/0xb4513DbFd523c0D90711f676AaAc1E5C5F4c965E). It uses test dollars and has not been audited. The site shows a real run, but you can't open a line from it yet.

## The run

One borrower, three lenders, a limit of 50,000 test dollars. We played every party.

| Loan | Asked | Paid out | Funding transaction | Gas |
|---|---|---|---|---|
| 1 | 20,000 | 20,000 | [`0x3d71afbe…`](https://testnet.bscscan.com/tx/0x3d71afbe2bf83bae3ce61a92bb8ad3c21382398e6d1f3f6df1a4cb962988ab91) | 830,324 |
| 2 | 18,000 | 18,000 | [`0xfe6ec152…`](https://testnet.bscscan.com/tx/0xfe6ec1526a951ce924b706d7dad810132527adeb2be0492bfb2d2971a6ee2697) | 804,923 |
| 3 | 18,000 | 0, it would have passed the limit | [`0x2fc17a13…`](https://testnet.bscscan.com/tx/0x2fc17a138c985d3ae68b8a20ab779feac8183772053dd6557dab1f4ccdee65e7) | 804,923 |

Each lender decrypted their own loan and the limit. The script then asked Zama for values each lender should not see, the total and another lender's loan, and was refused each time. The log and every transaction are saved in [docs/evidence/run-2026-12-23](docs/evidence/run-2026-12-23).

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
