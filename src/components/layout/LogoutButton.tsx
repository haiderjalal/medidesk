import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { logoutAction } from "@/features/authentication/actions/auth.actions";

export function LogoutButton(): ReactElement {
  return <form action={logoutAction} className="inline"><Button type="submit" variant="ghost">Sign out</Button></form>;
}
