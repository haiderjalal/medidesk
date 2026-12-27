"use client";

import type { ReactElement } from "react";

import { ErrorState } from "@/components/shared/ErrorState";

export default function RootError({ reset }: { reset: () => void }): ReactElement {
  return <main className="mx-auto max-w-xl p-6 sm:py-24"><ErrorState reset={reset} /></main>;
}
