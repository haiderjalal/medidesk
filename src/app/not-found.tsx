import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function NotFound(): ReactElement {
  return (
    <main className="mx-auto max-w-xl p-6">
      <StateMessage title="Page not found"><Link className="text-primary underline" href="/start">Go to your workspace</Link></StateMessage>
    </main>
  );
}
