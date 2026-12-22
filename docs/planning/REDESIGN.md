# Keyring: Stage 8, blue key tag redesign

The owner approved this design. Build it as written. If something here can't be done, or conflicts with the code, stop and ask instead of picking a different design.

The rules in `AGENTS.md` and `QODER_INSTRUCTIONS.md` still apply. Read the Expo SDK 58 docs (`https://docs.expo.dev/versions/v58.0.0/`) before using an Expo API.

## 1. Scope

**Change:** how every screen looks, where the buttons are, the toast messages, and the icon and launch screen background color.

**Do not change:**
- `src/storage.ts`, `src/totp.ts`, `src/backup.ts`, `src/lock.ts`, `src/types.ts`, or any existing test. New tests are fine.
- When the app locks, unlocks or asks for Face ID. In `app/_layout.tsx`, change the look of the cover and add the toast provider, nothing else.
- Storage keys, bundle ids, app name, permissions, scrypt settings.
- Validation rules, inline error wording, the delete confirmation dialog, export/import cancellation and temp file cleanup.
- The save queue in `app/index.tsx` (`persistOrder`, `saveChainRef`, `pendingSavesRef`, `moveGenerationRef`). Only its error message moves to a toast.

**No new dependencies.** Everything needed is installed: `expo-symbols` for icons, `react-native-reanimated` for motion, `react-native-safe-area-context` for insets.

## 2. Two security rules for this redesign

1. **Do not use React Native `Modal`, `@expo/ui` menus, or any other native popup for the account menu or the toast.** Those are drawn above the lock cover, so account names or codes could show while Keyring is locked or in the app switcher. Draw both as normal views inside the part of the tree that the cover hides.
2. **Toasts never contain a code, secret, `otpauth://` URI or passphrase.** Account names (issuer, or label when there is no issuer) are fine.

When the cover appears, close the account menu and clear any toast.

## 3. Colors

Replace the values in `src/components/use-colors.ts`. Every color in the app comes from here; no hex values in screens, except the lock and scan screens' fixed colors, which also live in this file as named constants.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `background` | `#E3ECFF` | `#081433` | Screen |
| `card` | `#FFFFFF` | `#15285A` | Tags, cards, menu, search box |
| `text` | `#0A1F4D` | `#F1F5FF` | Main text, codes |
| `muted` | `#4A5F8F` | `#AABDE8` | Secondary text, placeholders |
| `accent` | `#1D56E0` | `#8DB4FF` | Main buttons, ring, selected option |
| `onAccent` | `#FFFFFF` | `#081433` | Text and icons on `accent` |
| `soft` | `#D0DFFF` | `#1D3470` | Secondary buttons, ring track, pressed rows |
| `border` | `#CBDAFA` | `#2A4080` | Divider lines only |
| `inputBorder` | `#6B82B8` | `#6F8BCB` | Text field and unselected option outlines |
| `danger` | `#B3261E` | `#FFB4AB` | Errors, Delete |
| `ringWarning` | `#E89A00` | `#FFD54A` | Ring, last 10 seconds |
| `ringUrgent` | `#D92D20` | `#FF6B5E` | Ring, last 5 seconds |
| `toastBackground` | `#0A1F4D` | `#F1F5FF` | Toast |
| `toastText` | `#FFFFFF` | `#0A1F4D` | Toast |
| `toastSuccess` | `#8DB4FF` | `#1D56E0` | Toast success icon |
| `toastError` | `#FFB4AB` | `#B3261E` | Toast error icon |

Fixed colors, the same in light and dark:
- **Lock cover:** background `#1D56E0`, text and key `#FFFFFF`, Unlock button `#FFFFFF` with `#123A9C` text.
- **Scan screen:** background `#050B1C`, text `#FFFFFF`, buttons `#1D3470` with white text, frame `#8DB4FF`.

Today many buttons use a hard-coded `#FFFFFF` for text and spinners on `accent`. Change all of them to `onAccent`; white on the dark mode accent is unreadable.

## 4. Sizes and alignment

This section fixes the misaligned buttons the owner reported.

