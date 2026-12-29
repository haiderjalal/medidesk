"use client";

import { AlertDialog } from "radix-ui";
import { useRef, type ReactElement, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { DIALOG_CONTENT, DIALOG_OVERLAY } from "@/components/ui/dialogStyles";

interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** Use this when "Cancel" could be read as the action itself. */
  dismissLabel?: string;
  /** For steps that are important but take nothing away. */
  tone?: "danger" | "primary";
  isPending: boolean;
  /** Something in the dialog still has to be filled in. */
  isBlocked?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}

export function ConfirmationDialog(props: ConfirmationDialogProps): ReactElement {
  const opener = useRef<Element | null>(null);
  return (
    <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={DIALOG_OVERLAY} />
        <AlertDialog.Content
          className={DIALOG_CONTENT}
          onOpenAutoFocus={() => { opener.current = document.activeElement; }}
          onCloseAutoFocus={(event) => {
            // The dialog has no trigger of its own, so without this a keyboard user would start again at the top of the page.
            if (!(opener.current instanceof HTMLElement) || !opener.current.isConnected) return;
            event.preventDefault();
            opener.current.focus();
          }}
        >
          <AlertDialog.Title className="font-heading text-lg font-bold">{props.title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted">{props.description}</AlertDialog.Description>
          {props.children ? <div className="mt-4">{props.children}</div> : null}
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="outline">{props.dismissLabel ?? "Cancel"}</Button></AlertDialog.Cancel>
            <Button variant={props.tone ?? "danger"} disabled={props.isPending || props.isBlocked} onClick={props.onConfirm}>{props.isPending ? "Working…" : props.confirmLabel}</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
