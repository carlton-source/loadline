import type { Metadata } from "next";
import { Borrow } from "@/components/app/borrow";
import site from "@/lib/site.json";

const description = "Set one encrypted debt limit, ask lenders for loans, and see what you owe.";
export const metadata: Metadata = { title: `Borrow · ${site.name}`, description };

export default function Page() {
  return <Borrow />;
}
