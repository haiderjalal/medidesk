import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { ForgotPasswordForm } from "@/features/authentication/components/ForgotPasswordForm";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage(): ReactElement {
  return (
    <AuthCard icon={KeyRound} title="Reset your password" description="We will email you a link." footer={<Link className="link" href="/login">Back to sign in</Link>}>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
