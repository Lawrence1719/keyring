# Authenticator App — Build Instructions for the Coding Agent

You are building a personal TOTP authenticator app (like Google Authenticator) for iPhone and Android.
Work **one stage at a time**. Do only the stage you are given. At the end of each stage, run the checks, commit, and write the stage report (format at the bottom). Then stop and wait.

---

## 1. Fixed decisions (do not change without asking)

| Topic | Decision |
|---|---|
| Framework | Expo (latest stable SDK), React Native, **TypeScript strict** |
| Navigation | `expo-router` (comes with the default template) |
| Code math | `otpauth` npm package (TOTP, RFC 6238) |
| Secret storage | `expo-secure-store` (iOS Keychain / Android Keystore) |
| QR scanning | `expo-camera` (`CameraView` with `barcodeScannerSettings={{ barcodeTypes: ["qr"] }}`) |
| Copy code | `expo-clipboard` |
| App lock | `expo-local-authentication` |
| Random bytes | `expo-crypto` (`getRandomBytes`) |
| Backup encryption | `@noble/ciphers` (XChaCha20-Poly1305) + `@noble/hashes` (scrypt) — pure JS, works in Expo Go |
| Tests | `jest-expo` + `jest` |
| Install packages with | `npx expo install <pkg>` (keeps versions matched to the SDK) |
| Must run in | **Expo Go** on iPhone and Android during development (no custom native code) |
| Backend | **None.** The app makes no network requests at all. |
| App name (working) | `Keyring` (easy to rename later) |

## 1b. Owner's setup and who does what

- The owner's Mac has **Xcode installed** (with iPhone simulators). You may test on the iOS Simulator (`npx expo start`, then press `i`) as well as Expo Go on the owner's iPhone. Camera/QR scanning and Face ID can't be fully tested in the simulator, so say so in the stage report instead of skipping silently.
- **Integrations are done by the owner, not by you.** Anything that needs an outside account, sign-in or console is the owner's job: Apple ID / signing in Xcode, Expo/EAS account login, Google Play, App Store, any cloud service, API keys. When a stage reaches one of these, **stop and write numbered steps for the owner** (what to click, what to paste where), then wait. Never create accounts, log in, or paste keys yourself.

## 2. Security rules (apply to every stage)

1. Secrets are stored **only** in `expo-secure-store`. Never in AsyncStorage, files, state persistence, or logs.
2. Never `console.log` a secret, a full `otpauth://` URI, or a backup passphrase. Not even in debug code.
3. No analytics, no crash reporting, no network calls, no third-party SDKs beyond the list above.
4. Do not add any dependency not in the table above without asking first.
5. Any delete action needs a confirmation dialog.
6. Never commit `.env` files, keystores, or certificates.

## 3. Data model

```ts
// src/types.ts
export type Account = {
  id: string;          // random UUID (expo-crypto randomUUID)
  issuer: string;      // e.g. "GitHub" (may be "")
  label: string;       // e.g. "rence@example.com"
  secret: string;      // Base32, uppercase, no spaces/padding
  algorithm: "SHA1" | "SHA256" | "SHA512"; // default SHA1
  digits: 6 | 7 | 8;   // default 6
  period: number;      // seconds, default 30
  createdAt: number;   // ms since epoch
};
```

Storage layout in SecureStore (keys may only contain letters, numbers, `.`, `-`, `_`):
- `acct_index` → JSON array of account ids, in display order
- `acct_<id>` → JSON of one `Account`

One account per key keeps each value small.

## 4. Folder layout

```
app/                 # expo-router screens
  _layout.tsx
  index.tsx          # account list
  add.tsx            # add: scan or manual
  scan.tsx           # camera QR scanner
  account/[id].tsx   # edit / delete
  settings.tsx       # app lock, backup export/import
src/
  types.ts
  totp.ts            # generate code, seconds remaining, parse/validate otpauth URI
  storage.ts         # SecureStore CRUD for accounts
  backup.ts          # encrypt/decrypt backup
  lock.ts            # app lock logic
  components/
__tests__/
```

---

## Stage 0 — Project setup

