"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactElement } from "react";

import { TextField } from "@/components/ui/field";

export function PasswordField(props: Omit<ComponentProps<typeof TextField>, "type" | "adornment">): ReactElement {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;
  return (
    <TextField
      {...props}
      type={isVisible ? "text" : "password"}
      adornment={
        <button
          type="button"
          aria-pressed={isVisible}
          aria-label="Show what I typed"
          onClick={() => setIsVisible(!isVisible)}
          className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground"
        >
          <Icon aria-hidden="true" size={18} />
        </button>
      }
    />
  );
}
