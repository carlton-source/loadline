import type { CSSProperties, ReactNode } from "react";
import { explorer, type Run, type RunLoan } from "@/lib/run";
import "./load-scene.css";

// The signature: a ship's side, its cargo and the load line. Loans are containers, the water is
// the debt, the painted line is the limit. The view switch is plain radio buttons and CSS, so it
// works before any JavaScript loads.

const usd = new Intl.NumberFormat("en-US");
const vars = (v: Record<string, number>) => v as CSSProperties;

type View = { value: string; label: string; status: ReactNode };

function viewsFor(run: Run | null): View[] {
  const lender = "sees one loan and the limit.";
  const hidden = "The total and the other loans stay hidden.";
  const pub: View = {
    value: "public",
    label: "Public",
    status: (
      <>
        <b>The public sees that loans exist.</b> Every amount is encrypted, and a refusal looks like any other loan.
      </>
    ),
  };
  if (!run) {
    return [
      {
        value: "borrower",
        label: "Borrower",
        status: (
          <>
            <b>The borrower sees everything:</b> the limit, the total and every loan.
          </>
        ),
      },
      { value: "lender", label: "Lender", status: <><b>A lender {lender}</b> {hidden}</> },
      pub,
    ];
  }
  const refused = run.loans.filter((l) => l.paid === 0);
  return [
    {
      value: "borrower",
      label: "Borrower",
      status: (
        <>
          <b>The borrower sees everything.</b> {usd.format(run.drawn)} of {usd.format(run.limit)} used.
          {refused.length > 0 && " The third loan would go over the limit, so it paid out 0."}
        </>
      ),
    },
    ...run.loans.map((l) => ({
      value: `l${l.id}`,
      label: `Lender ${l.id}`,
      status:
        l.paid > 0 ? (
          <><b>Lender {l.id} {lender}</b> {hidden}</>
        ) : (
          <><b>Lender {l.id} sees that their loan paid out 0.</b> It would have gone over the limit. The total stays hidden.</>
        ),
    })),
    pub,
  ];
}

function Container({ loan, below = 0, limit }: { loan: RunLoan; below?: number; limit: number }) {
  return (
    <div className="ls-box" data-loan={loan.id} style={vars({ "--size": loan.owed / limit, "--below": below / limit })}>
      <b>{usd.format(loan.owed)}</b>
      <span>
        Lender {loan.id}
        {loan.paid === 0 && ": paid 0"}
      </span>
    </div>
  );
}

export function LoadScene({ run }: { run: Run | null }) {
  const views = viewsFor(run);
  const funded = run?.loans.filter((l) => l.paid > 0) ?? [];
  const refused = run?.loans.find((l) => l.paid === 0);

  return (
    <section className="ls" aria-label="Who sees what" data-signature style={vars({ "--drawn": run ? run.drawn / run.limit : 0 })}>
      <div className="ls-scene">
        <div className="ls-ship" aria-hidden="true" />
        <div className="ls-water" aria-hidden="true">
          <svg viewBox="0 0 1200 8" preserveAspectRatio="none">
            <path className="ls-swell" d="M0 8V5C150 0 250 0 400 4S650 8 800 4s250-4 400 0V8Z" />
            <path className="ls-crest" d="M0 5C150 0 250 0 400 4S650 8 800 4s250-4 400 0" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div className="ls-hold">{!run && <p className="ls-tag">No loans onchain yet</p>}</div>
        <div className="ls-fog" aria-hidden="true" />
        {run && (
          <div className="ls-scale" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <i key={n} style={vars({ "--at": n / 5 })}>
                {usd.format((run.limit * n) / 5000)}k
              </i>
            ))}
          </div>
        )}
        {run &&
          funded.map((l, i) => (
            <Container key={l.id} loan={l} limit={run.limit} below={funded.slice(0, i).reduce((s, f) => s + f.owed, 0)} />
          ))}
        <div className="ls-line" aria-hidden="true" />
        <div className="ls-disc" aria-hidden="true" />
        <p className="ls-limit">
          <span className="ls-known">{run ? `Limit ${usd.format(run.limit)}` : "Limit"}</span>
          <span className="ls-sealed-limit">Limit encrypted</span>
        </p>
        <div className="ls-beam" aria-hidden="true" />
        <div className="ls-lift" style={vars({ "--size": run && refused ? refused.owed / run.limit : 0.36 })}>
          <i className="ls-trolley" aria-hidden="true" />
          <i className="ls-falls" aria-hidden="true" />
          <i className="ls-hook" aria-hidden="true" />
          {run && refused && (
            <>
              <svg className="ls-sling" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
                <path d="M100 26 8 60M100 26 192 60" vectorEffect="non-scaling-stroke" />
              </svg>
              <Container loan={refused} limit={run.limit} />
            </>
          )}
        </div>
        <p className="ls-tag ls-hidden">Everything else is hidden</p>
      </div>

      <div className="ls-dock">
        <fieldset className="ls-views">
          <legend className="sr-only">Look as</legend>
          {views.map((v, i) => (
            <label key={v.value}>
              <input type="radio" name="view" value={v.value} defaultChecked={i === 0} />
              <span>{v.label}</span>
            </label>
          ))}
        </fieldset>
        <div className="ls-status" aria-live="polite">
          {views.map((v) => (
            <p key={v.value} data-view={v.value}>
              {v.status}
            </p>
          ))}
        </div>
        <p className="ls-source">
          {run ? (
            <>
              A real run on BSC testnet, in test dollars. We played every party and published what each decrypted.{" "}
              <a href={`${explorer}/address/${run.contract}`}>Contract, read at block {usd.format(run.block)}</a>
            </>
          ) : (
            "The scene fills in after the first run on BSC testnet. It shows only real values."
          )}
        </p>
      </div>
    </section>
  );
}
