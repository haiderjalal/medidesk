import type { LucideProps } from "lucide-react";
import type { ReactElement } from "react";

/** Lucide has no tooth. Drawn on its 24px grid with its stroke style. */
export function ToothIcon({ size = 24, strokeWidth = 2, ...props }: Omit<LucideProps, "ref">): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 5.500C10.500 4 8.800 3 7 3 4.500 3 3 5 3 7.500c0 2.500 1 4 1.500 6C5 16 5.500 21 7.500 21c2.200 0 1.800-6 4.500-6s2.300 6 4.500 6c2 0 2.500-5 3-7.500.5-2 1.500-3.500 1.500-6C21 5 19.500 3 17 3c-1.800 0-3.500 1-5 2.500Z" />
      <path d="M12 5.500c.8.700 1.700 1.200 2.700 1.500" />
    </svg>
  );
}
