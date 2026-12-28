"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { ActionResult } from "@/types/action";

interface ActionRunner {
  run: (action: () => Promise<ActionResult<unknown>>, onSuccess?: () => void) => void;
  isPending: boolean;
  error: string | null;
}

/**
 * For buttons and selects that call an action without a form. An action that revalidates a path
 * already returns the updated page, so the page is loaded again only when something went wrong.
 */
export function useActionRunner(): ActionRunner {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run: ActionRunner["run"] = (action, onSuccess) => {
    startTransition(async () => {
      try {
        const result = await action();
        setError(result.success ? null : result.message);
        if (result.success) return onSuccess?.();
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
      router.refresh();
    });
  };
  return { run, isPending, error };
}
