"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/field";
import { savePublicPageAction } from "@/features/onlineBooking/actions/onlineBooking.actions";
import { publicPageSchema, type PublicPageInput } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface PublicPageFormProps {
  values: PublicPageInput;
  doctors: { id: string; name: string }[];
  isDisabled: boolean;
}

export function PublicPageForm({ values, doctors, isDisabled }: PublicPageFormProps): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({ schema: publicPageSchema, defaultValues: values, action: savePublicPageAction, onSuccess: () => setIsSaved(true) });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate>
      <fieldset disabled={isDisabled} className="space-y-5">
        <CheckboxField label="Show our page to everyone" hint="Your clinic's name, phone, email, address, and the doctors and services chosen below. Search engines can find it. Fees are not shown." {...form.register("isPublic")} />
        <CheckboxField label="Take booking requests online" hint="On the public page and in the patient portal. A request holds its time until your staff confirm or decline it." {...form.register("onlineBooking")} />
        <fieldset className="space-y-2.5">
          <legend className="mb-2 font-semibold">Doctors to show</legend>
          {doctors.length === 0 ? <p className="text-muted">No active doctors yet.</p> : doctors.map(({ id, name }) => <CheckboxField key={id} label={name} value={id} {...form.register("doctorIds")} />)}
          {errors.doctorIds ? <p role="alert" className="text-danger-text">{errors.doctorIds.message}</p> : null}
        </fieldset>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        {isSaved && !formError ? <Notice tone="success">Saved.</Notice> : null}
        <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save changes"}</Button>
      </fieldset>
    </form>
  );
}
