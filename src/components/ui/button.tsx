import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactElement } from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white shadow-card hover:shadow-lift hover:brightness-110",
        outline: "border border-control/60 bg-surface text-foreground hover:border-secondary hover:bg-[#f2f8ff]",
        ghost: "text-foreground hover:bg-primary/5",
        danger: "bg-danger-text text-white hover:bg-danger-text/90",
        /** For use on dark gradients. */
        inverse: "bg-white text-primary shadow-card hover:bg-mint",
        glass: "bg-white/15 text-white ring-1 ring-white/40 hover:bg-white/25",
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
