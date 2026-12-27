"use client";

import { ArrowLeftRight, ChevronDown, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { useTransition, type ReactElement } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { logoutAction } from "@/features/authentication/actions/auth.actions";

const ITEM = "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 font-medium outline-none data-highlighted:bg-secondary/10 data-highlighted:text-primary";

export function UserMenu({ email }: { email: string }): ReactElement {
  const [isPending, startTransition] = useTransition();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label="Your account" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full p-1 pe-2.5 transition-colors hover:bg-secondary/8">
        <Avatar name={email} className="size-9" />
        <ChevronDown aria-hidden="true" size={16} className="text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-64 animate-pop rounded-2xl border border-line bg-surface p-2 text-sm shadow-lift">
          <DropdownMenu.Label className="px-3 py-2">
            <span className="block text-xs text-muted">Signed in as</span>
            <span className="block truncate font-semibold">{email}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item asChild className={ITEM}><Link href="/account/security"><ShieldCheck aria-hidden="true" size={18} />Security</Link></DropdownMenu.Item>
          <DropdownMenu.Item asChild className={ITEM}><Link href="/select-clinic"><ArrowLeftRight aria-hidden="true" size={18} />Switch clinic</Link></DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} disabled={isPending} onSelect={() => startTransition(() => logoutAction())}><LogOut aria-hidden="true" size={18} />Sign out</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
