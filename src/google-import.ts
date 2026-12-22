import * as OTPAuth from "otpauth";

import { fromBase64 } from "./backup";
import { normalizeSecret } from "./totp";
import type { Account } from "./types";

export type ImportedAccount = Omit<Account, "id" | "createdAt">;

export type GoogleExport = {
  accounts: ImportedAccount[];
  unsupported: { name: string; reason: string }[];
  part: number;
  parts: number;
};

const DAMAGED = "This Google Authenticator code is damaged. Export it again.";
const NOT_EXPORT = "Not a Google Authenticator export code.";
const EMPTY = "No accounts found in this code.";
const MAX_VARINT_BYTES = 10;

function damaged(): never {
  throw new Error(DAMAGED);
}

type Reader = { bytes: Uint8Array; pos: number };

function take(reader: Reader, count: number): Uint8Array {
  if (count < 0 || reader.pos + count > reader.bytes.length) damaged();
  const slice = reader.bytes.subarray(reader.pos, reader.pos + count);
  reader.pos += count;
  return slice;
}

// BigInt accumulation: 64-bit varints overflow JavaScript's 32-bit bit operators.
function readVarint(reader: Reader): bigint {
  let value = 0n;
  for (let i = 0; i < MAX_VARINT_BYTES; i += 1) {
    const byte = take(reader, 1)[0];
    value |= BigInt(byte & 0x7f) << BigInt(7 * i);
    if ((byte & 0x80) === 0) return value;
  }
  return damaged();
}

function varintNumber(reader: Reader): number {
  const value = readVarint(reader);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) damaged();
  return Number(value);
}

function readLengthDelimited(reader: Reader): Uint8Array {
  return take(reader, varintNumber(reader));
}

// Skipped varints (export id, unknown fields) are never interpreted, so they
// only need to terminate within the buffer; Google's fixtures use 11 bytes.
function skipVarint(reader: Reader): void {
  for (;;) {
    const byte = take(reader, 1)[0];
    if ((byte & 0x80) === 0) return;
  }
}

function skipField(reader: Reader, wireType: number): void {
  if (wireType === 0) skipVarint(reader);
  else if (wireType === 1) take(reader, 8);
  else if (wireType === 2) readLengthDelimited(reader);
  else if (wireType === 5) take(reader, 4);
  else damaged();
}

function utf8(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    let width: number;
    let cp: number;
    let min: number;
    if (b < 0x80) {
      width = 1;
      cp = b;
      min = 0;
    } else if (b < 0xe0) {
      width = 2;
      cp = b & 0x1f;
      min = 0x80;
    } else if (b < 0xf0) {
      width = 3;
      cp = b & 0x0f;
      min = 0x800;
    } else if (b < 0xf8) {
      width = 4;
      cp = b & 0x07;
      min = 0x10000;
    } else {
      return damaged();
    }
    if (i + width > bytes.length) damaged();
    for (let k = 1; k < width; k += 1) {
      const cont = bytes[i + k];
      if ((cont & 0xc0) !== 0x80) damaged();
      cp = (cp << 6) | (cont & 0x3f);
    }
    if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) damaged();
    out += String.fromCodePoint(cp);
    i += width;
  }
  return out;
}

function displayName(issuer: string, label: string): string {
  if (issuer && label && label !== issuer) return `${issuer} / ${label}`;
  return issuer || label;
}

