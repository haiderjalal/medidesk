"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { DraftSaver, type SaveState } from "@/lib/draftSaver";
import type { ActionResult } from "@/types/action";

interface UseDraftOptions<T, R> {
  value: T;
  revision: number;
  save: (value: T, revision: number) => Promise<ActionResult<R>>;
  onSaved?: (result: R) => void;
}

interface Draft<T, R extends { revision: number }> {
  value: T;
  update: (value: T) => void;
  saver: DraftSaver<T, R>;
  state: SaveState;
}

/** A form that saves itself. Options are read once, when the form appears. */
export function useDraft<T, R extends { revision: number }>(options: UseDraftOptions<T, R>): Draft<T, R> {
  const router = useRouter();
  const [value, setValue] = useState(options.value);
  const [saver] = useState(() => new DraftSaver<T, R>(options));
  const state = useSyncExternalStore(saver.subscribe, saver.getState, saver.getState);
  const isUnsaved = state.status !== "saved";

  useEffect(() => {
    if (!isUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isUnsaved]);

  // Leaving by a link: save what is left, then drop remembered pages, or Back would show the old text.
  useEffect(() => () => {
    if (saver.hasChanged) void saver.flush().then(() => router.refresh());
  }, [saver, router]);

  const update = (next: T) => {
    setValue(next);
    saver.change(next);
  };
  return { value, update, saver, state };
}
