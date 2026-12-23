import Link from "next/link";
import { LoadScene } from "@/components/load-scene";
import { Footer, SiteBar } from "@/components/site";
import { explorer, run } from "@/lib/run";
import site from "@/lib/site.json";

export default function Home() {
  return (
    <>
    <main>
      <div className="stage">
        <SiteBar />
        <h1 className="headline px-(--gutter) pt-1 pb-3 lg:pt-3">{site.thesis}</h1>
        <LoadScene run={run} />
      </div>

      <div className="grid gap-10 border-t border-divider px-(--gutter) py-14 lg:grid-cols-3 lg:gap-6 lg:py-20">
        <section className="why lg:col-span-3 lg:pb-10" aria-labelledby="why">
          <div className="path">
            <h2 id="why">No lender sees the whole debt</h2>
            <p>
              Rival lenders don&rsquo;t show each other their books, so each one relies on what the borrower tells it. That lets a
              borrower promise the same thing to several of them.
            </p>
            <p>
              The car lender Tricolor collapsed in 2025. Prosecutors say it told its lenders it held far more collateral than it did, and
              pledged some of it more than once. Its former operating chief{" "}
              <a className="link" href="https://www.ttnews.com/articles/ex-tricolor-coo-pleads-guilty">
                pleaded guilty to fraud
              </a>{" "}
              in June 2026. Its founder has pleaded not guilty.
            </p>
          </div>
          <figure className="gap">
            <div className="gap-row">
              <b>$2.2 billion</b>
              <span>of collateral pledged to lenders</span>
            </div>
            <div className="gap-row" data-real>
              <b>$1.4 billion</b>
              <span>of collateral actually there</span>
            </div>
            <figcaption>
              Approximate figures, as alleged in the{" "}
              <a
                className="link"
                href="https://fdicoig.gov/news/investigations-press-releases/ceo-cfo-coo-charged-connection-billion-dollar-collapse-tricolor"
              >
                US indictment of December 2025
              </a>
              .
            </figcaption>
          </figure>
          <div className="path">
            <h2>What encryption makes possible</h2>
            <p className="max-w-[65ch]">
              Loadline adds up every lender&rsquo;s loan without decrypting any of them, and checks the limit before the money moves. Rival
              lenders can hold a borrower to one limit, and none of them opens its books. It limits debt taken through Loadline. It
              doesn&rsquo;t check collateral.
            </p>
          </div>
        </section>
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
          <section className="path lg:col-span-3 lg:pt-6" aria-labelledby="proof">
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
      </div>
    </main>
    <Footer />
    </>
  );
}