- **Side margin:** 16 on every screen. Header buttons, search box, tags, cards and full-width buttons outside cards share the same left and right edges.
- **Card padding:** 16. Everything inside a card lines up on that edge.
- **Gaps:** 12 between tags and cards, 8 between a field label and its field.
- **Corners:** cards 16, buttons 14, text fields and options 12. Tags: left corners 16, right corners 44.
- **Buttons:** at least 52 tall, full width of their container, text centered, 17 semibold.
- **Touch targets:** at least 44 x 44, including text-only buttons.
- **Text fields:** at least 48 tall, 1 px `inputBorder`, 16 text.
- **Type:** system font. Screen title 22 bold on Keyring and 20 semibold elsewhere, account name 17 semibold, body 16, secondary 14. Codes: 26 semibold, Menlo on iOS and monospace on Android.
- Use minimum heights, never fixed heights, on anything with text, so larger iPhone text sizes don't cut it off.
- No font characters as icons (`+`, `↑`, `↓`). Use `SymbolView`.

## 5. Shared components

Create these in `src/components/` and use them on every screen. Delete the per-screen button, input and card styles they replace.

- **`button.tsx`**: variants `primary` (`accent`/`onAccent`), `secondary` (`soft`/`text`), `danger` (transparent, 1 px `danger` outline, `danger` text). Optional icon left of the label, centered with it as a group. `busy` shows a spinner plus a label and keeps the same height. Pressed: opacity 0.8. Sets `accessibilityRole="button"` and `accessibilityState` for disabled and busy.
- **`icon-button.tsx`**: 44 x 44 circle with a centered 20 icon. Variants `soft` and `primary`. `accessibilityLabel` is required.
- **`icon.tsx`**: a wrapper around `SymbolView` that always passes both `ios` and `android` names. A plain string renders nothing on Android. Hide icons from screen readers; the button carries the label.
- **`card.tsx`** and **`text-field.tsx`** (label, field, optional error). `text-field` must pass through all `TextInput` props used today: `secureTextEntry`, autofill settings, keyboard types, accessibility labels.
- **`screen-header.tsx`**: see section 6.
- **`countdown-ring.tsx`**: see section 7.
- **`toast.tsx`**: see section 9.

Icons:

| Use | iOS | Android |
|---|---|---|
| Add | `plus` | `add` |
| Settings | `gearshape` | `settings` |
| Back | `chevron.left` | `arrow_back` |
| Search | `magnifyingglass` | `search` |
| Copy | `doc.on.doc` | `content_copy` |
| Edit | `pencil` | `edit` |
| Scan | `qrcode.viewfinder` | `qr_code_scanner` |
| Type key | `keyboard` | `keyboard` |
| Lock | `lock` | `lock` |
| Backup | `square.and.arrow.up` | `upload_file` |
| Opens a screen | `chevron.right` | `chevron_right` |
| Delete | `trash` | `delete` |
| Toast success / error | `checkmark.circle.fill` / `exclamationmark.circle.fill` | `check_circle` / `error` |

## 6. Header

Set `headerShown: false` on the Stack and use `ScreenHeader` on every screen and every state of it (loading, error, permission, confirm), so there is always a way back.

- Sits below the top safe area, 16 side margin, content 44 tall.
- **Keyring screen:** title left; Settings (`soft`) then Add (`primary`) on the right, 8 apart.
- **Other screens:** Back button left, then the title, 12 apart. Back calls `router.back()`, or `router.replace("/")` when `router.canGoBack()` is false.
- Titles: Keyring, Add account, Scan QR code, Account, Settings, Backup. Use `accessibilityRole="header"`.
- Swipe back on iPhone and the Android back button must still work.

Removing the native header affects existing code: `useHeaderHeight()` in `app/add.tsx` and `app/scan.tsx`, `scrollToFirstError` in `app/add.tsx`, every `contentInsetAdjustmentBehavior="automatic"`, and keyboard avoidance on Add, Account and Backup. Update and retest each: no double top gap, the first error scrolls into view, and the focused field stays above the keyboard. Add the bottom safe area to scroll content.

