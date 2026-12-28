import { FileX } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function PortalNotFound(): ReactElement {
  return <StateMessage icon={FileX} title="This is not available">The clinic may have stopped sharing it, or your access may have ended. <Link className="link" href="/portal">Go to the patient portal</Link></StateMessage>;
}
