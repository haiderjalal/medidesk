import { redirect } from "next/navigation";

import { resolveStartPath } from "@/features/clinics/services/activeClinic.service";
import { requirePageUser } from "@/lib/auth/guards";

export async function GET(): Promise<never> {
  const user = await requirePageUser();
  redirect(await resolveStartPath(user.id));
}
