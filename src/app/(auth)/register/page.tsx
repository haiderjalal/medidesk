import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { RegisterForm } from "@/features/authentication/components/RegisterForm";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const next = safeRedirectPath(firstValue((await searchParams).next)) ?? "";
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return (
    <AuthCard title="Create your account" description="Start with a free trial for your clinic." footer={<>Already registered? <Link className="link" href={loginHref}>Sign in</Link></>}>
      <RegisterForm next={next} />
    </AuthCard>
  );
}
