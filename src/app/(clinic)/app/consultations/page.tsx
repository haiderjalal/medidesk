import { ClipboardPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CONSULTATION_STATUS } from "@/features/consultations/note";
import { listConsultations } from "@/features/consultations/repositories/consultation.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { firstValue, parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Consultations" };

const PAGE_SIZE = 20;
const BASE = "/app/consultations";

export default async function ConsultationsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [user, clinic, query] = await Promise.all([requirePageUser(), requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("consultations.read")) return <NoAccess />;
  const page = parsePage(query.page);
  const show = firstValue(query.show);
  // Doctors start with what still needs their signature.
  const view = clinic.isDoctor && show !== "all" ? (show === "mine" ? "mine" : "unsigned") : "all";
  const [{ items, total }, names] = await Promise.all([
    listConsultations(clinic.id, { doctorId: view === "all" ? undefined : user.id, unsignedOnly: view === "unsigned" }, { page, pageSize: PAGE_SIZE }),
    getPeopleNames(clinic.id),
  ]);
  const views = [{ key: "unsigned", label: "Waiting for my signature" }, { key: "mine", label: "All of mine" }, { key: "all", label: "Whole clinic" }] as const;
  return (
    <>
      <PageHeader icon={ClipboardPen} title="Consultations" description="Start one from the waiting room, an appointment or a patient." />
      {clinic.isDoctor ? (
        <nav aria-label="Show" className="flex flex-wrap gap-2">
          {views.map(({ key, label }) => <Button key={key} asChild variant={view === key ? "primary" : "outline"}><Link href={`${BASE}?show=${key}`} aria-current={view === key ? "page" : undefined}>{label}</Link></Button>)}
        </nav>
      ) : null}
      {items.length === 0 ? <StateMessage icon={ClipboardPen} title={view === "unsigned" ? "Nothing is waiting for your signature" : "No consultations here yet"} /> : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link className="link font-semibold break-words" href={`${BASE}/${item.id}`}>{item.patients?.full_name ?? "Patient"}</Link>
                  <p className="text-xs text-muted">{[item.patients?.patient_number, formatDateTime(item.started_at, clinic.timezone), names.get(item.doctor_id) ?? "Former doctor"].filter(Boolean).join(" · ")}</p>
                </div>
                <StatusBadge {...CONSULTATION_STATUS[item.status]} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath={BASE} params={{ show: view }} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
