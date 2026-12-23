import type { Metadata } from "next";
import { CODE, Footer, SiteBar, SOURCE } from "@/components/site";
import { explorer, run } from "@/lib/run";
import site from "@/lib/site.json";
import "./docs.css";

export const metadata: Metadata = {
  title: `How ${site.name} works`,
  description: "What stays encrypted, who can decrypt it, what the contract does, its limits, and what is left before mainnet.",
};

const sections = [
  ["how", "How it works"],
  ["encrypted", "What stays encrypted"],
  ["refusal", "Why a refusal doesn’t show"],
  ["contract", "The contract"],
  ["limits", "Limits"],
  ["mainnet", "Before mainnet"],
] as const;

const reads: [string, string, string, string, string][] = [
  ["Debt limit", "Yes", "Yes", "Only if asked for a loan", "No"],
  ["A loan’s amounts", "Yes", "Yes", "No", "No"],
  ["Whether a loan paid out", "Yes", "Yes", "No", "No"],
  ["Total debt", "Yes", "No", "No", "No"],
  ["Who asked whom, when, and the due date", "Yes", "Yes", "Yes", "Yes"],
];

const calls: [string, string, string][] = [
  ["openLine", "Borrower", "Sets the encrypted limit. Once per address. It can never go up."],
  ["lowerLimit", "Borrower", "Lowers the limit. A higher number changes nothing."],
  ["ask", "Borrower", "Sends one lender an encrypted request, and lets that lender read it and the limit."],
  ["fund", "Lender", "Checks the limit on encrypted values, then pays out in full or pays 0."],
  ["repay", "Borrower", "Pays back all or part. It never takes more than is owed, and the room comes back."],
  ["forgive", "Lender", "Writes off what is left, and frees that room. It can’t be undone."],
  ["withdrawAsk", "Either", "Cancels a request nobody has funded yet."],
  ["refreshLimit", "Lender", "Asks to read the borrower’s limit again after they lowered it."],
];

