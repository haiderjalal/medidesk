import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { ResetPasswordForm } from "@/features/authentication/components/ResetPasswordForm";
import { requirePageUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage(): Promise<ReactElement> {
  // Supabase also refuses a new password until the second step is done.
  await requirePageUser("/reset-password");
  return <AuthCard icon={KeyRound} title="Choose a new password" description="Your other devices will be signed out."><ResetPasswordForm /></AuthCard>;
}
