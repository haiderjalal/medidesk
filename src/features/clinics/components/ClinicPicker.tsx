"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { Notice } from "@/components/shared/Notice";
import { selectClinicAction } from "@/features/clinics/actions/clinic.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface ClinicPickerProps {
  clinics: { id: string; name: string; roleName: string }[];
}

export function ClinicPicker({ clinics }: ClinicPickerProps): ReactElement {
  const router = useRouter();
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ul className="space-y-2">
        {clinics.map((clinic) => (
          <li key={clinic.id}>
            <button
              type="button"
              disabled={isPending}
              onClick={() => run(() => selectClinicAction({ clinicId: clinic.id }), () => router.push("/app/dashboard"))}
              className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-control/60 p-3 text-start transition duration-200 hover:-translate-y-0.5 hover:border-secondary hover:shadow-lift disabled:opacity-60"
            >
              <Avatar name={clinic.name} className="rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{clinic.name}</span>
                <span className="text-xs text-muted">{clinic.roleName}</span>
              </span>
              <ArrowRight aria-hidden="true" size={18} className="text-secondary transition-transform group-hover:translate-x-1" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
