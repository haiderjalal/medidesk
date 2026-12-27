"use client";

import Image from "next/image";
import { useState, useTransition, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { startSetupAction } from "@/features/authentication/actions/twoStep.actions";
import { CodeForm } from "@/features/authentication/components/CodeForm";
import type { NewAuthenticator } from "@/features/authentication/services/twoStep.service";

export function AuthenticatorSetup({ isFirst }: { isFirst: boolean }): ReactElement {
  const [setup, setSetup] = useState<NewAuthenticator | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const start = (): void =>
    startTransition(async () => {
      try {
        const result = await startSetupAction();
        if (result.success) setSetup(result.data);
        setError(result.success ? null : result.message);
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });
  if (!setup) {
    return (
      <div className="space-y-3">
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button className="w-full" disabled={isPending} onClick={start}>{isPending ? "Preparing…" : isFirst ? "Set up an authenticator" : "Add a backup authenticator"}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p>Scan this with an authenticator app such as Google Authenticator or Microsoft Authenticator.</p>
      <Image unoptimized src={setup.qrCode} alt="QR code for your authenticator app" width={200} height={200} className="mx-auto rounded-lg border border-line bg-white p-2" />
      <details>
        <summary className="cursor-pointer text-primary">Cannot scan it?</summary>
        <p className="mt-2">Enter this key in the app: <span className="font-mono break-all select-all">{setup.secret}</span></p>
      </details>
      <CodeForm authenticators={[{ id: setup.factorId, label: "New authenticator" }]} next="/account/security?saved=1" submitLabel="Turn on" />
    </div>
  );
}
