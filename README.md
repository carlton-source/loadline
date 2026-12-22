# Loadline

**Lenders share one debt limit without showing each other a single loan.**

A borrower sets one encrypted debt limit. Each loan is added to an encrypted total onchain. A loan that would pass the limit pays out zero, and from outside it looks the same as one that was funded.

Built on the Zama Protocol for BNB Smart Chain testnet.

## Status

The contract is written and tested locally. It is not deployed yet, and it has not been audited.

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
