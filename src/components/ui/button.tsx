import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactElement } from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-hover",
        outline: "border border-control bg-surface text-foreground hover:bg-background",
        ghost: "text-foreground hover:bg-line/50",
        danger: "bg-danger-text text-white hover:bg-danger-text/90",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, asChild, type = "button", ...props }: ButtonProps): ReactElement {
  if (asChild) return <Slot.Root className={cn(buttonVariants({ variant }), className)} {...props} />;
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
