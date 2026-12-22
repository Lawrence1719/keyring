import * as SecureStore from "expo-secure-store";

import { mergeImportedAccounts, openBackup, sealAccounts, toBase64 } from "../src/backup";
import type { BackupEnvelope } from "../src/backup";
import { parseGoogleExport } from "../src/google-import";
import { setLockedState } from "../src/lock";
import { listAccounts } from "../src/storage";
import { normalizeSecret } from "../src/totp";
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
  return {
    randomUUID: jest.fn(() => `uuid-${++counter}`),
    getRandomBytes: jest.fn((count: number) =>
      Uint8Array.from({ length: count }, (_, i) => (i * 7 + 1) & 255),
    ),
  };
});

const mockStore = SecureStore as unknown as { __clear: () => void };

const CODE_A =
  "otpauth-migration://offline?data=Cj0KFDEyMzQ1Njc4OTAxMjM0NTY3ODkwEhdHaXRIdWI6dGVzdEBleGFtcGxlLmNvbRoGR2l0SHViIAEoATACCiQKCvvvvv%2F%2F%2B%2B%2B%2B%2F%2F8SBWVpZ2h0GglGYWtlIEJhbmsgAigCMAIKKgoUMTIzNDU2Nzg5MDEyMzQ1Njc4OTASB2NvdW50ZXIaA09sZCABKAEwARABGAIgACjAu%2Fj%2F%2F%2F%2F%2F%2F%2F8B";
const CODE_B =
  "otpauth-migration://offline?data=CigKCmFiY2RlZmdoaWoSEnNlY29uZEBleGFtcGxlLmNvbRoAIAAoADACEAEYAiABKMC7%2BP%2F%2F%2F%2F%2F%2F%2F%2FwE%3D";

const DAMAGED = "This Google Authenticator code is damaged. Export it again.";
const EMPTY = "No accounts found in this code.";
const TEST_KDF = { N: 1024, r: 8, p: 1 };
const PASS = "test-passphrase-123";

function dataOf(uri: string): string {
  return uri.slice(uri.indexOf("data=") + 5);
}

function uriOfBytes(bytes: Uint8Array): string {
  return `otpauth-migration://offline?data=${encodeURIComponent(toBase64(bytes))}`;
}

function v(n: number): number[] {
  const out: number[] = [];
  let x = n;
  while (x > 0x7f) {
    out.push((x & 0x7f) | 0x80);
    x >>>= 7;
  }
  out.push(x);
  return out;
}

function ld(field: number, bytes: number[]): number[] {
  return [...v((field << 3) | 2), ...v(bytes.length), ...bytes];
}

function str(field: number, text: string): number[] {
  return ld(field, Array.from(new TextEncoder().encode(text)));
}

function vi(field: number, n: number): number[] {
  return [...v((field << 3) | 0), ...v(n)];
}

function accountBytes(extra: number[] = []): number[] {
  return [
    ...ld(1, Array.from({ length: 20 }, (_, i) => i + 1)),
    ...str(2, "GitHub:me@example.com"),
    ...vi(4, 1),
    ...vi(5, 1),
    ...vi(6, 2),
    ...extra,
  ];
}

beforeEach(() => {
  mockStore.__clear();
  setLockedState(false);
});