Do:
1. Create the Expo app **in the current folder** (`personal-projects/keyring`), using the default TypeScript template: `npx create-expo-app@latest .`. If it refuses because the folder isn't empty, create it in a temporary subfolder, move everything up into this folder, and delete the temporary subfolder. Keep `QODER_INSTRUCTIONS.md` where it is. Remove the template's example screens/components.
2. Turn on `"strict": true` in `tsconfig.json`.
3. Install: `otpauth`, `expo-secure-store`, `expo-camera`, `expo-clipboard`, `expo-local-authentication`, `expo-crypto`, `@noble/ciphers`, `@noble/hashes`, and dev deps `jest-expo`, `jest`, `@types/jest`. Configure jest with the `jest-expo` preset and an `npm test` script.
4. In `app.json`: name `Keyring`, set the iOS camera permission text ("Scan QR codes to add accounts") and Face ID text ("Unlock your codes") through the config plugins for `expo-camera` and `expo-local-authentication`.
5. Create the folder layout above with placeholder screens.
6. `git init`, add a sensible `.gitignore`, first commit.

Done when:
- `npx tsc --noEmit` passes, `npm test` runs (0 tests is fine), `npx expo start` launches and shows the placeholder list screen in Expo Go.

---

## Stage 1 — TOTP core (no UI)

Do, in `src/totp.ts`:
- `generateCode(account, nowMs = Date.now()): string`
- `secondsRemaining(period, nowMs = Date.now()): number`
- `parseOtpauthUri(uri: string): Omit<Account, "id" | "createdAt">` — accepts only `otpauth://totp/...`; rejects `hotp` and anything else with a clear error. Reads issuer from the `issuer` parameter, falling back to the label prefix before `:`. Applies defaults (SHA1, 6, 30).
- `normalizeSecret(input: string): string` — uppercase, strip spaces/dashes/`=` padding; throw if not valid Base32 or shorter than 16 chars.

Tests in `__tests__/totp.test.ts` — **must use the official RFC 6238 test vectors** (SHA1, 8 digits, period 30, secret ASCII `12345678901234567890` = Base32 `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`):

| Unix time (s) | Expected code |
|---|---|
| 59 | 94287082 |
| 1111111109 | 07081804 |
| 1111111111 | 14050471 |
| 1234567890 | 89005924 |
| 2000000000 | 69279037 |

Also test: `secondsRemaining(30, 59_000) === 1`; URI parsing (issuer param, label prefix, defaults, `hotp` rejected, missing secret rejected); secret normalisation (lowercase with spaces accepted, invalid chars rejected).

Done when: all tests pass and `tsc` passes.

---

## Stage 2 — Storage + account list + manual add

Do:
- `src/storage.ts`: `listAccounts()`, `getAccount(id)`, `addAccount(data)`, `updateAccount(account)`, `deleteAccount(id)`, `reorder(ids)`. Use the layout from section 3. If the index points to a missing key, skip it rather than crash.
- Detect duplicates (same issuer + label + secret) and refuse with a message.
- **List screen** (`app/index.tsx`): each row shows issuer (bold), label (muted), the current code in large monospace split `123 456`, and a countdown ring/bar for the period. Codes refresh every second with one shared timer (not one timer per row). Tap row → copy code to clipboard + short "Copied" toast. Empty state: "No accounts yet" with an Add button.
- **Add screen** (`app/add.tsx`): two choices — "Scan QR code" (goes to scan screen, built in Stage 3) and "Enter key manually": fields issuer, label, secret; an "Advanced" toggle for algorithm/digits/period. Validate with `normalizeSecret` and show inline errors.
- Support light and dark mode following the system.

Done when: in Expo Go you can add an account manually, see its code tick, copy it, close and reopen the app and the account is still there. Code matches Google Authenticator for the same secret.

---

## Stage 3 — QR scanning

Do:
- `app/scan.tsx` with `CameraView`. Ask for camera permission; if denied, explain and offer "Open Settings" (`Linking.openSettings()`) and a link to manual entry.
- On scan: parse with `parseOtpauthUri`. Stop scanning after the first valid read (no double-adds). Show a confirm screen with issuer/label (never show the secret) → Save.
- Invalid QR: show the error and keep scanning.
- If the QR starts with `otpauth-migration://` (Google Authenticator export), show "Import from Google Authenticator isn't supported yet".

