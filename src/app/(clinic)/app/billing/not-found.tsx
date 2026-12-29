import { ReceiptText } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StateMessage } from "@/components/shared/StateMessage";

export default function BillingNotFound(): ReactElement {
  return <StateMessage heading="h1" title="Invoice or payment not found" icon={ReceiptText}>It may belong to another clinic you work for. <Link className="link" href="/app/billing/invoices">Go to invoices</Link></StateMessage>;
}
