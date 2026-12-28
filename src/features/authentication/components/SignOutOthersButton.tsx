"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { signOutOthersAction } from "@/features/authentication/actions/auth.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function SignOutOthersButton(): ReactElement {
  const router = useRouter();
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-2">
      <Button variant="outline" disabled={isPending} onClick={() => run(signOutOthersAction, () => router.refresh())}>{isPending ? "Signing out…" : "Sign out all other devices"}</Button>
      {error ? <p role="alert" className="text-danger-text">{error}</p> : null}
    </div>
  );
}
