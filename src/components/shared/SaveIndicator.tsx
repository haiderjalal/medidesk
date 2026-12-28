import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import type { ReactElement } from "react";

import type { SaveState } from "@/lib/draftSaver";

const LABELS = { saved: "Draft saved", waiting: "Saving…", saving: "Saving…", failed: "Not saved" } as const;

export function SaveIndicator({ state }: { state: SaveState }): ReactElement {
  const Icon = state.status === "saved" ? CircleCheck : state.status === "failed" ? CircleAlert : LoaderCircle;
  return (
    <p role="status" className={`inline-flex items-center gap-1.5 text-sm font-medium ${state.status === "failed" ? "text-danger-text" : "text-muted"}`}>
      <Icon aria-hidden="true" size={16} />{LABELS[state.status]}
    </p>
  );
}
