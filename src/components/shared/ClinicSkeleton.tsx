"use client";

import { usePathname } from "next/navigation";
import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

const Bone = ({ className }: { className: string }): ReactElement => <div className={cn("rounded-lg bg-line", className)} />;
const Panel = ({ children }: { children: ReactNode }): ReactElement => <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">{children}</div>;
const repeat = (count: number, render: (key: number) => ReactNode): ReactNode[] => Array.from({ length: count }, (_, key) => render(key));

function Loading({ children }: { children: ReactNode }): ReactElement {
  return <div role="status" className="animate-pulse space-y-6"><span className="sr-only">Loading</span>{children}</div>;
}

const Title = (): ReactElement => (
  <div className="flex items-center gap-4"><Bone className="size-12 shrink-0 rounded-2xl" /><div className="space-y-2"><Bone className="h-7 w-44" /><Bone className="h-4 w-56" /></div></div>
);
const Rows = ({ count }: { count: number }): ReactElement => (
  <div className="divide-y divide-line">{repeat(count, (key) => <div key={key} className="flex h-16 items-center gap-4"><Bone className="h-4 w-20 shrink-0" /><Bone className="h-4 max-w-60 flex-1" /></div>)}</div>
);
const ListPanel = ({ rows }: { rows: number }): ReactElement => <Panel><div className="mb-3 flex items-center gap-3.5"><Bone className="size-11 rounded-xl" /><Bone className="h-5 w-36" /></div><Rows count={rows} /></Panel>;
const FormPanel = ({ fields }: { fields: number }): ReactElement => (
  <Panel><div className="grid gap-4 sm:grid-cols-2">{repeat(fields, (key) => <div key={key} className="space-y-2"><Bone className="h-4 w-24" /><Bone className="h-11" /></div>)}</div></Panel>
);
const Columns = ({ children }: { children: ReactNode }): ReactElement => <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">{children}</div>;
const Buttons = (): ReactElement => <div className="flex flex-wrap gap-2">{repeat(3, (key) => <Bone key={key} className="h-11 w-28 rounded-xl" />)}</div>;

function Dashboard(): ReactElement {
  return (
    <>
      <Bone className="h-44 rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6">{repeat(6, (key) => <Bone key={key} className="h-36 rounded-2xl" />)}</div>
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.5fr_1fr]"><ListPanel rows={5} /><ListPanel rows={3} /></div>
    </>
  );
}

function chooseShape(path: string): ReactElement {
  const [section, item] = path.replace(/^\/app\/?/, "").split("/");
  if (section === "dashboard" || !section) return <Dashboard />;
  if (section === "calendar") return <><Title /><Buttons /><Buttons /><Bone className="h-[36rem] rounded-2xl" /></>;
  if (section === "patients" && item && item !== "new") return <><Bone className="h-5 w-24" /><Title /><Bone className="h-11 rounded-none" /><Columns><ListPanel rows={3} /><ListPanel rows={3} /></Columns></>;
  if (item === "new" || section === "settings" && !item) return <><Title /><FormPanel fields={6} /></>;
  if (section === "consultations" && item || section === "prescriptions") return <><Title /><div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.7fr_1fr]"><FormPanel fields={8} /><ListPanel rows={3} /></div></>;
  if (section === "consultations") return <><Title /><Buttons /><Panel><Rows count={8} /></Panel></>;
  if (section === "appointments" && item) return <><Title /><Columns><ListPanel rows={3} /><ListPanel rows={3} /></Columns></>;
  if (section === "appointments") return <><Title /><Buttons /><Panel><Rows count={8} /></Panel></>;
  if (section === "waiting-room") return <><Title /><ListPanel rows={1} /><Columns><ListPanel rows={3} /><ListPanel rows={3} /></Columns></>;
  if (section === "patients") return <><Title /><Panel><div className="mb-4 flex gap-3"><Bone className="h-11 flex-1" /><Bone className="h-11 w-28" /></div><Rows count={10} /></Panel></>;
  return <><Title /><ListPanel rows={3} /><ListPanel rows={3} /></>;
}

/** Has the outline of the page being opened, so that little moves when it arrives. */
export function ClinicSkeleton(): ReactElement {
  return <Loading>{chooseShape(usePathname())}</Loading>;
}

/** Below the patient's name and tabs, which are already on screen. */
export function PatientTabSkeleton(): ReactElement {
  const tab = usePathname().split("/")[4];
  if (tab === "edit") return <Loading><FormPanel fields={6} /></Loading>;
  return <Loading>{tab ? <ListPanel rows={6} /> : <Columns><ListPanel rows={3} /><ListPanel rows={3} /></Columns>}</Loading>;
}