describe("parseGoogleExport fake codes", () => {
  test("code A: part 1 of 2, two accounts, one unsupported", () => {
    const result = parseGoogleExport(CODE_A);
    expect(result.part).toBe(1);
    expect(result.parts).toBe(2);
    expect(result.accounts).toEqual([
      {
        issuer: "GitHub",
        label: "test@example.com",
        secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
      },
      {
        issuer: "Fake Bank",
        label: "eight",
        secret: "7PX357777PX35777",
        algorithm: "SHA256",
        digits: 8,
        period: 30,
      },
    ]);
    expect(result.unsupported).toHaveLength(1);
    expect(result.unsupported[0].name).toBe("Old / counter");
    expect(result.unsupported[0].reason).toMatch(/counter/i);
  });

  test("code B: part 2 of 2, one account without issuer", () => {
    const result = parseGoogleExport(CODE_B);
    expect(result.part).toBe(2);
    expect(result.parts).toBe(2);
    expect(result.accounts).toEqual([
      {
        issuer: "",
        label: "second@example.com",
        secret: "MFRGGZDFMZTWQ2LK",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
      },
    ]);
    expect(result.unsupported).toEqual([]);
  });

  test("code A with + and / left unencoded", () => {
    const raw = CODE_A.replace(/%2F/g, "/").replace(/%2B/g, "+");
    expect(parseGoogleExport(raw)).toEqual(parseGoogleExport(CODE_A));
  });

  test("code B without padding", () => {
    const unpadded = CODE_B.replace(/%3D$/, "");
    expect(parseGoogleExport(unpadded)).toEqual(parseGoogleExport(CODE_B));
  });

  test("scheme matched without case", () => {
    const upper = CODE_A.replace("otpauth-migration://", "OTPAUTH-MIGRATION://");
    expect(parseGoogleExport(upper).accounts).toHaveLength(2);
  });
});

describe("parseGoogleExport damaged input", () => {
  test("code A cut off at every length never hangs or crashes", () => {
    const data = dataOf(CODE_A);
    for (let i = 0; i <= data.length; i += 1) {
      const uri = `otpauth-migration://offline?data=${data.slice(0, i)}`;
      let result;
      try {
        result = parseGoogleExport(uri);
      } catch (error) {
        expect([DAMAGED, EMPTY]).toContain((error as Error).message);
        continue;
      }
      expect(result.parts).toBeGreaterThanOrEqual(1);
      expect(result.part).toBeGreaterThanOrEqual(1);
      for (const account of result.accounts) {
        expect(normalizeSecret(account.secret)).toBe(account.secret);
        expect(account.period).toBe(30);
      }
    }
  });

  test("empty data", () => {
    expect(() => parseGoogleExport("otpauth-migration://offline?data=")).toThrow(EMPTY);
  });

  test("missing data parameter", () => {
    expect(() => parseGoogleExport("otpauth-migration://offline?other=1")).toThrow(EMPTY);
  });

  test("invalid base64", () => {
    expect(() => parseGoogleExport("otpauth-migration://offline?data=!!!!")).toThrow(DAMAGED);
  });

  test("invalid percent encoding", () => {
    expect(() => parseGoogleExport("otpauth-migration://offline?data=%zz")).toThrow(DAMAGED);
  });

  test("length-delimited field longer than the bytes left", () => {
    const bytes = Uint8Array.from([0x0a, 0x64, 0x01, 0x02]);
    expect(() => parseGoogleExport(uriOfBytes(bytes))).toThrow(DAMAGED);
  });

  test("varint longer than 10 bytes", () => {
    const bytes = Uint8Array.from([0x10, ...Array.from({ length: 11 }, () => 0x80), 0x01]);
    expect(() => parseGoogleExport(uriOfBytes(bytes))).toThrow(DAMAGED);
  });

  test("unknown wire type", () => {
    const bytes = Uint8Array.from([0x0b]);
    expect(() => parseGoogleExport(uriOfBytes(bytes))).toThrow(DAMAGED);
  });

  test("invalid utf-8 in a name", () => {
    const bytes = Uint8Array.from([...ld(1, [...ld(2, [0xff]), ...vi(6, 2)]), ...vi(3, 1)]);
    expect(() => parseGoogleExport(uriOfBytes(bytes))).toThrow(DAMAGED);
  });

  test("a normal setup link is refused", () => {
    expect(() =>
      parseGoogleExport(
        "otpauth://totp/GitHub:me@example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=GitHub",
      ),
    ).toThrow("Not a Google Authenticator export code.");
  });
});

