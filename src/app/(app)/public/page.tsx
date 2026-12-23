import type { Metadata } from "next";
import { PublicView } from "@/components/app/public-view";
import site from "@/lib/site.json";

const description = "What everyone else can see of a line: that loans exist, and none of the numbers.";
export const metadata: Metadata = { title: `Public · ${site.name}`, description };

export default function Page() {
  return <PublicView />;
}
