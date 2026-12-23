import type { Metadata } from "next";
import { Lend } from "@/components/app/lend";
import site from "@/lib/site.json";

const description = "See what a borrower asks of you and their limit, then fund it. A loan over the limit pays out 0.";
export const metadata: Metadata = { title: `Lend · ${site.name}`, description };

export default function Page() {
  return <Lend />;
}
