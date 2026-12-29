import { ContactRound } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function PatientNotFound(): ReactElement {
  return <StateMessage heading="h1" title="Patient not found" icon={ContactRound}>They may belong to another clinic you work for. <Link className="link" href="/app/patients">Go to patients</Link></StateMessage>;
}
