import * as LocalAuthentication from "expo-local-authentication";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card } from "@/components/card";
import { Icon } from "@/components/icon";
import { ScreenHeader } from "@/components/screen-header";
import { useToast } from "@/components/toast";
import { useColors } from "@/components/use-colors";
import { readLockSetting, writeLockSetting, type LockSetting } from "@/lock";

export default function SettingsScreen() {
  const colors = useColors();
  const showToast = useToast();
  const insets = useSafeAreaInsets();
  const [setting, setSetting] = useState<LockSetting | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [securityLevel, setSecurityLevel] =
    useState<LocalAuthentication.SecurityLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void readLockSetting().then((value) => {
        if (cancelled) return;
        setSetting(value);
        setLoaded(true);
      });
      LocalAuthentication.getEnrolledLevelAsync()
        .then((level) => {
          if (!cancelled) setSecurityLevel(level);
        })
        .catch(() => {
          if (!cancelled) setSecurityLevel(LocalAuthentication.SecurityLevel.NONE);
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const lockOn = setting !== "off";
  const noPasscode = securityLevel === LocalAuthentication.SecurityLevel.NONE;

  async function toggle(next: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: next ? "Turn on app lock" : "Turn off app lock",
        cancelLabel: "Cancel",
        fallbackLabel: "Use passcode",
      });
      if (!result.success) {
        setError("Authentication didn't succeed, so the setting is unchanged.");
        return;
      }
      await writeLockSetting(next ? "on" : "off");
      setSetting(next ? "on" : "off");
      showToast(next ? "App lock is on" : "App lock is off", "success");
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Settings" />
      {!loaded ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <Icon name="lock" color={colors.muted} />
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                Require Face ID or fingerprint
              </Text>
              <View style={styles.switchWrap}>
                <Switch
                  value={lockOn}
                  onValueChange={(next) => void toggle(next)}
                  disabled={busy || securityLevel === null || (noPasscode && !lockOn)}
                  accessibilityLabel="Require Face ID or fingerprint"
                  trackColor={{ true: colors.accent }}
                />
              </View>
            </View>
            {lockOn || (noPasscode && !lockOn) || error ? (
              <View style={styles.rowNotes}>
                {lockOn ? (
                  <Text style={[styles.hint, { color: colors.muted }]}>
                    Keyring locks when it starts and after more than 30 seconds in the
                    background.
                  </Text>
                ) : null}
                {noPasscode && !lockOn ? (
                  <Text style={[styles.hint, { color: colors.muted }]}>
                    This device has no passcode or biometrics set up, so app lock can&apos;t
                    be turned on. Add one in the Settings app first.
                  </Text>
                ) : null}
                {error ? (
                  <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
                ) : null}
              </View>
            ) : null}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Backup and restore"
              onPress={() => router.push("/backup")}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Icon name="backup" color={colors.muted} />
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                Backup and restore
              </Text>
              <Icon name="chevron" color={colors.muted} />
            </Pressable>
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 12 },
  card: { padding: 0, overflow: "hidden" },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  rowLabel: { fontSize: 16, flex: 1 },
  // The native switch draws at the top of its layout box on iOS; stretching a
  // wrapper and centering inside it keeps the switch level with the row label.
  switchWrap: { alignSelf: "stretch", justifyContent: "center" },
  rowNotes: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  hint: { fontSize: 14 },
  error: { fontSize: 14 },
  divider: { height: 1 },
  pressed: { opacity: 0.8 },
});