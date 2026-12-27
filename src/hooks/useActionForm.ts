"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { BaseSyntheticEvent } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";

import type { ActionResult } from "@/types/action";

interface Options<Values extends FieldValues, T> {
  /** The same schema the server action validates with. */
  schema: z.ZodType<Values, Values>;
  defaultValues: DefaultValues<Values>;
  action: (values: Values) => Promise<ActionResult<T>>;
  onSuccess?: (data: T) => void;
}

interface ActionForm<Values extends FieldValues> {
  form: UseFormReturn<Values, unknown, Values>;
  submit: (event?: BaseSyntheticEvent) => Promise<void>;
  isPending: boolean;
  formError: string | undefined;
}

/** React Hook Form for instant feedback; the server's answer is shown in the same fields. */
export function useActionForm<Values extends FieldValues, T>(options: Options<Values, T>): ActionForm<Values> {
  const form = useForm<Values, unknown, Values>({
    resolver: zodResolver(options.schema),
    defaultValues: options.defaultValues,
  });
  const submit = form.handleSubmit(async (values) => {
    let result: ActionResult<T>;
    try {
      result = await options.action(values);
    } catch {
      form.setError("root", { message: "Could not reach the server. Check your connection and try again." });
      return;
    }
    if (result.success) {
      options.onSuccess?.(result.data);
      return;
    }
    form.setError("root", { message: result.message });
    for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
      form.setError(name as Path<Values>, { message: messages[0] });
    }
  });
  return { form, submit, isPending: form.formState.isSubmitting, formError: form.formState.errors.root?.message };
}
