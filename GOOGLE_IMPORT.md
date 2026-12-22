# Keyring: Stage 9, import from Google Authenticator

Start this only after Stage 8 (`REDESIGN.md`) is committed and the owner says it is approved.

**Goal:** the owner exports from Google Authenticator, picks a screenshot of the QR code, checks the list, and every account is saved in one go. The camera must work too, for a QR code shown on another device.

The rules in `AGENTS.md`, `QODER_INSTRUCTIONS.md` and `REDESIGN.md` still apply. Use the shared components and colors from Stage 8.

## 1. Rules

- **No new dependencies.** Use `expo-document-picker` to pick the image, `scanFromURLAsync` from `expo-camera` to read it, and `otpauth` for Base32. Write the small decoder yourself; no protobuf package.
- **An export code holds every secret at once.** Never log it, show it, put it in an error message, or pass it or the accounts in route params. Keep them in component state only.
- Everything stays on the phone. No network calls.
- Don't change `src/storage.ts`, `src/lock.ts`, the backup file format, or how normal QR codes are read.
- Never ask the owner for their real export code. Test with the fake codes in section 5.

## 2. Decoder: `src/google-import.ts`

A pure function with no UI:

```ts
type ImportedAccount = Omit<Account, "id" | "createdAt">;
type GoogleExport = {
  accounts: ImportedAccount[];
  unsupported: { name: string; reason: string }[];
  part: number;   // 1-based
  parts: number;  // at least 1
};
function parseGoogleExport(uri: string): GoogleExport;
```

**Reading the link:** `otpauth-migration://offline?data=<value>`, scheme matched without case.
1. Take the raw `data` value and use `decodeURIComponent`.
2. Do **not** reuse `parseQuery` from `src/totp.ts`: it turns `+` into a space, which corrupts Base64. Turn any space back into `+`, `-` into `+` and `_` into `/`, then restore missing `=` padding.
3. Decode with `fromBase64` from `src/backup.ts`.

**Format:** protobuf. Google doesn't publish it, so skip unknown fields by their wire type instead of failing.

| Outer field | Type | Meaning |
|---|---|---|
| 1 | message, repeated | One account |
| 2 | varint | Version |
| 3 | varint | Number of QR codes in this export |
| 4 | varint | Index of this one, from 0 |
| 5 | varint | Export id; can be negative, so 10 bytes long |

| Account field | Type | Meaning |
|---|---|---|
| 1 | bytes | Secret, raw bytes |
| 2 | string | Name |
| 3 | string | Issuer |
| 4 | varint | Algorithm: 0 or 1 = SHA1, 2 = SHA256, 3 = SHA512, 4 = MD5 |
| 5 | varint | Digits: 0 or 1 = 6, 2 = 8 |
| 6 | varint | Type: 1 = counter-based, 2 = time-based |
| 7 | varint | Counter |

- A missing field means 0 or empty. The period is always 30.
- Varints can be up to 64 bits. JavaScript bit operators are 32-bit, so don't use them alone. Reject varints longer than 10 bytes.
- Check every length against the bytes left. A damaged code must throw "This Google Authenticator code is damaged. Export it again.", never crash, loop or return part of the list.
- Text is UTF-8.
- Name and issuer: same result as `parseOtpauthUri`. For `GitHub:me@example.com`, the label is `me@example.com`; the issuer field wins, otherwise use the part before the colon. If the label ends up empty, use the issuer; if both are empty, use "Unnamed account".
- Secret: Base32, uppercase, no padding, and it must pass `normalizeSecret`. Backups reject any account that doesn't, and one bad account would make the whole backup impossible to import.
- Put these in `unsupported` with a short reason and keep reading the rest: counter-based or unknown type, MD5 or unknown algorithm, unknown digits, and secrets `normalizeSecret` rejects.
- No accounts and nothing unsupported: throw "No accounts found in this code."

**Saving:** `mergeImportedAccounts` in `src/backup.ts` already skips duplicates and stops safely if the app locks. Loosen only its parameter type to accept accounts without `id` and `createdAt`; it doesn't use them. Don't write a second save loop.

## 3. Screens

**Add account:** a third card, "Import from Google Authenticator", hint "Bring in all your accounts at once", `soft` icon circle, icon `square.and.arrow.down` (iOS) / `download` (Android). Opens a new screen, `app/import-google.tsx`.

**Import screen**, title "Google Authenticator":
1. A card with these steps:
   1. In Google Authenticator, open the menu and choose Transfer accounts, then Export accounts.
   2. Take a screenshot of the QR code. If there is more than one, take one of each.
   3. Save the screenshots to the Files app, under On My iPhone. (On Android: "Save the screenshots on this phone.")
   4. Come back here and choose them.
