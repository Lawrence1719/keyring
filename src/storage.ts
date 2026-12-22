import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

import type { Account } from "./types";

const INDEX_KEY = "acct_index";

function accountKey(id: string): string {
  return `acct_${id}`;
}

async function readIndex(): Promise<string[]> {
  const raw = await SecureStore.getItemAsync(INDEX_KEY);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

async function writeIndex(ids: string[]): Promise<void> {
  await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(ids));
}

export async function listAccounts(): Promise<Account[]> {
  const ids = await readIndex();
  const accounts: Account[] = [];
  for (const id of ids) {
    const raw = await SecureStore.getItemAsync(accountKey(id));
    if (raw) accounts.push(JSON.parse(raw) as Account);
  }
  return accounts;
}

export async function getAccount(id: string): Promise<Account | null> {
  const raw = await SecureStore.getItemAsync(accountKey(id));
  return raw ? (JSON.parse(raw) as Account) : null;
}

export async function addAccount(
  data: Omit<Account, "id" | "createdAt">,
): Promise<Account> {
  const existing = await listAccounts();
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
  await SecureStore.deleteItemAsync(accountKey(id));
  await writeIndex((await readIndex()).filter((existing) => existing !== id));
}

export async function reorder(ids: string[]): Promise<void> {
  await writeIndex(ids);
}