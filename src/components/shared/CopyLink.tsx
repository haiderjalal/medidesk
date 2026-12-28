"use client";

import { useState, type ReactElement } from "react";

import { Button } from "@/components/ui/button";

export function CopyLink({ link }: { link: string }): ReactElement {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
    } catch {
      // Clipboard access can be refused. The link stays visible to copy by hand.
      setCopied(null);
    }
  };
  return (
    <>
      <p className="mt-2 font-mono text-xs break-all select-all">{link}</p>
      <Button variant="outline" className="mt-3" onClick={() => void copy()}>{copied === link ? "Copied" : "Copy link"}</Button>
    </>
  );
}
