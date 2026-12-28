import { CalendarDays, ChartNoAxesColumn, FileText, KeyRound, MapPin, MonitorSmartphone, ReceiptText, ScrollText, ShieldCheck, Stethoscope, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { Logo, LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";

/** Only features that work today. Move an item here from COMING_NEXT when its phase ships. */
const READY = [
  { icon: CalendarDays, title: "Appointments and waiting room", text: "Book only times that are free, move or cancel visits, and give walk-ins a token." },
  { icon: UsersRound, title: "Patient records", text: "Register patients in seconds, find them by name or phone, and keep history and documents together." },
  { icon: FileText, title: "Visit notes and prescriptions", text: "Write notes that save as you type, sign them, and print the prescription. Signed records can only be corrected, never overwritten." },
  { icon: MonitorSmartphone, title: "Online booking and patient portal", text: "Share a page where patients ask for an appointment. In the portal they see their visits and only the records you share." },
  { icon: ReceiptText, title: "Invoices, payments and receipts", text: "Charge for a visit, take full or part payment, print the receipt, and see who still owes you." },
  { icon: ChartNoAxesColumn, title: "Daily collection report", text: "See what came in each day, by payment method, by staff member and by doctor." },
  { icon: UserPlus, title: "Invite your team", text: "Send each person their own link. Suspend or remove access at any time." },
  { icon: ShieldCheck, title: "Decide who sees what", text: "Start from ready-made roles, write your own, or make an exception for one person." },
  { icon: MapPin, title: "Every branch and specialty", text: "Keep your locations and specialties in one place, and close a branch without losing it." },
  { icon: KeyRound, title: "Two-step sign-in", text: "Add a code from your phone. Idle sessions sign out by themselves after 30 minutes." },
  { icon: ScrollText, title: "A record of changes", text: "Look back at who changed what in your clinic, and when." },
];
const COMING_NEXT = [
  { icon: Stethoscope, title: "Note templates for each specialty" },
];
const STEPS = [
  { title: "Create your account", text: "Use your email and confirm it from the link we send." },
  { title: "Name your clinic", text: "Add your clinic's name, web address, phone and city." },
  { title: "Bring in your team", text: "Choose your specialties, then invite the people you work with." },
];
const HEADING = "max-w-2xl text-3xl font-extrabold tracking-tight text-balance sm:text-5xl";

export function HomeSections(): ReactElement {
  return (
    <div className="mx-auto max-w-6xl space-y-28 px-5 py-28 sm:space-y-40 sm:px-10 sm:py-40">
      <section id="features" className="scroll-mt-24">
        <h2 className={HEADING}>What you can do today</h2>
        <div className="mt-12 grid gap-12 lg:grid-cols-[1.7fr_1fr] lg:gap-16">
          <ul className="divide-y divide-white/15 border-y border-white/15">
            {READY.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-5 py-6">
                <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-mint" />
                <div>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="mt-1 text-base text-white/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="self-start rounded-3xl border border-dashed border-white/30 p-6 sm:p-8">
            <h3 className="text-lg font-bold">Coming next</h3>
            <p className="mt-1 text-base text-white/75">Planned, and not available yet.</p>
            <ul className="mt-6 space-y-4 text-base">
              {COMING_NEXT.map(({ icon: Icon, title }) => <li key={title} className="flex items-center gap-3 text-white/85"><Icon aria-hidden="true" className="size-5 shrink-0 text-white/60" />{title}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section id="start" className="scroll-mt-24">
        <h2 className={HEADING}>Set up in three steps</h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className="border-t-2 border-electric pt-6">
              <p aria-hidden="true" className="font-heading text-5xl font-extrabold text-electric">{index + 1}</p>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1 text-base text-white/75">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col items-center text-center">
        <LogoMark className="size-20" />
        <h2 className={`${HEADING} mt-8`}>Give your clinic one place to work.</h2>
        <HomeActions className="mt-8 justify-center" />
      </section>
    </div>
  );
}

export function HomeActions({ className = "" }: { className?: string }): ReactElement {
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <Button asChild variant="inverse" className="px-6 text-base focus-visible:outline-white"><Link href="/register">Create your clinic</Link></Button>
      <Button asChild variant="glass" className="px-6 text-base focus-visible:outline-white"><Link href="/login">Sign in</Link></Button>
    </div>
  );
}

export function SiteFooter(): ReactElement {
  return (
    <footer className="border-t border-white/15">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-10">
        <Logo tone="light" />
        <p className="text-white/75">Clinic management for independent doctors and private clinics in Pakistan.</p>
      </div>
    </footer>
  );
}
