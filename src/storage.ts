import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

import { isLocked } from "./lock";
import type { Account } from "./types";

const INDEX_KEY = "acct_index";

function accountKey(id: string): string {
  return `acct_${id}`;
}

async function readIndex(): Promise<string[]> {
  const raw = await SecureStore.getItemAsync(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
      return parsed;
    }
  } catch {
    // fall through to the error below
  }
  throw new Error("Couldn't read your account list.");
}

async function writeIndex(ids: string[]): Promise<void> {
  await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(ids));
}

export function isAccount(value: unknown): value is Account {
  if (typeof value !== "object" || value === null) return false;
  const a = value as Record<string, unknown>;
  return (
    typeof a.id === "string" &&
    typeof a.issuer === "string" &&
    typeof a.label === "string" &&
    typeof a.secret === "string" &&
    a.secret.length > 0 &&
    (a.algorithm === "SHA1" || a.algorithm === "SHA256" || a.algorithm === "SHA512") &&
    (a.digits === 6 || a.digits === 7 || a.digits === 8) &&
    typeof a.period === "number" &&
    Number.isInteger(a.period) &&
    a.period > 0 &&
    typeof a.createdAt === "number"
  );
}

export type AccountList = { accounts: Account[]; unreadable: number };

export async function listAccounts(): Promise<AccountList> {
  const ids = await readIndex();
  const accounts: Account[] = [];
  let unreadable = 0;
  for (const id of ids) {
    const raw = await SecureStore.getItemAsync(accountKey(id));
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isAccount(parsed)) {
        accounts.push(parsed);
      } else {
        unreadable += 1;
      }
    } catch {
      // Leave the corrupt entry untouched; surface the count to the UI.
      unreadable += 1;
    }
  }
  return { accounts, unreadable };
}

export async function getAccount(id: string): Promise<Account | null> {
  const raw = await SecureStore.getItemAsync(accountKey(id));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAccount(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function addAccount(
  data: Omit<Account, "id" | "createdAt">,
): Promise<Account> {
  const existing = (await listAccounts()).accounts;
  const isDuplicate = existing.some(
    (a) =>
      a.issuer === data.issuer && a.label === data.label && a.secret === data.secret,
  );
  if (isDuplicate) {
    throw new Error("This account is already in Keyring.");
  }
  const account: Account = { ...data, id: randomUUID(), createdAt: Date.now() };
  await SecureStore.setItemAsync(accountKey(account.id), JSON.stringify(account));
  await writeIndex([...(await readIndex()), account.id]);
  return account;
}

export async function updateAccount(account: Account): Promise<void> {
  await SecureStore.setItemAsync(accountKey(account.id), JSON.stringify(account));
}

export async function deleteAccount(id: string): Promise<void> {
  // A delete alert can outlive the lock engaging; refuse while locked.
  if (isLocked()) return;
  await SecureStore.deleteItemAsync(accountKey(id));
  await writeIndex((await readIndex()).filter((existing) => existing !== id));
}

export async function reorder(ids: string[]): Promise<void> {
  const stored = await readIndex();
  const known = new Set(stored);
  const placed = new Set<string>();
  const next: string[] = [];
  for (const id of ids) {
    if (!known.has(id) || placed.has(id)) continue;
    placed.add(id);
    next.push(id);
  }
  // Keep every stored id the caller didn't mention (e.g. unreadable entries).
  for (const id of stored) {
    if (!placed.has(id)) next.push(id);
  }
  await writeIndex(next);
}