Done when: scanning a real setup QR (e.g. GitHub 2FA setup, or a test QR generated from an `otpauth://` URI) adds the account and the code matches.

---

## Stage 4 — Manage accounts

Do:
- `app/account/[id].tsx`: edit issuer and label (secret is not shown or editable), delete with confirmation ("This can't be undone. Make sure you can still sign in to <issuer>.").
- Search box on the list (filters by issuer or label).
- Reorder accounts (long-press drag, or Up/Down buttons if drag needs a library — ask before adding one). Save order with `reorder()`.

Done when: rename, delete, search and reorder all work and survive an app restart.

---

## Stage 5 — App lock

Do:
- Settings toggle "Require Face ID / fingerprint". Store the setting (not a secret) in SecureStore key `setting_lock`.
- When on: show a lock screen on app start and when returning from background after more than 30 seconds. Use `authenticateAsync` with device passcode fallback allowed.
- Hide codes while the app is in the app switcher (show a blank cover when `AppState` is not `active`).
- If the device has no biometrics/passcode enrolled, disable the toggle and explain why.

Note for testing: Face ID does not work inside Expo Go on iPhone; it falls back to the passcode. Real Face ID works once the app is built (Stage 7). This is expected, not a bug.

Done when: lock appears on launch and after backgrounding, unlocking works, codes are hidden in the app switcher.

---

## Stage 6 — Encrypted backup (export / import)

Format (`src/backup.ts`), a JSON file `keyring-backup-YYYY-MM-DD.json`:

```json
{
  "app": "keyring",
  "version": 1,
  "kdf": { "name": "scrypt", "N": 131072, "r": 8, "p": 1, "salt": "<base64 16 bytes>" },
  "cipher": { "name": "xchacha20poly1305", "nonce": "<base64 24 bytes>" },
  "data": "<base64 ciphertext of JSON array of Account>"
}
```

Do:
- Export: ask for a passphrase twice (min 10 chars, must match). Derive a 32-byte key with scrypt, fresh random salt and nonce from `expo-crypto`, encrypt, then open the system share sheet (`expo-sharing` — ask before adding) so the user can save to Files / iCloud Drive / Google Drive.
- If scrypt with N=131072 takes more than ~5 seconds on the phone, report the timing and ask before lowering it. Show a "Encrypting…" spinner.
- Import: pick file (`expo-document-picker` — ask before adding), ask passphrase, decrypt. Wrong passphrase → "Wrong passphrase or damaged file" (never crash). Merge: skip duplicates, report "Imported X, skipped Y duplicates".
- Tests: round-trip encrypt→decrypt; wrong passphrase fails; tampered ciphertext fails; duplicate skipping. Use a small N in tests only.

Done when: export on iPhone, delete the app's accounts, import → all accounts back with matching codes.

---

## Stage 7 — Install as a real app (free)

Write `INSTALL.md` with exact steps for the owner, do not run paid services. The owner does the sign-ins (Apple ID in Xcode, Expo account for EAS) themselves — see section 1b:
- **Android (free, permanent):** build an APK with EAS Build free tier (`eas build -p android --profile preview` with `"buildType": "apk"`) or locally with `npx expo run:android --variant release`; install by opening the APK on the phone.
- **iPhone (free, 7-day):** `npx expo prebuild -p ios`, open `ios/*.xcworkspace` in Xcode, sign in with a free Apple ID under Signing & Capabilities, plug in iPhone, Run. Note the app must be re-run from Xcode every 7 days; the Keychain data stays as long as the app is not deleted. Note: deleting the app may delete its accounts — export a backup first.
- Explain that the $99/yr Apple account removes the 7-day limit.

Done when: `INSTALL.md` exists and the Android APK builds.

---

## Not in scope (do not build unless asked)

Cloud sync / Supabase, accounts/login, Google Authenticator migration import, widgets, Apple Watch, HOTP, icons/branding polish.

---

## Stage report format (write this at the end of every stage)

```
Stage N — <name>: DONE / BLOCKED
Changed files: …
New dependencies: …
Checks: tsc ✅/❌, tests X passed / Y failed
How to test on the phone: 1. … 2. …
Anything I was unsure about or skipped: …
```
