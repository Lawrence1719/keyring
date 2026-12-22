import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { bytesToUtf8, utf8ToBytes } from "@noble/ciphers/utils.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { getRandomBytes } from "expo-crypto";

import { isLocked } from "./lock";
import { addAccount, isAccount, listAccounts } from "./storage";
import { normalizeSecret } from "./totp";
import type { Account } from "./types";

export const BACKUP_APP = "keyring";
export const BACKUP_VERSION = 1;
export const SUPPORTED_KDF = { name: "scrypt", N: 131072, r: 8, p: 1 } as const;
export const CIPHER_NAME = "xchacha20poly1305";
export const MAX_BACKUP_BYTES = 1_000_000;

const SALT_BYTES = 16;
const NONCE_BYTES = 24;
const KEY_BYTES = 32;

export type BackupEnvelope = {
  app: string;
  version: number;
  kdf: { name: string; N: number; r: number; p: number; salt: string };
  cipher: { name: string; nonce: string };
  data: string;
};

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 63] : "=";
  }
  return out;
}

export function fromBase64(text: string): Uint8Array | null {
  if (text.length % 4 !== 0) return null;
  const clean = text.replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(clean)) return null;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const chunk =
      (B64_CHARS.indexOf(clean[i]) << 18) |
      (B64_CHARS.indexOf(clean[i + 1]) << 12) |
      ((i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : 0) << 6) |
      (i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : 0);
    bytes.push((chunk >> 16) & 255);
    if (i + 2 < clean.length) bytes.push((chunk >> 8) & 255);
    if (i + 3 < clean.length) bytes.push(chunk & 255);
  }
  return Uint8Array.from(bytes);
}

export async function sealAccounts(
  accounts: Account[],
  passphrase: string,
  kdf: { N: number; r: number; p: number } = SUPPORTED_KDF,
): Promise<string> {
  const salt = getRandomBytes(SALT_BYTES);
  const nonce = getRandomBytes(NONCE_BYTES);
  const key = await scryptAsync(passphrase, salt, { N: kdf.N, r: kdf.r, p: kdf.p, dkLen: KEY_BYTES });
  const data = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(JSON.stringify(accounts)));
  const envelope: BackupEnvelope = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    kdf: { name: SUPPORTED_KDF.name, N: kdf.N, r: kdf.r, p: kdf.p, salt: toBase64(salt) },
    cipher: { name: CIPHER_NAME, nonce: toBase64(nonce) },
    data: toBase64(data),
  };
  return JSON.stringify(envelope);
}

// Rejects anything this app can't safely open BEFORE any scrypt work runs.
export function parseBackupFile(text: string): BackupEnvelope {
  if (text.length > MAX_BACKUP_BYTES) {
    throw new Error("This file is too large to be a Keyring backup.");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("This file is not a Keyring backup.");
  }
  if (typeof value !== "object" || value === null) {
    throw new Error("This file is not a Keyring backup.");
  }
  const e = value as Record<string, unknown>;
  const kdf = e.kdf as Record<string, unknown> | null | undefined;
  const cipher = e.cipher as Record<string, unknown> | null | undefined;
  const salt = typeof kdf?.salt === "string" ? fromBase64(kdf.salt) : null;
  const nonce = typeof cipher?.nonce === "string" ? fromBase64(cipher.nonce) : null;
  const data = typeof e.data === "string" ? fromBase64(e.data) : null;
  if (
    e.app !== BACKUP_APP ||
    e.version !== BACKUP_VERSION ||
    typeof kdf !== "object" ||
    kdf === null ||
    kdf.name !== SUPPORTED_KDF.name ||
    kdf.N !== SUPPORTED_KDF.N ||
    kdf.r !== SUPPORTED_KDF.r ||
    kdf.p !== SUPPORTED_KDF.p ||
    typeof cipher !== "object" ||
    cipher === null ||
    cipher.name !== CIPHER_NAME ||
    salt === null ||
    salt.length !== SALT_BYTES ||
    nonce === null ||
    nonce.length !== NONCE_BYTES ||
    data === null ||
    data.length < 16
  ) {
    throw new Error("This file is not a supported Keyring backup.");
  }
  return value as BackupEnvelope;
}

function isImportableAccount(value: unknown): value is Account {
  if (!isAccount(value)) return false;
  try {
    return normalizeSecret(value.secret) === value.secret;
  } catch {
    return false;
  }
}

export async function openBackup(
  envelope: BackupEnvelope,
  passphrase: string,
): Promise<Account[]> {
  const salt = fromBase64(envelope.kdf.salt);
  const nonce = fromBase64(envelope.cipher.nonce);
  const data = fromBase64(envelope.data);
  if (salt === null || nonce === null || data === null) {
    throw new Error("This file is not a supported Keyring backup.");
  }
  const key = await scryptAsync(passphrase, salt, {
    N: envelope.kdf.N,
    r: envelope.kdf.r,
    p: envelope.kdf.p,
    dkLen: KEY_BYTES,
  });
  let value: unknown;
  try {
    value = JSON.parse(bytesToUtf8(xchacha20poly1305(key, nonce).decrypt(data)));
  } catch {
    throw new Error("Wrong passphrase or damaged file");
  }
  if (!Array.isArray(value)) {
    throw new Error("This backup contains no account list.");
  }
  const accounts: Account[] = [];
  for (const entry of value) {
    if (!isImportableAccount(entry)) {
      throw new Error("This backup contains an invalid account. Nothing was imported.");
    }
    accounts.push(entry);
  }
  return accounts;
}

export type ImportResult = {
  imported: number;
  skipped: number;
  incomplete: boolean;
  locked: boolean;
};

function duplicateKey(a: { issuer: string; label: string; secret: string }): string {
  return JSON.stringify([a.issuer, a.label, a.secret]);
}

// Saves one account at a time so a failure (or the lock engaging) leaves a
// countable prefix; re-importing the same file skips what already landed.
export async function mergeImportedAccounts(
  accounts: Omit<Account, "id" | "createdAt">[],
): Promise<ImportResult> {
  const existing = (await listAccounts()).accounts;
  const seen = new Set(existing.map(duplicateKey));
  let imported = 0;
  let skipped = 0;
  for (const account of accounts) {
    const key = duplicateKey(account);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    if (isLocked()) return { imported, skipped, incomplete: true, locked: true };
    try {
      await addAccount({
        issuer: account.issuer,
        label: account.label,
        secret: account.secret,
        algorithm: account.algorithm,
        digits: account.digits,
        period: account.period,
      });
    } catch {
      return { imported, skipped, incomplete: true, locked: false };
    }
    seen.add(key);
    imported += 1;
  }
  return { imported, skipped, incomplete: false, locked: false };
}

export function backupFileName(now: Date = new Date()): string {
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `keyring-backup-${now.getFullYear()}-${month}-${day}.json`;
}