describe("parseGoogleExport field handling", () => {
  test("unknown extra outer and inner fields are skipped", () => {
    const inner = accountBytes([...vi(9, 7), ...ld(10, [1, 2, 3])]);
    const bytes = Uint8Array.from([
      ...ld(1, inner),
      ...vi(3, 1),
      ...vi(4, 0),
      ...ld(6, [0x68, 0x69]),
      ...vi(7, 42),
    ]);
    const result = parseGoogleExport(uriOfBytes(bytes));
    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0].issuer).toBe("GitHub");
    expect(result.accounts[0].label).toBe("me@example.com");
    expect(result.parts).toBe(1);
    expect(result.part).toBe(1);
  });

  test("missing fields default to SHA1, 6 digits, part 1 of 1", () => {
    const bytes = Uint8Array.from([
      ...ld(1, [
        ...ld(1, Array.from({ length: 20 }, (_, i) => i + 1)),
        ...str(2, "plain"),
        ...vi(6, 2),
      ]),
    ]);
    const result = parseGoogleExport(uriOfBytes(bytes));
    expect(result.accounts[0]).toEqual({
      issuer: "",
      label: "plain",
      secret: "AEBAGBAFAYDQQCIKBMGA2DQPCAIREEYU",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
    });
    expect(result.part).toBe(1);
    expect(result.parts).toBe(1);
  });

  test("name and issuer follow parseOtpauthUri rules", () => {
    const cases: [string, string, string, string][] = [
      ["GitHub:me@example.com", "", "GitHub", "me@example.com"],
      ["plain", "Iss", "Iss", "plain"],
      ["GitHub:", "", "GitHub", "GitHub"],
      ["", "", "", "Unnamed account"],
    ];
    for (const [name, issuer, wantIssuer, wantLabel] of cases) {
      const bytes = Uint8Array.from([
        ...ld(1, [
          ...ld(1, Array.from({ length: 20 }, (_, i) => i + 1)),
          ...str(2, name),
          ...str(3, issuer),
          ...vi(6, 2),
        ]),
      ]);
      const result = parseGoogleExport(uriOfBytes(bytes));
      expect(result.accounts[0].issuer).toBe(wantIssuer);
      expect(result.accounts[0].label).toBe(wantLabel);
    }
  });

  test("unsupported kinds keep the rest of the list", () => {
    const good = accountBytes();
    const kinds: [number[], RegExp][] = [
      [[...vi(6, 1)], /counter/i],
      [[...vi(6, 3)], /type/i],
      [[...vi(4, 4)], /MD5/i],
      [[...vi(4, 5)], /algorithm/i],
      [[...vi(5, 3)], /digit/i],
      [[...ld(1, [1, 2, 3, 4, 5])], /Base32/i],
    ];
    for (const [extra, reason] of kinds) {
      const bad = accountBytes(extra);
      const bytes = Uint8Array.from([...ld(1, good), ...ld(1, bad), ...vi(3, 1)]);
      const result = parseGoogleExport(uriOfBytes(bytes));
      expect(result.accounts).toHaveLength(1);
      expect(result.unsupported).toHaveLength(1);
      expect(result.unsupported[0].reason).toMatch(reason);
    }
  });

  test("only unsupported accounts still returns, with reasons", () => {
    const bytes = Uint8Array.from([...ld(1, accountBytes([...vi(6, 1)]))]);
    const result = parseGoogleExport(uriOfBytes(bytes));
    expect(result.accounts).toEqual([]);
    expect(result.unsupported).toHaveLength(1);
  });
});

describe("imported accounts survive a backup round trip", () => {
  test("export then import keeps every field", async () => {
    const parsed = parseGoogleExport(CODE_A).accounts;
    const withIds: Account[] = parsed.map((account, i) => ({
      ...account,
      id: `id-${i}`,
      createdAt: 1_700_000_000_000,
    }));
    const envelope = JSON.parse(await sealAccounts(withIds, PASS, TEST_KDF)) as BackupEnvelope;
    expect(await openBackup(envelope, PASS)).toEqual(withIds);
  });

  test("mergeImportedAccounts accepts accounts without id and createdAt", async () => {
    const parsed = parseGoogleExport(CODE_A).accounts;
    const result = await mergeImportedAccounts(parsed);
    expect(result).toEqual({ imported: 2, skipped: 0, incomplete: false, locked: false });
    const stored = await listAccounts();
    expect(stored.accounts.map((a) => a.secret).sort()).toEqual(
      parsed.map((a) => a.secret).sort(),
    );
    const again = await mergeImportedAccounts(parsed);
    expect(again).toEqual({ imported: 0, skipped: 2, incomplete: false, locked: false });
  });
});