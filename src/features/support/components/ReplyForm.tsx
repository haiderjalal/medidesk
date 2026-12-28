"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { platformReplyAction } from "@/features/support/actions/platformSupport.actions";
import { closeRequestAction, replyAction } from "@/features/support/actions/support.actions";
import { useActionRunner } from "@/hooks/useActionRunner";
import type { ActionResult } from "@/types/action";

interface ReplyBoxProps {
  hint?: string;
  canClose: boolean;
  closeLabel: string;
  send: (body: string) => Promise<ActionResult>;
  close: (body: string) => Promise<ActionResult>;
  /** Support always says something when closing. */
  closeNeedsText: boolean;
}

function ReplyBox({ hint, canClose, closeLabel, send, close, closeNeedsText }: ReplyBoxProps): ReactElement {
  const [body, setBody] = useState("");
  const { run, isPending, error } = useActionRunner();
  const isEmpty = body.trim() === "";
  const clear = () => setBody("");
  return (
    <form method="post" className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!isEmpty) run(() => send(body), clear); }}>
      <TextAreaField label="Your message" hint={hint} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending || isEmpty}>{isPending ? "Sending…" : "Send"}</Button>
        {canClose ? <Button variant="outline" disabled={isPending || (closeNeedsText ? isEmpty : !isEmpty)} onClick={() => run(() => close(body), clear)}>{closeLabel}</Button> : null}
      </div>
    </form>
  );
}

export function ClinicReplyForm({ clinicId, requestId, isClosed }: { clinicId: string; requestId: string; isClosed: boolean }): ReactElement {
  const reference = { clinicId, requestId };
  return <ReplyBox hint={isClosed ? "Writing again reopens this request." : "Do not write anything about a patient."} canClose={!isClosed} closeLabel="Close request" closeNeedsText={false} send={(body) => replyAction({ ...reference, body })} close={() => closeRequestAction(reference)} />;
}

export function SupportReplyForm({ requestId }: { requestId: string }): ReactElement {
  return <ReplyBox canClose closeLabel="Send and close" closeNeedsText send={(body) => platformReplyAction({ requestId, body, close: false })} close={(body) => platformReplyAction({ requestId, body, close: true })} />;
}
