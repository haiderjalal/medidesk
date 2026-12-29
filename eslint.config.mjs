import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "coverage/**", "next-env.d.ts"] },
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": "error",
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "@/lib/supabase/admin", message: "This client bypasses RLS. Only modules listed in eslint.config.mjs may use it." }] },
      ],
    },
  },
  { files: ["src/lib/security/rateLimit.ts", "src/lib/observability/health.ts", "src/features/dataExport/repositories/export.repository.ts", "src/features/onlineBooking/repositories/publicClinic.repository.ts", "src/features/notifications/repositories/outbox.repository.ts"], rules: { "no-restricted-imports": "off" } },
  { files: ["src/lib/logger.ts", "tests/load/**", "scripts/**"], rules: { "no-console": "off" } },
];

export default config;
