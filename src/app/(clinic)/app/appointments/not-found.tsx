import { CalendarCheck } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function AppointmentNotFound(): ReactElement {
  return <StateMessage heading="h1" title="Appointment not found" icon={CalendarCheck}>It may belong to another clinic you work for. <Link className="link" href="/app/appointments">Go to appointments</Link></StateMessage>;
}
