import * as SecureStore from "expo-secure-store";

import { setLockedState } from "../src/lock";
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
  setLockedState(false);
});

describe("storage", () => {
  test("add, get and list round-trip", async () => {
    const account = await addAccount(data);
    expect(account.id).toBeTruthy();
    expect(account.createdAt).toBeGreaterThan(0);
    expect(await getAccount(account.id)).toEqual(account);
    expect(await listAccounts()).toEqual({ accounts: [account], unreadable: 0 });
  });

  test("refuses duplicates with the same issuer, label and secret", async () => {
    await addAccount(data);
    await expect(addAccount(data)).rejects.toThrow(/already/);
    expect((await listAccounts()).accounts).toHaveLength(1);
  });

  test("allows same secret with a different label", async () => {
    await addAccount(data);
    await addAccount({ ...data, label: "other@example.com" });
    expect((await listAccounts()).accounts).toHaveLength(2);
  });

  test("skips index entries whose account key is missing", async () => {
    const account = await addAccount(data);
    await SecureStore.setItemAsync(
      "acct_index",
      JSON.stringify(["ghost-id", account.id]),
    );
    expect(await listAccounts()).toEqual({ accounts: [account], unreadable: 0 });
  });

  test("keeps healthy accounts when one entry is corrupt, without rewriting it", async () => {
    const healthy = await addAccount(data);
    await SecureStore.setItemAsync("acct_corrupt", "{not valid json");
    await SecureStore.setItemAsync(
      "acct_index",
      JSON.stringify([healthy.id, "corrupt"]),
    );
    expect(await listAccounts()).toEqual({ accounts: [healthy], unreadable: 1 });
    expect(await SecureStore.getItemAsync("acct_corrupt")).toBe("{not valid json");
    expect(await SecureStore.getItemAsync("acct_index")).toBe(
      JSON.stringify([healthy.id, "corrupt"]),
    );
  });

  test("a corrupt index fails with a readable error instead of crashing", async () => {
    await SecureStore.setItemAsync("acct_index", "not json");
    await expect(listAccounts()).rejects.toThrow(/read your account list/);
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
    expect((await listAccounts()).accounts).toEqual([second]);
  });

  test("reorder persists display order", async () => {
    const first = await addAccount(data);
    const second = await addAccount({ ...data, label: "second" });
    await reorder([second.id, first.id]);
    expect((await listAccounts()).accounts.map((a) => a.id)).toEqual([
      second.id,
      first.id,
    ]);
  });
});

describe("storage — corrupt entry shapes", () => {
  async function seedRaw(id: string, raw: string) {
    await SecureStore.setItemAsync(`acct_${id}`, raw);
    await SecureStore.setItemAsync("acct_index", JSON.stringify([id]));
  }

  test.each([
    ["null", "null"],
    ["empty object", "{}"],
    ["missing secret", JSON.stringify({ ...data, id: "x", createdAt: 1, secret: undefined })],
    ["wrong algorithm", JSON.stringify({ ...data, id: "x", createdAt: 1, algorithm: "MD5" })],
    ["wrong digits", JSON.stringify({ ...data, id: "x", createdAt: 1, digits: 5 })],
    ["bad period", JSON.stringify({ ...data, id: "x", createdAt: 1, period: 0 })],
  ])("counts %s as unreadable and leaves it untouched", async (_name, raw) => {
    await seedRaw("bad", raw);
    expect(await listAccounts()).toEqual({ accounts: [], unreadable: 1 });
    expect(await SecureStore.getItemAsync("acct_bad")).toBe(raw);
    expect(await SecureStore.getItemAsync("acct_index")).toBe(JSON.stringify(["bad"]));
  });

  test("all entries unreadable gives an empty list with the full count", async () => {
    await SecureStore.setItemAsync("acct_a", "null");
    await SecureStore.setItemAsync("acct_b", "{}");
    await SecureStore.setItemAsync("acct_c", "{not json");
    await SecureStore.setItemAsync("acct_index", JSON.stringify(["a", "b", "c"]));
    expect(await listAccounts()).toEqual({ accounts: [], unreadable: 3 });
  });

  test("healthy accounts survive alongside wrong-shape entries", async () => {
    const healthy = await addAccount(data);
    await SecureStore.setItemAsync("acct_bad", "{}");
    await SecureStore.setItemAsync(
      "acct_index",
      JSON.stringify([healthy.id, "bad"]),
    );
    expect(await listAccounts()).toEqual({ accounts: [healthy], unreadable: 1 });
  });

  test("getAccount returns null for corrupt data instead of throwing", async () => {
    await seedRaw("bad", "{not json");
    expect(await getAccount("bad")).toBeNull();
    await seedRaw("bad", "null");
    expect(await getAccount("bad")).toBeNull();
    await seedRaw("bad", JSON.stringify({ ...data, id: "bad", createdAt: 1, secret: undefined }));
    expect(await getAccount("bad")).toBeNull();
    expect(await getAccount("missing")).toBeNull();
  });
});

