# Installing Keyring on your phone

Keyring has no backend and no accounts of its own. Everything below is free.
The sign-ins (Apple ID in Xcode, Expo account for EAS) are yours to do — the
steps say exactly where.

> **Do not move your real accounts into Keyring until the phone checklist at
> the bottom of this file passes on your actual phone.** Until then, use test
> accounts only.

Two important warnings before you start:

- **Deleting the app may delete its accounts.** They live in the device
  Keychain / secure storage, which goes away with the app. Always export an
  encrypted backup (Settings → Backup & restore) before deleting or
  reinstalling, and keep the passphrase somewhere safe. There is no reset.
- **Updates must keep the same identity.** On iPhone that means never delete
  the app between weekly re-runs. On Android that means always signing with
  the same key (see the Android section). A different identity is a different
  app: your accounts will not be there.

---

## iPhone — free, expires every 7 days

A free Apple ID can sign apps for your own device, but the signature expires
after 7 days. You re-run the app from Xcode once a week; the accounts stay.
The paid Apple Developer Program ($99/yr) removes the 7-day limit (profiles
last a year) — nothing else about Keyring changes.

The `ios/` folder is generated from `app.json` (Continuous Native Generation).
Never edit files inside it by hand; change `app.json` and regenerate.

1. On the Mac, in the `keyring/` folder, generate the native project:
   `npx expo prebuild -p ios`
   (If you ever change plugins or the bundle id in `app.json`, regenerate with
   `npx expo prebuild -p ios --clean`. `ios/` is git-ignored, so this is safe.)
2. Open `ios/Keyring.xcworkspace` in Xcode (the `.xcworkspace`, not the
   `.xcodeproj`).
3. Xcode → Settings → Accounts → `+` → Apple ID → sign in with your **free
   Apple ID**. A "Personal Team" appears.
4. In the project navigator select the **Keyring** project → target
   **Keyring** → **Signing & Capabilities**:
   - check "Automatically manage signing",
   - Team: your Personal Team,
   - Bundle Identifier: `com.rence.keyring` (already set in `app.json`;
     changing it later creates a separate app without your accounts).
   If Xcode says `com.rence.keyring` is unavailable, **stop and ask** before
   picking a replacement. If the identifier must change, change it in
   `app.json` (`ios.bundleIdentifier` and `android.package`) **before the
   first install**, then regenerate (step 1) and repeat steps 4–5.
5. **Set the Run configuration to Release.** Product → Scheme → Edit Scheme…
   → **Run** → Info → Build Configuration → **Release** → Close.
   This matters: a Debug build expects the Mac's Metro dev server to be
   running; a Release build embeds the JavaScript and works on its own.
   Note: `npx expo prebuild -p ios --clean` deletes and regenerates `ios/`,
   which resets the Xcode signing team and this Release Run configuration —
   repeat steps 4 and 5 after any `--clean`.
6. On the iPhone: Settings → Privacy & Security → **Developer Mode** → turn
   on → restart the phone → confirm "Turn On" after the restart.
7. Plug the iPhone into the Mac with USB. If the phone asks "Trust This
   Computer?", tap Trust. In Xcode's toolbar pick your iPhone as the run
   destination (not a simulator).
8. Press **Run** (▶). Xcode builds, installs and launches Keyring on the phone.
9. First launch only: the phone says the developer is untrusted. On the
   iPhone: Settings → General → **VPN & Device Management** → tap your Apple
   ID under "Developer App" → **Trust** → open Keyring again.
10. **Every 7 days:** plug the phone in and press Run again in Xcode, over the
    existing app. **Never delete the app first** — deleting may delete your
    accounts. If the 7 days already passed and Keyring refuses to open, just
    Run again from Xcode; the data is still there as long as the app was not
    deleted.

---

## Android — free, permanent APK

EAS Build's free tier builds an installable `.apk` in the cloud. No Android
Studio needed. Free-tier builds queue behind paid builds, so a build can take
a while — that is normal.

