import * as LocalAuthentication from "expo-local-authentication";
import { Link, useFocusEffect } from "expo-router";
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

import { useColors } from "@/components/use-colors";
import { readLockSetting, writeLockSetting, type LockSetting } from "@/lock";

export default function SettingsScreen() {
  const colors = useColors();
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
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Require Face ID / fingerprint
          </Text>
          <Switch
            value={lockOn}
            onValueChange={(next) => void toggle(next)}
            disabled={busy || securityLevel === null || (noPasscode && !lockOn)}
            accessibilityLabel="Require Face ID or fingerprint"
            trackColor={{ true: colors.accent }}
          />
        </View>
        {lockOn ? (
          <Text style={[styles.hint, { color: colors.muted }]}>
            Keyring locks when it starts and after more than 30 seconds in the background.
          </Text>
        ) : null}
        {noPasscode && !lockOn ? (
          <Text style={[styles.hint, { color: colors.muted }]}>
            This device has no passcode or biometrics set up, so app lock can&apos;t be turned
            on. Add one in the Settings app first.
          </Text>
        ) : null}
        {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      </View>
      <Link href="/backup" asChild>
        <Pressable
          accessibilityRole="button"
          style={[styles.card, { backgroundColor: colors.card }]}
        >
          <Text style={[styles.rowLabel, { color: colors.accent }]}>Backup &amp; restore</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: 12, padding: 16, gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowLabel: { fontSize: 17, flexShrink: 1 },
  hint: { fontSize: 13 },
  error: { fontSize: 13 },
});