export default function Docs() {
  return (
    <>
    <SiteBar />
    <div className="docs">
      <nav className="docs-nav" aria-label="On this page">
        <ul>
          {sections.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`}>{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <main>
        <h1 className="headline">How {site.name} works</h1>
        <p className="docs-lede">{site.lede}</p>

        <section id="how">
          <h2>How it works</h2>
          <ol>
            <li>
              <b>The borrower opens a line.</b> Their browser encrypts one number, the most they can owe through {site.name}. The contract
              stores it encrypted.
            </li>
            <li>
              <b>The borrower asks a lender.</b> The amount and what comes back are encrypted too. That lender can read them, and the limit.
            </li>
            <li>
              <b>The lender funds the loan.</b> The contract adds the loan to the encrypted total and compares it with the limit, without
              decrypting either. If it fits, the money moves. If it doesn&rsquo;t, the lender sends 0.
            </li>
            <li>
              <b>The borrower repays.</b> The total goes down by what was paid, so there is room for the next loan.
            </li>
          </ol>
          <p>
            The money goes straight from one party to the other. The contract never holds it. Before funding or repaying, you let the contract
            move your test dollars. That permission lasts 30 days.
          </p>
        </section>

        <section id="encrypted">
          <h2>What stays encrypted</h2>
          <p>
            The limit, each loan, what it paid out, what is still owed, and the total are all encrypted onchain. The numbers you type are
            encrypted in your browser before they are sent. The table shows who can decrypt each value.
          </p>
          <table className="reads">
            <thead>
              <tr>
                <th scope="col">Value</th>
                <th scope="col">Borrower</th>
                <th scope="col">That loan&rsquo;s lender</th>
                <th scope="col">Other lenders</th>
                <th scope="col">Public</th>
              </tr>
            </thead>
            <tbody>
              {reads.map(([value, ...who]) => (
                <tr key={value}>
                  <th scope="row">{value}</th>
                  {["Borrower", "That loan’s lender", "Other lenders", "Public"].map((label, i) => (
                    <td key={label} data-label={label} data-no={who[i] === "No" || undefined}>
                      {who[i]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Why encrypt at all? The total combines numbers from rival lenders. If it were public, or kept by one company, each lender&rsquo;s
            business would be on show. Here nobody has to hold it.
          </p>
          <p>
            The encryption is{" "}
            <a className="link" href="https://docs.zama.org/protocol/protocol/overview/kms">
              Zama&rsquo;s
            </a>
            , so you also trust Zama&rsquo;s network. On mainnet, 13 separate operators each hold a share of the decryption key, and no single
            one can decrypt a value.
          </p>
        </section>

        <section id="refusal">
          <h2>Why a refusal doesn&rsquo;t show</h2>
          <p>
            A contract that stopped with an error would tell everyone the borrower had run out of room. So a refused loan completes like any
            other. It sends an encrypted 0, which looks the same as an encrypted 18,000.
          </p>
          {run && (
            <p>
              In our published run, loan 2 was paid and loan 3 was refused. Both used{" "}
              <a className="link" href={`${explorer}/tx/${run.loans[1].tx}`}>
                {run.loans[1].gas.toLocaleString("en-US")}
              </a>{" "}
              and{" "}
              <a className="link" href={`${explorer}/tx/${run.loans[2].tx}`}>
                {run.loans[2].gas.toLocaleString("en-US")}
              </a>{" "}
              gas and emitted 36 events of the same layout. What people do later, such as repaying, can still hint at what happened.
            </p>
          )}
        </section>

        <section id="contract">
          <h2>The contract</h2>
          {run && (
            <p>
              It runs on BSC testnet at{" "}
              <a className="link break-all" href={`${explorer}/address/${run.contract}`}>
                {run.contract}
              </a>
              . You can{" "}
              <a className="link" href={SOURCE}>
                read its source
              </a>
              , which Sourcify confirms is exactly what is deployed. It has no owner and no upgrade switch, so nobody can change the rules, us
              included.
            </p>
          )}
          <dl className="calls">
            {calls.map(([name, who, what]) => (
              <div key={name}>
                <dt>
                  <code>{name}</code>
                  <span>{who}</span>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <p>
            <a className="link" href={`${CODE}/blob/main/contracts/test/Loadline.t.sol`}>
              Twenty tests
            </a>{" "}
            run on every change. They try to read another lender&rsquo;s loan, wrap the total with huge numbers, raise the limit,
            fund without the money, act as someone else and fund twice. One uses random amounts to check that the total always matches the open
            loans.
          </p>
        </section>

        <section id="limits">
          <h2>Limits</h2>
          <ul>
            <li>It counts only loans made through this contract. A borrower can still borrow elsewhere.</li>
            <li>One address has one line, and a borrower could use a second address.</li>
            <li>It limits debt. It doesn&rsquo;t check collateral.</li>
            <li>A refused lender learns that the room left was less than the amount owed.</li>
            <li>We haven&rsquo;t interviewed any lenders yet, so we don&rsquo;t know whether they would use a shared contract.</li>
            <li>Turning ordinary test dollars into encrypted ones is public, amount included.</li>
            <li>Test network, test dollars, no audit.</li>
          </ul>
        </section>

        <section id="mainnet">
          <h2>Before mainnet</h2>
          <h3>Ready</h3>
          <ul>
            <li>
              The contract needs no code change. It picks Zama&rsquo;s addresses by network, and{" "}
              <a className="link" href="https://docs.zama.org/protocol/addresses/mainnet/core.md">
                Zama&rsquo;s BNB Smart Chain addresses
              </a>{" "}
              are built in. Contracts are already deployed at them, and{" "}
              <a className="link" href="https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain">
                Zama plans to open that network in 2027
              </a>
              . We haven&rsquo;t deployed ours there.
            </li>
            <li>Funding a loan uses about 8% of the encrypted computation Zama allows in one transaction.</li>
          </ul>
          <h3>Still needed, in order</h3>
          <ol>
            <li>
              <b>Lenders.</b> Talk to credit desks, and run a testnet pilot with one borrower and its real lenders.
            </li>
            <li>
              <b>One line per company.</b> Tie each line to a verified company, so a second address stops being a way around the limit.
            </li>
            <li>
              <b>An independent audit</b> of the contract, including what its public activity gives away.
            </li>
            <li>
              <b>A confidential dollar on BNB Smart Chain.</b> On 23 December 2026, Zama&rsquo;s{" "}
              <a className="link" href="https://docs.zama.org/protocol/addresses/mainnet/apps.md">
                list of mainnet tokens
              </a>{" "}
              had none there. Loadline works with any token that follows the same standard, <span className="whitespace-nowrap">ERC-7984</span>.
            </li>
            <li>
              <b>Browser support.</b> The version of Zama&rsquo;s browser library we use has no BNB Smart Chain mainnet setting yet.
            </li>
          </ol>
        </section>
      </main>
    </div>
    <Footer />
    </>
  );
}
