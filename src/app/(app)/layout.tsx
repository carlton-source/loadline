import { Suspense } from "react";
import { Hold } from "@/components/app/hold";
import { Desk } from "@/components/app/parts";
import { Shell } from "@/components/app/shell";
import "./app.css";

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Shell>
      <Suspense fallback={<Desk scene={<Hold limit={null} owed={null} boxes={[]} />} panel={<p className="waiting">Opening</p>} />}>{children}</Suspense>
    </Shell>
  );
}
