import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { Notice } from "@/components/shared/Notice";
import { LoginForm } from "@/features/authentication/components/LoginForm";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const params = await searchParams;
  const next = safeRedirectPath(firstValue(params.next)) ?? "";
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";
  return (
    <AuthCard title="Welcome back" description="Sign in to your clinic workspace." footer={<>New to MediDesk? <Link className="link" href={registerHref}>Create an account</Link></>}>
      <div className="space-y-4">
        {params.error ? <Notice tone="warning">That link has expired or was already used. Sign in, or request a new one.</Notice> : null}
        {params.reason === "idle" ? <Notice tone="warning">You were signed out because you were inactive.</Notice> : null}
        <LoginForm next={next} />
      </div>
    </AuthCard>
  );
}
