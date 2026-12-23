import type { Metadata } from "next";
import Link from "next/link";
import { Footer, SiteBar } from "@/components/site";
import site from "@/lib/site.json";

export const metadata: Metadata = { title: `Not found · ${site.name}` };

export default function NotFound() {
  return (
    <>
      <SiteBar />
      <main className="min-h-[60svh] px-(--gutter) py-12">
        <h1 className="headline">There&rsquo;s nothing at this address</h1>
        <p className="mt-4 max-w-[60ch]">
          If someone sent you a request, open the link again. It ends in <code>/lend?loan=</code> and a number.
        </p>
        <Link href="/" className="btn btn-secondary mt-6">
          Back to the start
        </Link>
      </main>
      <Footer />
    </>
  );
}
