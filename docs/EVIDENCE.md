# Evidence

## Claims
| # | Claim | Proof | Status | Checked |
|---|---|---|---|---|
| C-1 | Lenders share one debt limit without showing each other a single loan. | E-001 | qualified: local tests only, not yet on testnet | 2026-12-22 |
| C-2 | A refusal looks the same as an approval from outside. | E-001 | qualified: compares events, topic counts, data lengths and status, locally | 2026-12-22 |

## Proofs
| # | Date | What | Proof |
|---|---|---|---|
| E-001 | 2026-12-22 | 18 contract tests pass, one of them fuzzed over 40 runs | `npm run gate` in `contracts/` |
| E-002 | 2026-12-22 | Showing lenders the total fails 2 of 2 privacy tests run; removing the limit check fails 3 of 3 limit tests run | Manual edits, reverted; not in CI |
| E-003 | 2026-12-22 | Encryption through the BSC testnet relayer: 23.0 s first, then 5.1 s and 4.6 s | One run of `@zama-fhe/sdk` 3.10.0 in Node |
| E-004 | 2026-12-22 | Funding a loan uses 1,668,096 HCU, with a deepest chain of 988,000. Zama's docs give limits of 20,000,000 and 5,000,000 | Measured locally with `@fhevm/forge` |
| E-005 | 2026-12-22 | Landing page, local production build: no sideways scroll from 320 to 1920 px, every text at or above WCAG AA contrast measured on rendered pixels at 375 and 1440 px, keyboard switch works, motion ends within 5 s and is off under reduced motion | `scripts/ui-audit.mjs` and a pixel check, run by hand |