## 7. Keyring screen (`app/index.tsx`)

**Tag** (one per account): `card` background, minimum height 84, corners from section 4, 16 side padding, 8 above and below. Left to right: account name, label (when there is an issuer and the label isn't empty) and code stacked, 12 gap, then the countdown ring at the right edge. Names and labels are one line, cut with "…". The code stays on one line and shrinks to fit (`adjustsFontSizeToFit`), including 8-digit codes. Keep the current code spacing from `splitCode`. All tags look the same.

**Countdown ring:** 44 across, 4 thick, the hole filled with `background` so it looks like a hole in the tag. `soft` track, `accent` for the time left, emptying clockwise from the top. The time left turns `ringWarning` for the last 10 seconds and `ringUrgent` for the last 5, whatever the period. Build it from two clipped half circles that rotate; no SVG package. Drive it from the screen's existing one-second clock and `secondsRemaining(item.period, now)`, so accounts with other periods stay correct. No separate timer per tag. It replaces the bar. Hide it from screen readers.

**Tap:** copies the code, as now.

**Press and hold:** opens the account menu. The tag gets a 2 px `accent` outline and the rest of the screen dims.
- A `card` panel, radius 16, same width as the tag, 8 below it, or above it when there is no room below. It must always fit on screen, clear of the safe areas.
- Rows at least 48 tall, label left and icon right, `border` lines between: **Copy code**, **Edit**. Moving is done by dragging.
- Every row closes the menu and then acts. Tapping outside or pressing Android back also closes it.
- Dismiss the keyboard before measuring where the menu goes.

**Screen readers:** keep the tag's current label and value. Add `accessibilityActions` for Edit, Move up and Move down, because press and hold is hard to find with VoiceOver and dragging is hard to do with it. Leave out both Move actions while searching, Move up on the first account and Move down on the last. While the menu is open, screen readers must only reach the menu.

**Hint:** below the last tag, centered, 14 `muted`: "Press and hold an account to edit or move it." Hide it while searching.

**Search:** `card` background with a search icon; placeholder "Search accounts". Keep the clear button.

**Other states:** keep loading, "No accounts yet", "Couldn't read your accounts." with Retry, unreadable accounts, and "No matching accounts". Use the shared button at full width.

## 8. Other screens

**Add account:** two cards with an icon circle on the left, then title and hint: Scan QR code (`primary` circle), Enter key manually (`soft` circle). The manual form keeps every field, "Advanced options" and all behavior. "Advanced options" is a text button at least 44 tall whose text lines up with the field labels. Algorithm and digit options are equal width, at least 44 tall; selected is `accent`/`onAccent`. Expose the selected one with `accessibilityState`.

**Scan QR code:** camera behind, a centered square frame (about 240, 3 px, radius 24), the text "Point the camera at a setup QR code", and an "Enter key manually" button at the bottom that uses the existing `router.dismissTo` to `/add`. The frame is only a guide; don't limit where codes are detected. Text over the camera needs a dark backing so it is always readable. The scan error banner sits below the header. On the permission and confirm screens, "Enter key manually instead" and "Scan again" become full-width `secondary` buttons under the main one.

**Account:** one card with Issuer, Label and "The secret key can't be viewed or changed here." Save below it. "Delete account" (`danger`, trash icon) goes at the bottom of the screen, away from Save; when the content is taller than the screen it comes last, at least 32 below Save. Keep the confirmation dialog.

**Settings:** one card with two rows, at least 56 tall, with a `border` line between: lock icon, "Require Face ID or fingerprint", switch; then backup icon, "Backup and restore", chevron. Put the existing lock hints and errors under the first row.

**Backup:** Export and Import cards. Keep all current text, busy labels, warnings and the Cancel step. "Export backup" and "Import accounts" are `primary`; "Choose backup file…" and "Cancel" are `secondary`.

**Lock cover:** solid `#1D56E0` whenever the cover shows, including in the app switcher and while loading. When unlocking is possible, show the white key from `splash-icon.png`, "Keyring is locked", the current message, and a full-width Unlock button at the bottom, above the safe area. Show errors in white with the error icon, since red is unreadable on blue. Keep the no-passcode version. Status bar text is light on the lock cover and scan screen, and follows light/dark elsewhere.

## 9. Toasts

One `ToastProvider` in `app/_layout.tsx` with a `useToast()` hook: `showToast(message, "success" | "error")`. The toast view is a sibling after the Stack, inside the container that the lock cover hides. It must survive a screen closing, since most messages appear just after going back.

- **Look:** 16 from both sides, 16 above the bottom safe area, minimum height 52, radius 14. Icon left, message right (15 semibold, up to 3 lines).
- **Keyboard open:** sit 12 above the keyboard. People copy a code while still searching.
- **Timing:** success 2 seconds, error 5 seconds. A new toast replaces the old one and restarts the timer.
- **Motion:** in with 200 ms fade and 12 px slide up, out with 150 ms fade. With Reduce Motion on, fade only.
- **Touch:** never blocks taps (`pointerEvents="none"`).
- **Screen readers:** each toast is announced once on iPhone and Android, not twice.

| After | Message |
|---|---|
| Code copied, by tap or menu | `{name} code copied` |
| Copy failed | `Couldn't copy the code. Try again.` (error) |
| Account added, by scan or typing | `{name} added` |
| Account saved | `Changes saved` |
| Account deleted | `{name} deleted` |
| App lock turned on / off | `App lock is on` / `App lock is off` |
| Backup imported | `3 accounts imported` / `1 account imported` |
| Imported, some skipped | `3 accounts imported, 2 duplicates skipped` (`1 duplicate skipped`) |
| Imported, nothing new | `No new accounts. 2 duplicates skipped` |
| New order not saved | `Couldn't save the new order. Try again.` (error) |

Show a success toast only after the save, delete or copy has really finished. These replace the current "Copied" toast, the inline order error and the inline import success text.

**Stay inline, not toasts:** all form errors, wrong passphrase, partly finished or interrupted imports, "Backup file looks valid…", Face ID errors, and the note after export asking the owner to check that the file was saved. Never say "Backup saved"; the app can't know that.

## 10. Icon and launch screen

Change only the navy `#0F172A` background to `#1D56E0`. The white key keeps its exact shape, size and position.

- `icon.png`, `android-icon-background.png`, `favicon.png`: recolor the background. Recompute the blended edge pixels so there is no dark outline around the key. Keep sizes, and no transparency in `icon.png`.
- `app.json`: `android.adaptiveIcon.backgroundColor` and the splash `backgroundColor`.
- `splash-icon.png`, `android-icon-foreground.png`, `android-icon-monochrome.png`: leave as they are unless they contain navy pixels.
- Regenerate with `npx expo prebuild -p ios`, **without** `--clean`; `--clean` wipes the owner's Xcode signing. If that doesn't update the icon, stop and say so.

## 11. Check before reporting

1. `npx tsc --noEmit`, `npm run lint`, `npm test`, `npx expo-doctor`.
2. Add tests for the import message wording (singular, plural, skipped, nothing new).
3. Run on the iPhone simulator with **fake accounts only**, in light and dark. Take screenshots of: Keyring with 3 or more accounts, the menu on the first and last tag, Add with the form and advanced options open, Scan, Account, Settings, Backup, the lock cover, a success toast, an error toast, and a toast with the keyboard open.
4. On those screenshots, check that left and right edges line up and icons are centered.
5. Try a long account name, an account with no issuer, an 8-digit code, a 60-second account, no accounts, the largest accessibility text size, and a small iPhone.
6. With the menu open and again with a toast showing, open the app switcher: only the blue cover may be visible.
7. Check Android in an emulator if one is already set up. If not, say it wasn't tested.

Don't delete Keyring from the owner's phone or any simulator; deleting it can delete its accounts.

Commit in small steps, with this file in the first commit: shared components, screens, toasts, then icon. Don't push. Then stop and send the stage report from `QODER_INSTRUCTIONS.md`, with the commit ids, where the screenshots are, and anything skipped or untested.
