"use client";

import { useSyncExternalStore } from "react";
import type { Address, Hex } from "viem";

// Kept on this device only: receipts for what was sent from here, and names given to addresses.

export type Receipt = { hash: Hex; what: string; loan?: number; decided?: boolean; at: number };
type Notes = { receipts: Receipt[]; names: Record<string, string> };

const KEY = "loadline.notes.v1";
const EMPTY: Notes = { receipts: [], names: {} };
let notes: Notes | undefined;
const listeners = new Set<() => void>();

function read(): Notes {
  if (notes) return notes;
  try {
    notes = { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Notes>) };
  } catch {
    notes = EMPTY;
  }
  return notes;
}
function write(next: Notes) {
  notes = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is a convenience here. The chain keeps the real record.
  }
  listeners.forEach((l) => l());
}

export const addReceipt = (receipt: Receipt) => write({ ...read(), receipts: [receipt, ...read().receipts].slice(0, 200) });
export const nameAddress = (address: Address, name: string) =>
  write({ ...read(), names: { ...read().names, [address.toLowerCase()]: name.trim().slice(0, 40) } });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useNotes = () => useSyncExternalStore(subscribe, read, () => EMPTY);
