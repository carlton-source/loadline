import assert from "node:assert/strict";
import { test } from "node:test";
import { InsufficientFundsError, UserRejectedRequestError } from "viem";
import { explain } from "./errors.ts";
import { phaseOf, type Loan } from "./loan.ts";
import { fmt, MAX_USD, parseUsd, toUnits, toUsd } from "./money.ts";

test("reads amounts the way people type them", () => {
  assert.equal(parseUsd("20,000"), 20_000);
  assert.equal(parseUsd("$20 000.50"), 20_000.5);
  assert.equal(parseUsd("0.01"), 0.01);
  assert.equal(parseUsd(String(MAX_USD)), MAX_USD);
});

test("refuses anything that isn't an amount it can encrypt", () => {
  for (const text of ["", "0", "-5", "1e9", "1.005", "0x10", "abc", "1.2.3", String(MAX_USD + 1)]) assert.equal(parseUsd(text), null, text);
});

test("dollars survive the trip to onchain units and back, to the cent", () => {
  assert.equal(toUnits(20_000), 20_000_000_000n);
  assert.equal(toUnits(0.29), 290_000n); // 0.29 * 100 is 28.999… in floating point
  for (const usd of [0.01, 0.1, 1.15, 18_000, 999_999_999.99, MAX_USD]) assert.equal(toUsd(toUnits(usd)), usd);
  assert.ok(toUnits(MAX_USD) < 2n ** 64n);
});

test("shows cents only when there are some", () => {
  assert.equal(fmt(20_000), "20,000");
  assert.equal(fmt(20_000.5), "20,000.50");
});

const NOW = 1_000;
const DECIDED = 2;
const CLOSED = 3;
const loan: Loan = {
  id: 1,
  borrower: "0x1111111111111111111111111111111111111111",
  lender: "0x2222222222222222222222222222222222222222",
  askedAt: 100,
  decidedAt: 200,
  due: 2_000,
  status: DECIDED,
  principal: "0x01",
  owed: "0x02",
  paidOut: "0x03",
  outstanding: "0x04",
};
const read = (paidOut: number, outstanding: number) => ({ "0x03": paidOut, "0x04": outstanding });

test("a request waits until its due date, then expires", () => {
  const asked = { ...loan, status: 1, decidedAt: 0 };
  assert.equal(phaseOf(asked, {}, NOW), "waiting");
  assert.equal(phaseOf(asked, {}, asked.due), "expired");
  assert.equal(phaseOf({ ...asked, status: CLOSED }, {}, NOW), "withdrawn");
});

test("a decided loan says nothing about its outcome until someone decrypts it", () => {
  assert.equal(phaseOf(loan, {}, NOW), "sealed");
  assert.equal(phaseOf(loan, { "0x03": 18_000 }, NOW), "sealed");
});

test("a refused loan is never shown as a repaid one", () => {
  assert.equal(phaseOf(loan, read(0, 0), NOW), "refused");
  assert.equal(phaseOf(loan, read(18_000, 0), NOW), "repaid");
  assert.equal(phaseOf(loan, read(18_000, 5_000), NOW), "open");
  assert.equal(phaseOf({ ...loan, status: CLOSED }, read(18_000, 0), NOW), "forgiven");
});

test("errors come out in plain words", () => {
  assert.match(explain(new UserRejectedRequestError(new Error("denied"))), /You cancelled/);
  assert.match(explain(Object.assign(new Error("nope"), { code: 4001 })), /You cancelled/);
  assert.match(explain(new InsufficientFundsError()), /out of test BNB/);
  assert.match(explain(Object.assign(new Error("x"), { name: "RelayerRequestError" })), /Zama’s test network/);
  assert.match(explain("not even an error"), /Try again/);
});

test("an error that contains itself doesn't hang the page", () => {
  const loop = new TypeError("loop");
  loop.cause = loop;
  assert.match(explain(loop), /Try again/);
});