2. Warning in the same card: "These QR codes contain the keys to all your accounts. Don't send them to anyone, and delete the screenshots when you're done."
3. Primary button "Choose screenshots", secondary button "Scan with camera instead" (opens `/scan`).

**Choosing images:** `getDocumentAsync({ type: "image/*", multiple: true, copyToCacheDirectory: true })`. Reject files over 20 MB. Read each with `scanFromURLAsync(uri, ["qr"])`. Delete every cached copy in a `finally`, on success, failure and cancel. If the app is locked when the picker returns, delete the copies and save nothing.

Combine accounts from all chosen images and drop repeats of the same QR code. If an image fails, say which one by number and still show accounts from the others. Inline messages:
- No QR code: "No QR code found in image 2. Use the full screenshot, not a cropped or blurry one."
- A normal setup code: "Image 2 is not a Google Authenticator export code."

**Review list**, a shared component used by the import and scan screens:
- Title "Import 12 accounts?" (singular for 1), then a scrolling list with issuer and label only. Never show secrets or codes.
- When parts are missing: "This export has 3 QR codes and you've added 2. You can import these now and add the rest after."
- When some are unsupported: "These can't be imported:" with each name and reason, and "Keep them in Google Authenticator."
- Primary "Import accounts", secondary "Cancel". With nothing importable, show only the reasons and "Cancel".
- Disable the buttons and show "Importing…" while saving.

**After a full import:** go to the Keyring screen and show the existing `importSummary` toast. Then show an alert once: title "Check before you delete anything", text "Compare the codes with Google Authenticator. Then delete the screenshots from Files, Photos and Recently Deleted." Button "OK".

**If it locks or fails partway:** stay on the review list with an inline error in the same wording style as `app/backup.tsx`. Importing again skips what was already saved.

**Scan screen:** replace the "isn't supported yet" message. A Google export code stops scanning and shows the review list. "Cancel" returns to scanning. Normal setup codes work exactly as before.

When the app locks, the review list must be behind the lock cover, like every other screen. Use no native `Modal`.

## 4. Don't

- Don't ask for photo library permission or add `expo-image-picker`.
- Don't delete or change anything in Google Authenticator or the owner's own files.
- Don't say the import is complete when parts are missing or accounts were unsupported.

## 5. Tests

Add `__tests__/google-import.test.ts`. These codes are fake.

Code A:
```
otpauth-migration://offline?data=Cj0KFDEyMzQ1Njc4OTAxMjM0NTY3ODkwEhdHaXRIdWI6dGVzdEBleGFtcGxlLmNvbRoGR2l0SHViIAEoATACCiQKCvvvvv%2F%2F%2B%2B%2B%2B%2F%2F8SBWVpZ2h0GglGYWtlIEJhbmsgAigCMAIKKgoUMTIzNDU2Nzg5MDEyMzQ1Njc4OTASB2NvdW50ZXIaA09sZCABKAEwARABGAIgACjAu%2Fj%2F%2F%2F%2F%2F%2F%2F8B
```
Expect part 1 of 2, with:
- GitHub, `test@example.com`, `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`, SHA1, 6 digits, period 30
- Fake Bank, `eight`, `7PX357777PX35777`, SHA256, 8 digits, period 30
- Unsupported: one counter-based account named Old / counter

Code B:
```
otpauth-migration://offline?data=CigKCmFiY2RlZmdoaWoSEnNlY29uZEBleGFtcGxlLmNvbRoAIAAoADACEAEYAiABKMC7%2BP%2F%2F%2F%2F%2F%2F%2FwE%3D
```
Expect part 2 of 2, with one account: empty issuer, `second@example.com`, `MFRGGZDFMZTWQ2LK`, SHA1, 6 digits, period 30.

Also test: code A with `+` and `/` left unencoded, code B without its padding, code A cut off at every possible length (never hangs or crashes, only throws the errors above or returns valid accounts), an unknown extra field, a too-short secret, MD5, empty data, and a normal `otpauth://totp/` link being refused. Check that an imported account survives a backup export and import.

## 6. Check before reporting

1. `npx tsc --noEmit`, `npm run lint`, `npm test`, `npx expo-doctor`.
2. On the iPhone simulator, make QR images from codes A and B (for example with macOS Core Image; don't use a website), put them in Files, and import both at once. Expect 3 accounts, 1 unsupported. Import again: "No new accounts. 3 duplicates skipped".
3. Try one image only, a photo with no QR code, a normal setup QR code, and cancelling the picker.
4. Check that no cached image copies are left afterwards.
5. Screenshots in light and dark: Add account, the import screen, the review list with a missing part and an unsupported account, and the result.
6. The camera can't be tested in the simulator, so say so in the report.

Commit with this file included. Don't push. Then stop and send the stage report from `QODER_INSTRUCTIONS.md`.
