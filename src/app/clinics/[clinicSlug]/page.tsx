import { CalendarPlus, Hospital, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Logo } from "@/components/brand/Logo";
import { Card } from "@/components/ui/card";
import { OnlineBookingForm } from "@/features/onlineBooking/components/OnlineBookingForm";
import { getPublicClinic, type PublicClinic } from "@/features/onlineBooking/repositories/publicClinic.repository";
import { clinicSlugSchema } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { getToday } from "@/lib/dates/format";
import { getEnv } from "@/lib/env";

type ClinicPageProps = { params: Promise<{ clinicSlug: string }> };

async function findClinic(params: ClinicPageProps["params"]): Promise<PublicClinic | null> {
  const slug = clinicSlugSchema.safeParse((await params).clinicSlug);
  return slug.success ? getPublicClinic(slug.data) : null;
}

export async function generateMetadata({ params }: ClinicPageProps): Promise<Metadata> {
  const clinic = await findClinic(params);
  if (!clinic) return { title: "Clinic not found", robots: { index: false } };
  const description = `Doctors, services and contact details of ${clinic.name}${clinic.address ? `, ${clinic.address}` : ""}.`;
  const url = `/clinics/${clinic.slug}`;
  return {
    metadataBase: new URL(getEnv().SITE_URL), title: { absolute: clinic.name }, description, alternates: { canonical: url }, robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "MediDesk", title: clinic.name, description, url }, twitter: { card: "summary", title: clinic.name, description },
  };
}

export default async function PublicClinicPage({ params }: ClinicPageProps): Promise<ReactElement> {
  const clinic = await findClinic(params);
  if (!clinic) notFound();
  const bookable = clinic.doctors.filter(({ services }) => services.length > 0);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <header className="rounded-3xl bg-brand p-6 text-white sm:p-10">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance break-words sm:text-4xl">{clinic.name}</h1>
        {clinic.address ? <p className="mt-2 text-white/85">{clinic.address}</p> : null}
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
          {clinic.phone ? <a className="underline underline-offset-4 focus-visible:outline-white" href={`tel:${clinic.phone.replace(/[^+\d]/g, "")}`}>{clinic.phone}</a> : null}
          {clinic.email ? <a className="break-all underline underline-offset-4 focus-visible:outline-white" href={`mailto:${clinic.email}`}>{clinic.email}</a> : null}
        </p>
      </header>
      <main className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.6fr_1fr]">
        {clinic.accepts_booking && bookable.length > 0 ? (
          <Card title="Request an appointment" description="The clinic confirms every request. Please do not use this in an emergency: call 1122." icon={CalendarPlus} accent="var(--color-electric)">
            <OnlineBookingForm bookedBy={{ clinicSlug: clinic.slug }} doctors={bookable} timezone={clinic.timezone} today={getToday(clinic.timezone)} />
          </Card>
        ) : (
          <Card title="Appointments" icon={Hospital}><p>To make an appointment, please {clinic.phone ? `call ${clinic.phone}` : "contact the clinic"}.</p></Card>
        )}
        <Card title="Doctors" icon={Stethoscope} accent="var(--color-teal)">
          <ul className="divide-y divide-line">
            {clinic.doctors.map((doctor) => (
              <li key={doctor.id} className="py-3 first:pt-0 last:pb-0">
                <h3 className="font-bold break-words">{doctor.name}</h3>
                <p className="break-words text-muted">{[doctor.specialty, doctor.qualifications].filter(Boolean).join(", ")}</p>
                <p className="mt-1 text-xs break-words text-muted">{doctor.services.map(({ name }) => name).join(", ")}</p>
              </li>
            ))}
          </ul>
        </Card>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-3 text-muted">
        <Link href="/" aria-label="MediDesk home"><Logo /></Link>
        <p>Your name and number are used only to arrange this appointment.</p>
      </footer>
    </div>
  );
}
