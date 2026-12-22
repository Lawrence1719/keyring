import * as SecureStore from "expo-secure-store";

import {
  addAccount,
  deleteAccount,
  getAccount,
  listAccounts,
  reorder,
  updateAccount,
} from "../src/storage";
import type { Account } from "../src/types";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __clear: () => store.clear(),
  };
});

jest.mock("expo-crypto", () => {
  let counter = 0;
  return { randomUUID: jest.fn(() => `uuid-${++counter}`) };
});

const mockStore = SecureStore as unknown as { __clear: () => void };

const data: Omit<Account, "id" | "createdAt"> = {
  issuer: "GitHub",
  label: "rence@example.com",
  secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  algorithm: "SHA1",
  digits: 6,
  period: 30,
};

beforeEach(() => {
  mockStore.__clear();
});

describe("storage", () => {
  test("add, get and list round-trip", async () => {
    const account = await addAccount(data);
    expect(account.id).toBeTruthy();
    expect(account.createdAt).toBeGreaterThan(0);
    expect(await getAccount(account.id)).toEqual(account);
    expect(await listAccounts()).toEqual([account]);
  });

  test("refuses duplicates with the same issuer, label and secret", async () => {
    await addAccount(data);
    await expect(addAccount(data)).rejects.toThrow(/already/);
    expect(await listAccounts()).toHaveLength(1);
  });

  test("allows same secret with a different label", async () => {
    await addAccount(data);
    await addAccount({ ...data, label: "other@example.com" });
    expect(await listAccounts()).toHaveLength(2);
  });

  test("skips index entries whose account key is missing", async () => {
    const account = await addAccount(data);
    await SecureStore.setItemAsync(
      "acct_index",
      JSON.stringify(["ghost-id", account.id]),
    );
    expect(await listAccounts()).toEqual([account]);
  });

  test("update persists changes", async () => {
    const account = await addAccount(data);
    await updateAccount({ ...account, label: "new@example.com" });
    expect((await getAccount(account.id))?.label).toBe("new@example.com");
  });

  test("delete removes the account and its index entry", async () => {
    const first = await addAccount(data);
    const second = await addAccount({ ...data, label: "second" });
    await deleteAccount(first.id);
    expect(await getAccount(first.id)).toBeNull();
    expect(await listAccounts()).toEqual([second]);
  });

  test("reorder persists display order", async () => {
    const first = await addAccount(data);
    const second = await addAccount({ ...data, label: "second" });
    await reorder([second.id, first.id]);
    expect((await listAccounts()).map((a) => a.id)).toEqual([second.id, first.id]);
  });
});