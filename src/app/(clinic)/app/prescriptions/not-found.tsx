import { Pill } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function PrescriptionNotFound(): ReactElement {
  return <StateMessage title="Prescription not found" icon={Pill}>It may belong to another clinic you work for. <Link className="link" href="/app/consultations">Go to consultations</Link></StateMessage>;
}
