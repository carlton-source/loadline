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
