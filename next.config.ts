import type { NextConfig } from "next";
import { KEY_HOST } from "./src/lib/zama-key";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Isolation lets the browser use every core to prove an encrypted amount.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
      ],
    },
    { source: "/zama-keys/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
  ],
  rewrites: async () => [{ source: "/zama-keys/:path*", destination: `${KEY_HOST}/:path*` }],
};

export default nextConfig;
