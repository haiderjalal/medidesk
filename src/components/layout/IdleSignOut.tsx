"use client";

import { AlertDialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { ACTIVITY_PING_MS, IDLE_LIMIT_MS, IDLE_WARNING_MS } from "@/config/session";
import { endSessionAction } from "@/features/authentication/actions/auth.actions";

/** Shared by every tab, so working in one keeps the others signed in. */
const STORAGE_KEY = "medidesk:last-activity";
const CHECK_EVERY_MS = 5_000;
const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

function leave(reason: "idle" | "signed-out"): void {
  // A full page load, so nothing from this session stays in memory.
  window.location.replace(reason === "idle" ? "/login?reason=idle" : "/login");
}

export function IdleSignOut(): ReactElement {
  const [isWarning, setIsWarning] = useState(false);
  const isWarningRef = useRef(false);
  const isLeavingRef = useRef(false);
  const lastActivityRef = useRef(0);
  const lastPingRef = useRef(0);

  const showWarning = useCallback((value: boolean) => {
    isWarningRef.current = value;
    setIsWarning(value);
  }, []);

  const signOut = useCallback(async (reason: "idle" | "signed-out") => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    try {
      await endSessionAction();
    } catch {
      // Offline: leave the page anyway. The server ends the session on the next request.
    }
    leave(reason);
  }, []);

  const recordActivity = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    try {
      localStorage.setItem(STORAGE_KEY, String(now));
    } catch {
      // Storage can be blocked. This tab then keeps its own time.
    }
    if (now - lastPingRef.current < ACTIVITY_PING_MS) return;
    lastPingRef.current = now;
    fetch("/api/session/activity", { method: "POST" })
      .then((response) => {
        if (response.status === 401) leave("idle");
      })
      .catch(() => {
        // Try again on the next input.
        lastPingRef.current = 0;
      });
  }, []);

  useEffect(() => {
    const idleFor = (): number => {
      let shared = 0;
      try {
        shared = Number(localStorage.getItem(STORAGE_KEY)) || 0;
      } catch {
        // See recordActivity.
      }
      return Date.now() - Math.max(shared, lastActivityRef.current);
    };
    const check = (): void => {
      const idle = idleFor();
      if (idle >= IDLE_LIMIT_MS) void signOut("idle");
      else showWarning(idle >= IDLE_LIMIT_MS - IDLE_WARNING_MS);
    };
    const onInput = (): void => {
      // After a laptop wakes, the first input arrives before the next check.
      if (idleFor() >= IDLE_LIMIT_MS) void signOut("idle");
      // Once warned, it takes a deliberate answer: a nudged mouse is not enough.
      else if (!isWarningRef.current) recordActivity();
    };
    recordActivity();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    for (const name of INPUT_EVENTS) window.addEventListener(name, onInput, { passive: true, capture: true });
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      for (const name of INPUT_EVENTS) window.removeEventListener(name, onInput, { capture: true });
    };
  }, [recordActivity, showWarning, signOut]);

  return (
    <AlertDialog.Root open={isWarning}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-20 bg-foreground/60" />
        <AlertDialog.Content
          onEscapeKeyDown={(event) => event.preventDefault()}
          className="fixed top-1/2 left-1/2 z-20 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-6"
        >
          <AlertDialog.Title className="text-base font-semibold">Are you still there?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted">
            You will be signed out within {IDLE_WARNING_MS / 60_000} minutes to protect patient information. Unsaved changes will be lost.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => void signOut("signed-out")}>Sign out</Button>
            <Button
              onClick={() => {
                showWarning(false);
                recordActivity();
              }}
            >
              Stay signed in
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
