"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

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
              className="w-full cursor-pointer rounded-lg border border-control px-4 py-3 text-start hover:bg-background disabled:opacity-60"
            >
              <span className="block font-medium">{clinic.name}</span>
              <span className="text-xs text-muted">{clinic.roleName}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
