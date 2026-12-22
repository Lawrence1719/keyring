import * as SecureStore from "expo-secure-store";

import {
  MAX_BACKUP_BYTES,
  backupFileName,
  fromBase64,
  mergeImportedAccounts,
  openBackup,
  parseBackupFile,
  sealAccounts,
  toBase64,
  type BackupEnvelope,
} from "../src/backup";
import { setLockedState } from "../src/lock";
import { addAccount, listAccounts } from "../src/storage";
import type { Account } from "../src/types";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  let accountWrites = 0;
  let failAccountWrite = 0;
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      if (key.startsWith("acct_") && key !== "acct_index") {
        accountWrites += 1;
        if (accountWrites === failAccountWrite) {
          failAccountWrite = 0;
          throw new Error("simulated disk failure");
        }
      }
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __clear: () => store.clear(),
    __failAccountWriteAfter: (n: number) => {
      accountWrites = 0;
      failAccountWrite = n;
    },
  };
});

jest.mock("expo-crypto", () => {
  let counter = 0;
  return {
    randomUUID: jest.fn(() => `uuid-${++counter}`),
    getRandomBytes: jest.fn((count: number) =>
      Uint8Array.from({ length: count }, (_, i) => (i * 7 + 1) & 255),
    ),
  };
});

const mockStore = SecureStore as unknown as {
  __clear: () => void;
  __failAccountWriteAfter: (n: number) => void;
};

// Small N for tests only; parseBackupFile refuses anything but N=131072.
const TEST_KDF = { N: 1024, r: 8, p: 1 };
const PASS = "test-passphrase-123";

const account: Account = {
  id: "file-id-1",
  issuer: "GitHub",
  label: "rence@example.com",
  secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  algorithm: "SHA1",
  digits: 6,
  period: 30,
  createdAt: 1_700_000_000_000,
};

function envelopeOf(text: string): BackupEnvelope {
  return JSON.parse(text) as BackupEnvelope;
}

beforeEach(() => {
  mockStore.__clear();
  setLockedState(false);
});

describe("base64", () => {
  test.each([0, 1, 2, 3, 4, 5, 16, 24, 33])("round-trips %i bytes", (n) => {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37) & 255);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  test.each(["a", "abcde", "ab=d", "!!!!"])("rejects %s", (text) => {
    expect(fromBase64(text)).toBeNull();
  });
});

describe("backupFileName", () => {
  test("uses the local date, not UTC", () => {
    expect(backupFileName(new Date(2026, 11, 22, 0, 30))).toBe("keyring-backup-2026-12-22.json");
    expect(backupFileName(new Date(2026, 11, 21, 23, 30))).toBe("keyring-backup-2026-12-21.json");
    expect(backupFileName(new Date(2027, 0, 5, 12, 0))).toBe("keyring-backup-2027-01-05.json");
  });
});

describe("backup crypto", () => {
  test("round trip with test KDF returns the same accounts", async () => {
    const text = await sealAccounts([account], PASS, TEST_KDF);
    const opened = await openBackup(envelopeOf(text), PASS);
    expect(opened).toEqual([account]);
  });

  test("wrong passphrase fails with the safe message", async () => {
    const text = await sealAccounts([account], PASS, TEST_KDF);
    await expect(openBackup(envelopeOf(text), "wrong-passphrase-xyz")).rejects.toThrow(
      "Wrong passphrase or damaged file",
    );
  });

  test("tampered ciphertext fails with the safe message", async () => {
    const envelope = envelopeOf(await sealAccounts([account], PASS, TEST_KDF));
    const bytes = fromBase64(envelope.data);
    if (!bytes) throw new Error("test setup");
    bytes[0] ^= 1;
    envelope.data = toBase64(bytes);
    await expect(openBackup(envelope, PASS)).rejects.toThrow(
      "Wrong passphrase or damaged file",
    );
  });

  test("full pipeline accepts what the app exports at N=131072", async () => {
    const text = await sealAccounts([account], PASS);
    const envelope = parseBackupFile(text);
    expect(envelope.kdf.N).toBe(131072);
    expect(await openBackup(envelope, PASS)).toEqual([account]);
  }, 30000);
});

