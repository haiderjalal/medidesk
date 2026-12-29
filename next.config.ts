import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  typedRoutes: false,
  // Patient documents are uploaded through a server action. Vercel refuses requests above 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Other projects sit beside this one, so state the root instead of letting it be guessed.
  turbopack: { root: import.meta.dirname },
  // The Content-Security-Policy is per request and set in src/proxy.ts.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        // Invitation links carry a token in the path, so never send a referrer.
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;
