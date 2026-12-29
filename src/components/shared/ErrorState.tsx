"use client";

import { CloudAlert } from "lucide-react";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";

export function ErrorState({ reset }: { reset: () => void }): ReactElement {
  return (
    <StateMessage heading="h1" icon={CloudAlert} title="This page could not be loaded">
      <p>Nothing was lost. Try again, and contact support if it keeps happening.</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </StateMessage>
  );
}
