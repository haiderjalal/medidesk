"use client";

import { useState } from "react";

import { needsReference, type PaymentMethod } from "@/features/billing/labels";
import { formatMoney, parseMoney, toMoneyInput } from "@/lib/money";

export interface MoneyLimit {
  /** The invoice. */
  id: string;
  number: string;
  /** The most that can be entered. */
  limitMinor: number;
}

interface MoneyRow extends MoneyLimit {
  text: string;
  error?: string;
}

export interface MoneyEntry {
  /** Stays the same while the form is open, so sending it again after a lost answer records it once. */
  id: string;
  rows: MoneyRow[];
  method: PaymentMethod;
  reference: string;
  totalMinor: number;
  allocations: { invoiceId: string; amountMinor: number }[];
  isReady: boolean;
  setAmount: (id: string, text: string) => void;
  setMethod: (method: PaymentMethod) => void;
  setReference: (reference: string) => void;
}

function checkAmount(text: string, limitMinor: number): { amountMinor: number; error?: string } {
  if (text.trim() === "") return { amountMinor: 0 };
  const amountMinor = parseMoney(text);
  if (amountMinor === null) return { amountMinor: 0, error: "Enter an amount, for example 1500." };
  return { amountMinor, ...(amountMinor > limitMinor ? { error: `Enter ${formatMoney(limitMinor)} or less.` } : {}) };
}

export function useMoneyEntry(limits: MoneyLimit[], startingMethod: PaymentMethod = "cash"): MoneyEntry {
  const [id] = useState(() => crypto.randomUUID());
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(limits.map((limit) => [limit.id, toMoneyInput(limit.limitMinor)])));
  const [method, setMethod] = useState(startingMethod);
  const [reference, setReference] = useState("");
  const checked = limits.map((limit) => {
    const text = texts[limit.id] ?? "";
    return { ...limit, text, ...checkAmount(text, limit.limitMinor) };
  });
  const allocations = checked.filter(({ amountMinor }) => amountMinor > 0).map((row) => ({ invoiceId: row.id, amountMinor: row.amountMinor }));
  return {
    id, method, reference: method === "cash" ? "" : reference, allocations, setMethod, setReference,
    rows: checked,
    totalMinor: allocations.reduce((sum, { amountMinor }) => sum + amountMinor, 0),
    isReady: allocations.length > 0 && checked.every(({ error }) => !error) && (!needsReference(method) || reference.trim() !== ""),
    setAmount: (invoice, text) => setTexts((current) => ({ ...current, [invoice]: text })),
  };
}
