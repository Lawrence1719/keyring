# Keyring

A personal two-factor authenticator (TOTP) app built with Expo and React Native. It works offline, has no sign-up, and keeps your accounts on your phone.

<p>
  <img src="docs/screenshots/light.png" width="280" alt="Keyring account list in light mode, with blue countdown rings">
  <img src="docs/screenshots/dark.png" width="280" alt="Keyring account list in dark mode, with yellow countdown rings">
</p>

The accounts in these screenshots are fake.

## Features

- **Time-based codes** that follow RFC 6238: SHA-1, SHA-256 and SHA-512, with 6 to 8 digits
- **Add accounts** by scanning a QR code or typing the setup key
- **Import from Google Authenticator** using its export QR codes
- **Countdown ring** that turns from blue to yellow to red as a code runs out
- **Tap to copy**, hold for a menu, or hold and drag to reorder
- **Optional lock** with Face ID, fingerprint or the device passcode
- **Encrypted backups** protected by a passphrase
- **Light and dark mode**

## Security

- Accounts are stored with `expo-secure-store` (the Keychain on iOS).
- The app has no server, no analytics and no network requests of its own.
- Backups are encrypted with XChaCha20-Poly1305, using a key made from your passphrase with scrypt.
- A lost backup passphrase can't be recovered.
- On Android, the app asks the system to block screenshots.

This is a personal project and has not had an independent security audit. Keep recovery codes for your important accounts, and don't make Keyring the only place your accounts are stored.

## Status

Keyring runs on an iPhone. The Android version is set up but has not been tested on a device yet.

## Run it

You need Node.js, plus Xcode for iOS or the Android SDK for Android.

```bash
npm install
npx expo run:ios
```

Use `npx expo run:android` for Android. To install it on your own phone for free, follow [the install guide](docs/INSTALL.md). Use your own bundle identifier in `app.json`.

> **Deleting the app can delete its accounts.** Export a backup first.

## Checks

```bash
npm test
npm run lint
npx tsc --noEmit
```

## Built with

Expo SDK 58, React Native, TypeScript, Expo Router, Reanimated, Gesture Handler, `otpauth` and the `noble` cryptography libraries.

| Folder | What's inside |
|---|---|
| `app/` | Screens and navigation |
| `src/` | Codes, storage, backup, lock and import logic, plus components |
| `__tests__/` | Unit tests |
| `assets/` | App icons, splash image and the logo |
| `plugins/` | Expo config plugin for the iOS status bar |
| `docs/` | Install guide, screenshots and planning notes |

## License

[MIT](LICENSE)