describe("parseBackupFile rejects untrusted input before scrypt", () => {
  test("not json", () => {
    expect(() => parseBackupFile("not json")).toThrow(/not a Keyring backup/);
  });

  test("oversized file", () => {
    expect(() => parseBackupFile("x".repeat(MAX_BACKUP_BYTES + 1))).toThrow(/too large/);
  });

  test.each([
    ["empty object", (e: BackupEnvelope) => ({ ...e, app: undefined })],
    ["wrong app", (e: BackupEnvelope) => ({ ...e, app: "other" })],
    ["wrong version", (e: BackupEnvelope) => ({ ...e, version: 2 })],
    ["wrong cipher", (e: BackupEnvelope) => ({ ...e, cipher: { ...e.cipher, name: "aes-256-gcm" } })],
    ["short salt", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, salt: toBase64(new Uint8Array(8)) } })],
    ["short nonce", (e: BackupEnvelope) => ({ ...e, cipher: { ...e.cipher, nonce: toBase64(new Uint8Array(12)) } })],
    ["bad base64 salt", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, salt: "!!!" } })],
    ["empty data", (e: BackupEnvelope) => ({ ...e, data: "" })],
  ])("%s", async (_name, mutate) => {
    const envelope = envelopeOf(await sealAccounts([account], PASS, TEST_KDF));
    expect(() => parseBackupFile(JSON.stringify(mutate(envelope)))).toThrow(
      /not a supported Keyring backup/,
    );
  });

  test.each([
    ["small N", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, N: 1024 } })],
    ["huge N", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, N: 2 ** 20 } })],
    ["wrong r", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, r: 16 } })],
    ["wrong p", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, p: 4 } })],
    ["wrong kdf name", (e: BackupEnvelope) => ({ ...e, kdf: { ...e.kdf, name: "pbkdf2" } })],
  ])("unsupported KDF %s is refused without running scrypt", async (_name, mutate) => {
    const envelope = envelopeOf(await sealAccounts([account], PASS, TEST_KDF));
    expect(() => parseBackupFile(JSON.stringify(mutate(envelope)))).toThrow(
      /not a supported Keyring backup/,
    );
  });
});

describe("openBackup validates every account", () => {
  test("invalid digits in the file imports nothing", async () => {
    const bad = { ...account, digits: 5 } as unknown as Account;
    const text = await sealAccounts([account, bad], PASS, TEST_KDF);
    await expect(openBackup(envelopeOf(text), PASS)).rejects.toThrow(/invalid account/);
  });

  test("non-canonical secret in the file imports nothing", async () => {
    const bad = { ...account, secret: account.secret.toLowerCase() };
    const text = await sealAccounts([bad], PASS, TEST_KDF);
    await expect(openBackup(envelopeOf(text), PASS)).rejects.toThrow(/invalid account/);
  });

  test("plaintext that is not an array fails safely", async () => {
    const text = await sealAccounts({ nope: true } as unknown as Account[], PASS, TEST_KDF);
    await expect(openBackup(envelopeOf(text), PASS)).rejects.toThrow(/no account list/);
  });
});

describe("mergeImportedAccounts", () => {
  test("skips duplicates already in the app and assigns new ids", async () => {
    await addAccount({
      issuer: account.issuer,
      label: account.label,
      secret: account.secret,
      algorithm: account.algorithm,
      digits: account.digits,
      period: account.period,
    });
    const result = await mergeImportedAccounts([account]);
    expect(result).toEqual({ imported: 0, skipped: 1, incomplete: false, locked: false });
    const stored = (await listAccounts()).accounts;
    expect(stored).toHaveLength(1);
    expect(stored[0].id).not.toBe(account.id);
  });

  test("skips duplicates inside the file", async () => {
    const result = await mergeImportedAccounts([account, account]);
    expect(result).toEqual({ imported: 1, skipped: 1, incomplete: false, locked: false });
    expect((await listAccounts()).accounts).toHaveLength(1);
  });

  test("a partial save reports its count and a retry finishes the job", async () => {
    const b = { ...account, id: "file-id-2", label: "b@example.com" };
    const c = { ...account, id: "file-id-3", label: "c@example.com" };
    mockStore.__failAccountWriteAfter(2);
    const first = await mergeImportedAccounts([account, b, c]);
    expect(first).toEqual({ imported: 1, skipped: 0, incomplete: true, locked: false });
    expect((await listAccounts()).accounts).toHaveLength(1);

    const second = await mergeImportedAccounts([account, b, c]);
    expect(second).toEqual({ imported: 2, skipped: 1, incomplete: false, locked: false });
    const stored = (await listAccounts()).accounts;
    expect(stored.map((a) => a.label).sort()).toEqual([
      "b@example.com",
      "c@example.com",
      "rence@example.com",
    ]);
  });

  test("refuses to save while locked and says so", async () => {
    setLockedState(true);
    const result = await mergeImportedAccounts([account]);
    expect(result).toEqual({ imported: 0, skipped: 0, incomplete: true, locked: true });
    expect((await listAccounts()).accounts).toHaveLength(0);
  });
});