import type { CSSProperties } from "react";
import { fmt } from "@/lib/money";
import "./hold.css";

// The live scene. Height is money: the hold is as deep as the limit, each loan is as tall as what is
// owed on it, and the water stands at the total. What someone can't see is left out, never blurred.

export type Box = {
  id: string | number;
  title: string;
  /** Where it stands, when that isn't plain from the picture. Left out where there is no space. */
  note?: string;
  amount: number;
  /** What it takes up under the limit. */
  size: number;
  place: "hold" | "crane";
  look?: "plain" | "refused" | "draft" | "over";
};

const vars = (v: Record<string, number | string>) => v as CSSProperties;

export function Hold({ limit, owed, boxes, hidden = false, draftLimit, sealed }: {
  /** Null when there is no line yet, or when this person can't read it. */
  limit: number | null;
  owed: number | null;
  boxes: Box[];
  /** Other people's loans may exist, and this person can't see them. */
  hidden?: boolean;
  draftLimit?: number | null;
  sealed?: string;
}) {
  const scale = limit ?? draftLimit ?? Math.max(1, ...boxes.map((b) => b.size * 2.5));
  const lifted = boxes.find((b) => b.place === "crane");
  const stacked = (index: number) => boxes.slice(0, index).reduce((sum, b) => sum + (b.place === "hold" ? b.size : 0), 0);
  const placed = boxes.map((box, i) => ({ ...box, at: box.place === "hold" ? stacked(i) : 0 }));
  const drafted = (b: Box) => b.look === "draft" || b.look === "over";
  // While a new total is being decrypted, the water stands at the loans that are known.
  const total = owed ?? boxes.reduce((sum, b) => sum + (b.place === "hold" && !drafted(b) ? b.size : 0), 0);
  const room = limit === null || owed === null ? null : limit - total;
  const words = [
    limit === null ? "" : `Limit ${fmt(limit)}.`,
    room === null ? "" : `${fmt(total)} owed, ${fmt(Math.max(0, room))} room left.`,
    ...boxes.filter((b) => !drafted(b)).map((b) => `${b.title}${b.note ?? ""}: ${fmt(b.amount)}${b.place === "crane" ? ", on the crane" : ""}.`),
    hidden ? "Everything else is hidden." : "",
  ];

  return (
    <div className="hold" data-hidden={hidden} data-line={limit !== null} data-over={boxes.some((b) => b.look === "over")} style={vars({ "--owed": Math.min(1, total / scale) })}>
      <p className="sr-only">{words.join(" ")}</p>
      <div className="hold-scene" aria-hidden="true">
        <div className="hold-ship" />
        <div className="hold-water">
          <svg viewBox="0 0 1200 8" preserveAspectRatio="none">
            <path className="hold-swell" d="M0 8V5C150 0 250 0 400 4S650 8 800 4s250-4 400 0V8Z" />
            <path className="hold-crest" d="M0 5C150 0 250 0 400 4S650 8 800 4s250-4 400 0" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div className="hold-bay" />
        <div className="hold-fog" />
        {limit !== null && (
          <div className="hold-scale">
            {[1, 2, 3, 4].map((n) => (
              <i key={n} style={vars({ "--at": n / 5 })}>{compact((limit * n) / 5)}</i>
            ))}
          </div>
        )}
        {room !== null && room > 0 && (
          <p className="hold-room" style={vars({ "--chars": fmt(room).length })}>
            Room left <b>{fmt(room)}</b>
          </p>
        )}
        <div className="hold-line" />
        <p className="hold-limit">{limit !== null ? `Limit ${fmt(limit)}` : draftLimit ? `Limit ${fmt(draftLimit)}` : (sealed ?? "")}</p>
        <div className="hold-beam" />
        <div className="hold-crane" data-loaded={!!lifted} style={vars({ "--size": lifted ? Math.min(0.5, lifted.size / scale) : 0 })}>
          <i className="hold-trolley" />
          <i className="hold-falls" />
          <i className="hold-hook" />
          <svg className="hold-sling" viewBox="0 0 200 60" preserveAspectRatio="none">
            <path d="M100 4 6 60M100 4 194 60" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        {placed.map((box, i) => (
          <div
            key={box.id}
            className="hold-box"
            data-place={box.place}
            data-look={drafted(box) ? "draft" : (box.look ?? "plain")}
            data-over={box.look === "over"}
            data-tone={i % 2}
            style={vars({ "--size": box.size / scale, "--at": box.at / scale, "--chars": fmt(box.amount).length })}
          >
            <b>{fmt(box.amount)}</b>
            <span>{box.title}{box.note && <em>{box.note}</em>}</span>
          </div>
        ))}
        {hidden && <p className="hold-hidden">Everything else is hidden</p>}
      </div>
    </div>
  );
}

const compact = (usd: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(usd).replace("K", "k");
