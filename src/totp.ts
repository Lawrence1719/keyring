import * as OTPAuth from "otpauth";

import type { Account } from "./types";

const TOTP_PREFIX = "otpauth://totp/";
const BASE32_ALPHABET = /^[A-Z2-7]+$/;

export function generateCode(account: Account, nowMs: number = Date.now()): string {
  const totp = new OTPAuth.TOTP({
    issuer: account.issuer || undefined,
    label: account.label,
    algorithm: account.algorithm,
    digits: account.digits,
    period: account.period,
    secret: OTPAuth.Secret.fromBase32(account.secret),
  });
  return totp.generate({ timestamp: nowMs });
}

export function secondsRemaining(period: number, nowMs: number = Date.now()): number {
  return period - (Math.floor(nowMs / 1000) % period);
}

export function normalizeSecret(input: string): string {
  const cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/=+$/, "");
  if (!BASE32_ALPHABET.test(cleaned)) {
    throw new Error("Secret must be Base32: letters A–Z and digits 2–7 only.");
  }
  if (cleaned.length < 16) {
    throw new Error("Secret is too short — need at least 16 Base32 characters.");
  }
  return cleaned;
}

function decodePart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error("This QR code contains invalid character encoding.");
  }
}

function parseQuery(query: string): Map<string, string> {
  const params = new Map<string, string>();
  for (const pair of query.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const key = eq === -1 ? pair : pair.slice(0, eq);
    const value = eq === -1 ? "" : pair.slice(eq + 1);
    params.set(decodePart(key), decodePart(value.replace(/\+/g, " ")));
  }
  return params;
}

export function parseOtpauthUri(uri: string): Omit<Account, "id" | "createdAt"> {
  const trimmed = uri.trim();
  const lowered = trimmed.toLowerCase();
  if (lowered.startsWith("otpauth://hotp/")) {
    throw new Error("HOTP (counter-based) codes aren't supported — only TOTP.");
  }
  if (!lowered.startsWith(TOTP_PREFIX)) {
    throw new Error("Not a TOTP QR code — expected an otpauth://totp/ link.");
  }

  const rest = trimmed.slice(TOTP_PREFIX.length);
  const qIndex = rest.indexOf("?");
  const rawLabel = decodePart(qIndex === -1 ? rest : rest.slice(0, qIndex));
  const params = parseQuery(qIndex === -1 ? "" : rest.slice(qIndex + 1));

  const rawSecret = params.get("secret");
  if (!rawSecret) {
    throw new Error("This QR code has no secret parameter.");
  }
  const secret = normalizeSecret(rawSecret);

  const colon = rawLabel.indexOf(":");
  const labelPrefix = colon === -1 ? "" : rawLabel.slice(0, colon).trim();
  const label = (colon === -1 ? rawLabel : rawLabel.slice(colon + 1)).trim();
  const issuerParam = params.get("issuer")?.trim();
  const issuer = issuerParam ? issuerParam : labelPrefix;

  const algorithmRaw = (params.get("algorithm") ?? "SHA1").toUpperCase();
  if (algorithmRaw !== "SHA1" && algorithmRaw !== "SHA256" && algorithmRaw !== "SHA512") {
    throw new Error("Unsupported algorithm — use SHA1, SHA256 or SHA512.");
  }
  const algorithm = algorithmRaw as Account["algorithm"];

  const digitsRaw = Number(params.get("digits") ?? "6");
  if (digitsRaw !== 6 && digitsRaw !== 7 && digitsRaw !== 8) {
    throw new Error("Unsupported digit count — use 6, 7 or 8.");
  }
  const digits = digitsRaw as Account["digits"];

  const period = Number(params.get("period") ?? "30");
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("Invalid period — use a whole number of seconds, e.g. 30.");
  }

  return { issuer, label, secret, algorithm, digits, period };
}