describe("storage — manage accounts", () => {
  test("rename keeps id, secret, algorithm, digits, period and createdAt", async () => {
    const account = await addAccount(data);
    await updateAccount({ ...account, issuer: "GitLab", label: "renamed@example.com" });
    expect(await getAccount(account.id)).toEqual({
      ...account,
      issuer: "GitLab",
      label: "renamed@example.com",
    });
  });

  test("delete removes only that account", async () => {
    const first = await addAccount(data);
    const second = await addAccount({ ...data, label: "second" });
    const third = await addAccount({ ...data, label: "third" });
    await deleteAccount(second.id);
    expect(await getAccount(second.id)).toBeNull();
    expect(await getAccount(first.id)).toEqual(first);
    expect(await getAccount(third.id)).toEqual(third);
    expect((await listAccounts()).accounts.map((a) => a.id)).toEqual([
      first.id,
      third.id,
    ]);
  });

  test("reorder saves the full order", async () => {
    const a = await addAccount(data);
    const b = await addAccount({ ...data, label: "b" });
    const c = await addAccount({ ...data, label: "c" });
    await reorder([c.id, a.id, b.id]);
    expect((await listAccounts()).accounts.map((x) => x.id)).toEqual([
      c.id,
      a.id,
      b.id,
    ]);
  });

  test("reorder keeps unreadable ids the UI didn't pass", async () => {
    const healthy = await addAccount(data);
    await SecureStore.setItemAsync("acct_corrupt", "{not json");
    await SecureStore.setItemAsync(
      "acct_index",
      JSON.stringify([healthy.id, "corrupt"]),
    );
    await reorder([healthy.id]);
    expect(await SecureStore.getItemAsync("acct_index")).toBe(
      JSON.stringify([healthy.id, "corrupt"]),
    );
    expect(await listAccounts()).toEqual({ accounts: [healthy], unreadable: 1 });
    expect(await SecureStore.getItemAsync("acct_corrupt")).toBe("{not json");
  });

  test("reorder keeps readable ids missing from the input at the end", async () => {
    const a = await addAccount(data);
    const b = await addAccount({ ...data, label: "b" });
    await reorder([b.id]);
    expect((await listAccounts()).accounts.map((x) => x.id)).toEqual([b.id, a.id]);
  });

  test("reorder ignores unknown ids", async () => {
    const a = await addAccount(data);
    await reorder([a.id, "ghost"]);
    expect(await SecureStore.getItemAsync("acct_index")).toBe(JSON.stringify([a.id]));
  });

  test("reorder removes duplicate ids", async () => {
    const a = await addAccount(data);
    const b = await addAccount({ ...data, label: "b" });
    await reorder([b.id, a.id, b.id]);
    expect((await listAccounts()).accounts.map((x) => x.id)).toEqual([b.id, a.id]);
  });
});