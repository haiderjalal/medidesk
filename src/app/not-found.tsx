import { SearchX } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function NotFound(): ReactElement {
  return (
    <main className="mx-auto max-w-xl p-6 sm:py-24">
      <StateMessage heading="h1" icon={SearchX} title="Page not found"><Link className="link" href="/start">Go to your workspace</Link></StateMessage>
    </main>
  );
}
