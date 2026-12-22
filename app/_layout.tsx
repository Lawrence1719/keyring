import * as LocalAuthentication from "expo-local-authentication";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from "expo-router";
import * as ScreenCapture from "expo-screen-capture";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Image,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  type AppStateStatus,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { ToastProvider } from "@/components/toast";
import {
  lockBackground,
  lockButton,
  lockButtonText,
  lockText,
} from "@/components/use-colors";
import {
  onLockSettingChanged,
  readLockSetting,
  setLockedState,
  shouldLock,
  type LockSetting,
} from "@/lock";

function authErrorMessage(error: string): string {
  switch (error) {
    case "user_cancel":
    case "app_cancel":
    case "system_cancel":
      return "Unlock cancelled. Your codes stay hidden.";
    case "passcode_not_set":
    case "not_enrolled":
    case "not_available":
      return "This device has no passcode or biometrics set up.";
    case "lockout":
      return "Too many attempts. Try again later.";
    default:
      return "Authentication failed. Try again.";
  }
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [settingLoaded, setSettingLoaded] = useState(false);
  const [locked, setLocked] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>(
    (AppState.currentState ?? "active") as AppStateStatus,
  );
  const [securityLevel, setSecurityLevel] = useState<LocalAuthentication.SecurityLevel | null>(
    null,
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const settingRef = useRef<LockSetting | null>(null);
  const lockedRef = useRef(false);
  const backgroundedAtRef = useRef<number | null>(null);
  const authenticatingRef = useRef(false);
  const promptedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void readLockSetting().then((value) => {
      if (cancelled) return;
      settingRef.current = value;
      setSettingLoaded(true);
      const lock = shouldLock({
        setting: value,
        coldStart: true,
        backgroundedAt: null,
        nowMs: Date.now(),
      });
      lockedRef.current = lock;
      setLockedState(lock);
      setLocked(lock);
      if (lock) setAuthError(null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      onLockSettingChanged(() => {
        void readLockSetting().then((value) => {
          settingRef.current = value;
        });
      }),
    [],
  );

  const refreshSecurity = useCallback(() => {
    LocalAuthentication.getEnrolledLevelAsync()
      .then(setSecurityLevel)
      .catch(() => setSecurityLevel(LocalAuthentication.SecurityLevel.NONE));
  }, []);

  useEffect(() => {
    refreshSecurity();
  }, [refreshSecurity]);

  // Android only: FLAG_SECURE blanks the recent-apps preview on every screen.
  // On iOS this would block screenshots, which we don't want.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void ScreenCapture.preventScreenCaptureAsync();
  }, []);

  const authenticate = useCallback(async () => {
    if (authenticatingRef.current) return;
    authenticatingRef.current = true;
    promptedRef.current = true;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Keyring",
        cancelLabel: "Cancel",
        fallbackLabel: "Use passcode",
      });
      if (result.success) {
        lockedRef.current = false;
        setLockedState(false);
        promptedRef.current = false;
        setLocked(false);
        setAuthError(null);
      } else {
        setAuthError(authErrorMessage(result.error));
      }
    } catch {
      setAuthError("Authentication failed. Try again.");
    } finally {
      authenticatingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      setAppState(next);
      if (next !== "active") {
        Keyboard.dismiss();
        if (next === "background") backgroundedAtRef.current = Date.now();
        return;
      }
      const backgroundedAt = backgroundedAtRef.current;
      backgroundedAtRef.current = null;
      refreshSecurity();
      const lock = shouldLock({
        setting: settingRef.current,
        coldStart: false,
        backgroundedAt,
        nowMs: Date.now(),
      });
      if (lock && !lockedRef.current) {
        lockedRef.current = true;
        setLockedState(true);
        setLocked(true);
        setAuthError(null);
      }
    });
    return () => subscription.remove();
  }, [refreshSecurity]);

  useEffect(() => {
    if (!settingLoaded || !locked || appState !== "active") return;
    if (promptedRef.current || securityLevel === null) return;
    if (securityLevel === LocalAuthentication.SecurityLevel.NONE) return;
    const timer = setTimeout(() => void authenticate(), 0);
    return () => clearTimeout(timer);
  }, [settingLoaded, locked, appState, securityLevel, authenticate]);

  const covered = !settingLoaded || locked || appState !== "active";
  const showLockUI = covered && settingLoaded && locked && appState === "active";
  const noPasscode = securityLevel === LocalAuthentication.SecurityLevel.NONE;

  useEffect(() => {
    if (covered) Keyboard.dismiss();
  }, [covered]);

  useEffect(() => {
    if (!covered) return;
    const subscription = Keyboard.addListener("keyboardDidShow", () => Keyboard.dismiss());
    return () => subscription.remove();
  }, [covered]);

  return (
    <View style={styles.root}>
      <StatusBar style={covered || pathname === "/scan" ? "light" : "auto"} />
      <View
        style={styles.root}
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
      >
        <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
          <ToastProvider hidden={covered} locked={locked}>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" options={{ title: "Keyring" }} />
              <Stack.Screen name="add" options={{ title: "Add account" }} />
              <Stack.Screen name="scan" options={{ title: "Scan QR code" }} />
              <Stack.Screen name="account/[id]" options={{ title: "Account" }} />
              <Stack.Screen name="settings" options={{ title: "Settings" }} />
              <Stack.Screen name="backup" options={{ title: "Backup" }} />
              <Stack.Screen name="import-google" options={{ title: "Google Authenticator" }} />
            </Stack>
          </ToastProvider>
        </ThemeProvider>
      </View>
      {covered ? (
        <View
          style={[styles.cover, { backgroundColor: lockBackground }]}
          accessibilityViewIsModal={true}
        >
          {showLockUI ? (
            <>
              <View style={styles.lockContent}>
                <Image
                  source={require("../assets/images/splash-icon.png")}
                  style={styles.lockKey}
                  resizeMode="contain"
                  accessibilityElementsHidden={true}
                  importantForAccessibility="no-hide-descendants"
                />
                <Text style={[styles.lockTitle, { color: lockText }]}>Keyring is locked</Text>
                {noPasscode ? (
                  <Text style={[styles.lockMessage, { color: lockText }]}>
                    Set a device passcode in the Settings app, then come back to unlock Keyring.
                  </Text>
                ) : (
                  <Text style={[styles.lockMessage, { color: lockText }]}>
                    Authenticate to see your codes.
                  </Text>
                )}
                {authError ? (
                  <View style={styles.lockErrorRow}>
                    <Icon name="error" color={lockText} />
                    <Text style={[styles.lockError, { color: lockText }]}>{authError}</Text>
                  </View>
                ) : null}
              </View>
              {noPasscode ? null : (
                <View style={[styles.unlockWrap, { bottom: insets.bottom + 16 }]}>
                  <Button
                    label="Unlock"
                    accessibilityLabel="Unlock Keyring"
                    background={lockButton}
                    foreground={lockButtonText}
                    onPress={() => {
                      setAuthError(null);
                      void authenticate();
                    }}
                  />
                </View>
              )}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  lockContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  lockKey: { width: 96, height: 96 },
  lockTitle: { fontSize: 22, fontWeight: "700" },
  lockMessage: { fontSize: 15, textAlign: "center" },
  lockErrorRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  lockError: { fontSize: 14, textAlign: "center", flexShrink: 1 },
  unlockWrap: { position: "absolute", left: 16, right: 16 },
});