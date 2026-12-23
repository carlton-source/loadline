import Link from "next/link";
import { LOADLINE } from "@/lib/chain";
import { explorer } from "@/lib/run";
import site from "@/lib/site.json";
import { Mark } from "./mark";
import "./site.css";

export const CODE = "https://github.com/carlton-source/loadline";
export const SOURCE = `https://repo.sourcify.dev/97/${LOADLINE}`;

/** The bar on every page that isn't a tool. */
export function SiteBar() {
  return (
    <header className="site-bar">
      <Link href="/" className="site-name">
        <Mark className="size-7" />
        {site.name}
      </Link>
      <nav aria-label="Main" className="site-nav">
        <Link className="link" href="/docs">
          How it works
        </Link>
        <a className="link" href={CODE}>
          Code
        </a>
        <Link className="btn btn-secondary" href="/lend">
          Fund a request
        </Link>
      </nav>
      <Link className="btn btn-primary" href="/borrow">
        Open a debt line
      </Link>
    </header>
  );
}

const groups: [string, [string, string][]][] = [
  ["Use it", [["Borrow", "/borrow"], ["Lend", "/lend"], ["See the public view", "/public"]]],
  ["Understand it", [["How it works", "/docs"], ["Who can decrypt what", "/docs#encrypted"], ["Limits", "/docs#limits"], ["Before mainnet", "/docs#mainnet"]]],
  ["Check it", [["Contract on BscScan", `${explorer}/address/${LOADLINE}`], ["Contract source", SOURCE], ["Code on GitHub", CODE]]],
];

/** Every page ends below the waterline. */
export function Footer() {
  return (
    <footer className="deep">
      <svg className="deep-swell" viewBox="0 0 1200 12" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 6C150 0 300 0 450 6S750 12 900 6 1125 0 1200 5V12H0Z" />
      </svg>
      <div className="deep-grid">
        <div className="deep-about">
          <Link href="/" className="site-name">
            <Mark className="size-7" />
            {site.name}
          </Link>
          <p>{site.thesis}</p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>
              {links.map(([label, href]) => (
                <li key={href}>{href.startsWith("/") ? <Link href={href} prefetch={false}>{label}</Link> : <a href={href}>{label}</a>}</li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="deep-note">
        On BSC testnet, with test dollars only. Not audited. Encrypted with the{" "}
        <a className="link" href="https://docs.zama.org/protocol">
          Zama Protocol
        </a>
        .
      </p>
    </footer>
  );
}
