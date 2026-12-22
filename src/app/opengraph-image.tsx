import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the ship's side and its
// load line, in the page's own colours. It carries no amounts, so it can't go out of date.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const white = "#f2efe4";
const LINE = 440; // y of the painted limit

export default async function Image() {
  const font = await readFile(join(process.cwd(), "src/assets/BigShoulders-Black.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#1b2a28", color: white, fontFamily: "Big Shoulders" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: LINE - 60, height: 60, background: "#1d2927", borderTop: "4px solid #5c6b66" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: LINE, bottom: 0, background: "#5c2a20" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: LINE + 60, bottom: 0, background: "linear-gradient(#1f7f74, #0f4c49)", borderTop: "3px solid #bfeee1" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: LINE - 5, height: 10, background: white }} />
        <div style={{ position: "absolute", left: 940, top: LINE - 95, width: 190, height: 190, borderRadius: 95, border: `26px solid ${white}` }} />
        <div style={{ position: "absolute", left: 64, top: 48, fontSize: 44, letterSpacing: 1 }}>{site.name.toUpperCase()}</div>
        <div style={{ position: "absolute", left: 64, top: 116, width: 1080, fontSize: 84, lineHeight: 0.98 }}>{site.thesis.toUpperCase()}</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Big Shoulders", data: font, weight: 900, style: "normal" }] },
  );
}
