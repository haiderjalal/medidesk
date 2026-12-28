import "server-only";

import { notFound } from "next/navigation";
import { z } from "zod";

import { getMyPortal, type Portal } from "@/features/portal/repositories/portal.repository";
import { requirePageUser } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";

/** For portal pages. An account that is not the visitor's looks the same as one that does not exist. */
export async function requirePagePortal(accountId: string): Promise<Portal> {
  if (!z.uuid().safeParse(accountId).success) notFound();
  await requirePageUser(`/portal/${accountId}`);
  try {
    return await getMyPortal(accountId);
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
}
