import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import * as Linking from "expo-linking";
import { router, useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/components/use-colors";
import { addAccount } from "@/storage";
import { parseOtpauthUri } from "@/totp";
import type { Account } from "@/types";

type PendingAccount = Omit<Account, "id" | "createdAt">;

export default function ScanScreen() {
  const colors = useColors();
  const headerHeight = useHeaderHeight();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [cameraAvailable, setCameraAvailable] = useState<boolean | null>(
    Platform.OS === "web" ? null : true,
  );
  const [cameraFailed, setCameraFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pending, setPending] = useState<PendingAccount | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const handledRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    CameraView.isAvailableAsync()
      .then(setCameraAvailable)
      .catch(() => setCameraAvailable(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  function handleScan(result: BarcodeScanningResult) {
    if (handledRef.current) return;
    const data = result.data;
    if (data.trim().toLowerCase().startsWith("otpauth-migration://")) {
      setScanError("Import from Google Authenticator isn't supported yet.");
      return;
    }
    let parsed: PendingAccount;
    try {
      parsed = parseOtpauthUri(data);
    } catch (error) {
      setScanError((error as Error).message);
      return;
    }
    handledRef.current = true;
    setScanError(null);
    setSaveError(null);
    setPending(parsed);
  }

  function scanAgain() {
    handledRef.current = false;
    setPending(null);
    setScanError(null);
    setSaveError(null);
  }

  async function save() {
    if (!pending || saving) return;
    setSaving(true);
    try {
      await addAccount(pending);
      router.dismissTo("/");
    } catch (error) {
      setSaveError((error as Error).message);
      setSaving(false);
    }
  }

  if (!permission || cameraAvailable === null) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!cameraAvailable || cameraFailed) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.message, { color: colors.text }]}>
          {cameraFailed
            ? "Couldn't start the camera."
            : "No camera is available on this device."}
        </Text>
        <Pressable
          accessibilityRole="button"
          style={[styles.button, { backgroundColor: colors.accent }]}
          onPress={() => router.dismissTo({ pathname: "/add", params: { manual: "1" } })}
        >
          <Text style={styles.buttonText}>Enter key manually</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.message, { color: colors.text }]}>
          Keyring needs the camera to scan setup QR codes. Nothing is recorded
          or sent anywhere.
        </Text>
        {permission.canAskAgain ? (
          <Pressable
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: colors.accent }]}
            onPress={requestPermission}
          >
            <Text style={styles.buttonText}>Allow camera</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: colors.accent }]}
            onPress={() => Linking.openSettings()}
          >
            <Text style={styles.buttonText}>Open Settings</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.dismissTo({ pathname: "/add", params: { manual: "1" } })}
        >
          <Text style={[styles.link, { color: colors.accent }]}>
            Enter key manually instead
          </Text>
        </Pressable>
      </View>
    );
  }

  if (pending) {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.confirmContent}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.confirmCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.confirmTitle, { color: colors.text }]}>
            Add this account?
          </Text>
          <Text style={[styles.issuer, { color: colors.text }]} numberOfLines={2}>
            {pending.issuer || pending.label}
          </Text>
          {pending.issuer ? (
            <Text style={[styles.label, { color: colors.muted }]} numberOfLines={2}>
              {pending.label}
            </Text>
          ) : null}
          <Text style={[styles.details, { color: colors.muted }]}>
            {pending.algorithm} · {pending.digits} digits · {pending.period}s
          </Text>
          {saveError ? (
            <Text style={[styles.error, { color: colors.danger }]}>{saveError}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: colors.accent }]}
            onPress={save}
            disabled={saving}
          >
            <Text style={styles.buttonText}>
              {saving ? "Saving…" : "Save account"}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={scanAgain} disabled={saving}>
            <Text style={[styles.link, { color: colors.accent }]}>Scan again</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {focused ? (
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={handleScan}
          onMountError={() => setCameraFailed(true)}
        />
      ) : null}
      {scanError ? (
        <View
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.card,
              top: Platform.OS === "ios" ? headerHeight + 16 : 16,
            },
          ]}
        >
          <Text style={[styles.error, { color: colors.danger }]}>{scanError}</Text>
        </View>
      ) : null}
      <View style={styles.hintWrap} pointerEvents="none">
        <Text style={styles.hint}>Point the camera at a setup QR code</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  camera: { flex: 1 },
  message: { fontSize: 17, textAlign: "center" },
  button: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  link: { fontSize: 15, paddingVertical: 12 },
  confirmContent: { padding: 16 },
  confirmCard: { borderRadius: 12, padding: 16, gap: 8 },
  confirmTitle: { fontSize: 17, fontWeight: "700" },
  issuer: { fontSize: 20, fontWeight: "700" },
  label: { fontSize: 15 },
  details: { fontSize: 14 },
  error: { fontSize: 14 },
  errorBanner: {
    position: "absolute",
    left: 16,
    right: 16,
    borderRadius: 12,
    padding: 12,
  },
  hintWrap: { position: "absolute", bottom: 40, left: 16, right: 16 },
  hint: {
    color: "#FFFFFF",
    fontSize: 15,
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});