function parseAccount(bytes: Uint8Array): {
  account?: ImportedAccount;
  unsupported?: { name: string; reason: string };
} {
  const reader: Reader = { bytes, pos: 0 };
  let secret: Uint8Array = new Uint8Array(0);
  let name = "";
  let issuerField = "";
  let algorithmRaw = 0;
  let digitsRaw = 0;
  let typeRaw = 0;
  while (reader.pos < bytes.length) {
    const key = readVarint(reader);
    const field = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (field === 1 && wire === 2) secret = readLengthDelimited(reader);
    else if (field === 2 && wire === 2) name = utf8(readLengthDelimited(reader));
    else if (field === 3 && wire === 2) issuerField = utf8(readLengthDelimited(reader));
    else if (field === 4 && wire === 0) algorithmRaw = varintNumber(reader);
    else if (field === 5 && wire === 0) digitsRaw = varintNumber(reader);
    else if (field === 6 && wire === 0) typeRaw = varintNumber(reader);
    else if (field === 7 && wire === 0) readVarint(reader);
    else skipField(reader, wire);
  }

  const colon = name.indexOf(":");
  const prefix = colon === -1 ? "" : name.slice(0, colon).trim();
  let label = (colon === -1 ? name : name.slice(colon + 1)).trim();
  const issuer = issuerField.trim() || prefix;
  if (!label) label = issuer;
  if (!label) label = "Unnamed account";
  const display = displayName(issuer, label);

  if (typeRaw !== 2) {
    return {
      unsupported: {
        name: display,
        reason:
          typeRaw === 1
            ? "Counter-based (HOTP) codes aren't supported."
            : "Unknown account type.",
      },
    };
  }
  let algorithm: Account["algorithm"];
  if (algorithmRaw === 0 || algorithmRaw === 1) algorithm = "SHA1";
  else if (algorithmRaw === 2) algorithm = "SHA256";
  else if (algorithmRaw === 3) algorithm = "SHA512";
  else {
    return {
      unsupported: {
        name: display,
        reason: algorithmRaw === 4 ? "MD5 isn't supported." : "Unknown algorithm.",
      },
    };
  }
  let digits: Account["digits"];
  if (digitsRaw === 0 || digitsRaw === 1) digits = 6;
  else if (digitsRaw === 2) digits = 8;
  else return { unsupported: { name: display, reason: "Unknown digit count." } };

  let secretBase32: string;
  try {
    secretBase32 = normalizeSecret(new OTPAuth.Secret({ buffer: secret.slice().buffer }).base32);
  } catch {
    return { unsupported: { name: display, reason: "Secret key isn't valid Base32." } };
  }
  return {
    account: { issuer, label, secret: secretBase32, algorithm, digits, period: 30 },
  };
}

export function parseGoogleExport(uri: string): GoogleExport {
  const trimmed = uri.trim();
  if (!/^otpauth-migration:\/\/offline\?/i.test(trimmed)) throw new Error(NOT_EXPORT);
  const query = trimmed.slice(trimmed.indexOf("?") + 1);
  let raw = "";
  for (const pair of query.split("&")) {
    if (pair.startsWith("data=")) {
      raw = pair.slice(5);
      break;
    }
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return damaged();
  }
  // Not parseQuery from totp.ts: it maps "+" to space, which corrupts Base64.
  let base64 = decoded.replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4 !== 0) base64 += "=";
  const bytes = fromBase64(base64);
  if (bytes === null) damaged();

  const reader: Reader = { bytes, pos: 0 };
  const accounts: ImportedAccount[] = [];
  const unsupported: { name: string; reason: string }[] = [];
  let partsRaw = 0;
  let indexRaw = 0;
  while (reader.pos < bytes.length) {
    const key = readVarint(reader);
    const field = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (field === 1 && wire === 2) {
      const parsed = parseAccount(readLengthDelimited(reader));
      if (parsed.account) accounts.push(parsed.account);
      if (parsed.unsupported) unsupported.push(parsed.unsupported);
    } else if (field === 2 && wire === 0) readVarint(reader);
    else if (field === 3 && wire === 0) partsRaw = varintNumber(reader);
    else if (field === 4 && wire === 0) indexRaw = varintNumber(reader);
    else if (field === 5 && wire === 0) skipVarint(reader);
    else skipField(reader, wire);
  }
  if (accounts.length === 0 && unsupported.length === 0) throw new Error(EMPTY);
  return {
    accounts,
    unsupported,
    part: indexRaw + 1,
    parts: Math.max(1, partsRaw),
  };
}