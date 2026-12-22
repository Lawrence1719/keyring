# Keyring logo: hexagon key

The owner chose a new logo: a white key with a hexagon head on the app's blue, `#1D56E0`. The final artwork is in `logo/`. Use these files as they are. Don't redraw, resize, recolor or recompress them.

Follow `AGENTS.md` and `QODER_INSTRUCTIONS.md`. Do this only after the Stage 8 fixes are committed.

## Steps

1. Move these five files from `logo/` into `assets/images/`, replacing the old files with the same names:

| File | Size | Used for |
|---|---|---|
| `icon.png` | 1024 x 1024, no transparency | iPhone icon and default icon |
| `splash-icon.png` | 1024 x 1024, transparent | Opening screen and lock screen |
| `android-icon-foreground.png` | 1024 x 1024, transparent | Android icon, already inside the safe area |
| `android-icon-monochrome.png` | 1024 x 1024, transparent | Android themed icon |
| `favicon.png` | 48 x 48 | Web |

2. Keep `logo/logo.svg` as the master drawing. `android-icon-background.png` stays as it is.
3. Don't change `app.json`, screens or other code. The file names, the blue and the display sizes (76 on the opening screen, 96 on the lock screen) all stay the same.
4. Run `npx expo prebuild -p ios` **without** `--clean`, which would wipe the owner's Xcode signing. Confirm that `AppIcon.appiconset` and `SplashScreenLogo.imageset` in `ios/Keyring/Images.xcassets` contain the new key. If they don't, stop and say so.
5. Don't delete Keyring from any phone or simulator; that can delete its accounts. Install over the existing app. iOS can keep showing an old icon or opening screen for a while. If it does, restart the simulator, and report it if it's still old.

## Check

- Screenshots from a Release build in the simulator: the Home Screen icon, the opening screen, and the lock screen in light and dark.
- The key is centered, with no dark or jagged edge, and the old round key appears nowhere.
- If an Android emulator is available, a screenshot of the icon there. If not, say Android wasn't tested.
- Typecheck, lint and all tests pass.

Commit `LOGO.md`, `logo/logo.svg` and the new images together. Leave `GOOGLE_IMPORT.md` out of this commit. Don't push. Then report with the commit id and screenshot locations, and stop.
