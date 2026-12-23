"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { fmt } from "@/lib/money";
import { fmtDay, PHASE_WORD, phaseOf, type Loan } from "@/lib/loan";
import type { Opened } from "@/lib/zama";
import { Sealed } from "./parts";

/** Every loan this person can see, newest first. The picture above says the same thing. */
export function Manifest({ title, who, columns, loans, values, now, selected, href, nameOf }: {
  title: string;
  who: string;
  columns: [string, string];
  loans: Loan[];
  values: Opened["values"];
  now: number;
  selected?: number;
  href: (id: number) => string;
  nameOf: (loan: Loan) => ReactNode;
}) {
  if (loans.length === 0) return null;
  const amount = (handle: Loan["owed"]) => (values[handle] === undefined ? <Sealed>Encrypted</Sealed> : fmt(values[handle]));
  return (
    <section className="manifest" aria-labelledby="manifest">
      <h2 id="manifest">{title}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{who}</th>
            <th scope="col" className="num">{columns[0]}</th>
            <th scope="col" className="num">{columns[1]}</th>
            <th scope="col">Due</th>
            <th scope="col">State</th>
          </tr>
        </thead>
        <tbody>
          {loans.map((loan) => {
            const phase = phaseOf(loan, values, now);
            const undecided = loan.decidedAt === 0 && phase !== "withdrawn";
            const cell = (was: Loan["owed"], is: Loan["owed"], word: string) =>
              phase === "withdrawn" ? "0" : undecided ? <span className="sealed">{amount(was)} {values[was] !== undefined && word}</span> : amount(is);
            return (
              <tr key={loan.id} data-selected={loan.id === selected}>
                <th scope="row">
                  <Link href={href(loan.id)} scroll={false} aria-current={loan.id === selected ? "true" : undefined}>
                    {nameOf(loan)}
                  </Link>
                </th>
                <td className="num" data-label={columns[0]}>{cell(loan.principal, loan.paidOut, "asked")}</td>
                <td className="num" data-label={columns[1]}>{cell(loan.owed, loan.outstanding, "if paid")}</td>
                <td data-label="Due">{fmtDay(loan.due)}</td>
                <td>
                  <span className="phase" data-phase={phase}>{PHASE_WORD[phase]}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
