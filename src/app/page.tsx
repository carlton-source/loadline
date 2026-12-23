import Link from "next/link";
import { LoadScene } from "@/components/load-scene";
import { Mark } from "@/components/mark";
import { explorer, run } from "@/lib/run";
import site from "@/lib/site.json";

export default function Home() {
  return (
    <main>
      <div className="stage">
        <header className="flex items-center gap-2 px-(--gutter) pt-3 pb-2 sm:gap-4 lg:pt-5 lg:pb-3">
          <p className="mr-auto flex min-h-11 items-center gap-2 font-stencil text-[1.5rem] leading-none uppercase sm:text-[1.75rem]">
            <Mark className="size-7" />
            {site.name}
          </p>
          <Link className="btn btn-secondary max-lg:hidden" href="/lend">
            Fund a request
          </Link>
          <Link className="btn btn-primary" href="/borrow">
            Open a debt line
          </Link>
        </header>
        <h1 className="headline px-(--gutter) pt-1 lg:pt-3">{site.thesis}</h1>
        <LoadScene run={run} />
      </div>

      <div className="grid gap-10 border-t border-divider px-(--gutter) py-14 lg:grid-cols-3 lg:gap-6 lg:py-20">
        <section className="flex flex-col items-start gap-5 lg:col-span-3 lg:pb-6" aria-labelledby="try">
          <div className="path">
            <h2 id="try">Play every part yourself</h2>
            <p className="max-w-[60ch]">
              Set a limit, ask three lenders, and answer for each of them. Every loan is a real transaction on BSC testnet. You don&rsquo;t
              need a wallet, an account or any money.
            </p>
          </div>
          <Link className="btn btn-primary" href="/borrow">
            Start a practice run
          </Link>
        </section>
        <section id="borrower" className="path">
          <h2>Borrower</h2>
          <ol>
            <li>Open a debt line with an encrypted limit.</li>
            <li>Ask a lender for a loan.</li>
            <li>Repay the lender. Your line frees up again.</li>
          </ol>
        </section>
        <section id="lender" className="path">
          <h2>Lender</h2>
          <ol>
            <li>Open the request a borrower sent you.</li>
            <li>Check the loan and the limit. Only you and the borrower can read the loan.</li>
            <li>Fund it. If it would go over the limit, it pays out 0.</li>
          </ol>
        </section>
        <section id="public" className="path">
          <h2>Public</h2>
          <ul>
            <li>Hidden: every amount, every limit, and whether a loan was refused.</li>
            <li>Visible: wallet addresses, times, due dates and contract events.</li>
          </ul>
        </section>
        {run && (
          <section className="path lg:col-span-3" aria-labelledby="proof">
            <h2 id="proof">The refusal doesn&rsquo;t show</h2>
            <p className="max-w-[65ch]">
              Loan 2 was paid and loan 3 was refused. Onchain, both emit the same events and use the same gas. Check the transactions
              yourself.
            </p>
            <ul className="proof">
              {run.loans.map((l) => (
                <li key={l.id}>
                  <a href={`${explorer}/tx/${l.tx}`}>
                    <b>Loan {l.id}</b>
                    <span>{l.gas.toLocaleString("en-US")} gas</span>
                    <span className="text-text-muted">
                      {l.tx.slice(0, 6)}…{l.tx.slice(-4)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="max-w-[65ch] text-text-muted lg:col-span-3">
          Where this stands: Loadline runs on BSC testnet, with test dollars only. The contract has not been audited.
        </p>
      </div>
    </main>
  );
}
