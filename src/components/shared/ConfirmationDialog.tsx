"use client";

import { AlertDialog } from "radix-ui";
import type { ReactElement, ReactNode } from "react";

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
  return (
    <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={DIALOG_OVERLAY} />
        <AlertDialog.Content className={DIALOG_CONTENT}>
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