1. Create a free Expo account at expo.dev (your sign-in, in a browser).
2. In `keyring/`: `npx eas-cli@latest login` and sign in with that account.
3. Start the build: `npx eas-cli@latest build -p android --profile preview`
   - `eas.json`'s `preview` profile sets `"buildType": "apk"`, which is what
     makes the result directly installable (the default `.aab` is only for
     the Play Store).
   - The first build asks about generating a signing key: let EAS create and
     store it. **That key is the app's identity.** Every future update must
     be signed with the same key, i.e. built from the same Expo account.
     Android refuses to install an update signed with a different key, and
     uninstalling to force it would delete your accounts.
   - If you lose access to that Expo account you lose the signing key: you
     would have to uninstall (losing accounts) to install a new build. Export
     a backup first, and keep the account recoverable.
4. When the build finishes, the terminal prints a download link (also on
   expo.dev under your project's Builds). Download the `.apk`.
5. Get the APK onto the phone (open the link on the phone, or copy the file
   over USB). Open it; Android asks to allow installs from that source
   ("install unknown apps") — allow it for that one app, then install.
6. **Updates:** run the same build command again from the same Expo account
   and install the new APK over the existing app. Never uninstall first.

Alternative without EAS (needs the Android SDK on your Mac):
`npx expo run:android --variant release` with the phone plugged in. You then
manage signing yourself; the same-key rule above still applies.

---

## Phone checklist — pass this before moving real accounts

Run these on the phone with the installed app (not Expo Go, not a simulator):

1. Add a **test** account (a secret you also have in another authenticator,
   or a test QR code). Confirm the 6-digit codes match the other authenticator
   for at least two consecutive 30-second windows.
2. Scan a real QR code with the camera: show a genuine 2FA setup QR (from a
   service you control, on another screen) and add it via Keyring's
   "Scan QR code". Grant the camera permission when asked, and confirm the
   imported account's codes match the service's expectations.
3. Settings → turn on "Require Face ID / fingerprint". Background the app for
   more than 30 seconds, return: Keyring must be locked and hide the codes;
   unlock with Face ID / Touch ID / passcode.
4. Settings → Backup & restore → export with a passphrase you wrote down.
   **Time the export:** start counting when you tap "Export backup" and stop
   when the share sheet appears; note the seconds (roughly 20–30 s is
   expected on a phone — if it is much longer, report it). Save the file
   somewhere you can reach from the phone (Files / Drive).
5. Delete the test account (confirm the dialog), then import the backup file
   with the same passphrase: "Imported 1, skipped 0 duplicates", and the codes
   match again.
6. Import the same file again with a **wrong** passphrase: "Wrong passphrase
   or damaged file", nothing imported, existing accounts untouched.
7. Android only: the recent-apps switcher shows a blank preview for Keyring.
   iOS only: screenshots still work (the blank preview is Android-only).
8. Leave the app installed for a day and reopen it: codes still there.
   (iPhone: also do one weekly Xcode re-run before trusting it long-term.)

Only after every step passes: add your real accounts one by one, check each
code against the service's own prompt or your old authenticator, then export
a fresh encrypted backup and store it safely. Keep the old authenticator
until you are confident.

---

## If something goes wrong

- **No `Keyring.xcworkspace` in `ios/`:** the CocoaPods step of prebuild didn't
  finish. Run `cd ios && pod install`, then open the workspace. If pod install
  crashes with a Unicode/encoding error (Macs whose shell locale is unset),
  run `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install` instead.
- **iPhone app won't open after a week:** re-run from Xcode over the existing
  app (step 10). Do not delete it.
- **Android "app not installed" / signature conflict on update:** the APK was
  signed with a different key. Do not uninstall to force it — export a backup
  from the installed app first if it still opens, then rebuild from the
  original Expo account.
- **Locked out of the backup passphrase:** there is no recovery. The backup
  file is useless without it; your accounts in the installed app are
  unaffected, so export a new backup with a passphrase you have stored.