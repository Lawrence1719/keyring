export type Account = {
  id: string; // random UUID (expo-crypto randomUUID)
  issuer: string; // e.g. "GitHub" (may be "")
  label: string; // e.g. "rence@example.com"
  secret: string; // Base32, uppercase, no spaces/padding
  algorithm: "SHA1" | "SHA256" | "SHA512"; // default SHA1
  digits: 6 | 7 | 8; // default 6
  period: number; // seconds, default 30
  createdAt: number; // ms since epoch
};