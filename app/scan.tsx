import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import * as Linking from "expo-linking";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ImportReview } from "@/components/import-review";
import { ScreenHeader } from "@/components/screen-header";
import { useToast } from "@/components/toast";
import {
  scanBackground,
  scanButton,
  scanDanger,
  scanFrame,
  scanMuted,
  scanScrim,
  scanText,
} from "@/components/use-colors";
import { parseGoogleExport, type GoogleExport } from "@/google-import";
import { addAccount } from "@/storage";
import { parseOtpauthUri } from "@/totp";
import type { Account } from "@/types";

type PendingAccount = Omit<Account, "id" | "createdAt">;

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [cameraAvailable, setCameraAvailable] = useState<boolean | null>(
    Platform.OS === "web" ? null : true,
  );
  const [cameraFailed, setCameraFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pending, setPending] = useState<PendingAccount | null>(null);
  const [exportReview, setExportReview] = useState<GoogleExport | null>(null);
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
      let parsed: GoogleExport;
      try {
        parsed = parseGoogleExport(data);
      } catch (error) {
        setScanError((error as Error).message);
        return;
      }
      handledRef.current = true;
      setScanError(null);
      setExportReview(parsed);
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
      showToast(`${pending.issuer || pending.label} added`, "success");
      router.dismissTo("/");
    } catch (error) {
      setSaveError((error as Error).message);
      setSaving(false);
    }
  }

  function enterManually() {
    router.dismissTo({ pathname: "/add", params: { manual: "1" } });
  }

  let body: ReactNode;
  if (!permission || cameraAvailable === null) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={scanFrame} />
      </View>
    );
  } else if (!cameraAvailable || cameraFailed) {
    body = (
      <View style={styles.center}>
        <Text style={styles.message}>
          {cameraFailed
            ? "Couldn't start the camera."
            : "No camera is available on this device."}
        </Text>
        <Button
          label="Enter key manually"
          background={scanButton}
          foreground={scanText}
          onPress={enterManually}
        />
      </View>
    );
  } else if (!permission.granted) {
    body = (
      <View style={styles.center}>
        <Text style={styles.message}>
          Keyring needs the camera to scan setup QR codes. Nothing is recorded
          or sent anywhere.
        </Text>
        {permission.canAskAgain ? (
          <Button
            label="Allow camera"
            background={scanFrame}
            foreground={scanBackground}
            onPress={requestPermission}
          />
        ) : (
          <Button
            label="Open Settings"
            background={scanFrame}
            foreground={scanBackground}
            onPress={() => Linking.openSettings()}
          />
        )}
        <Button
          label="Enter key manually instead"
          variant="secondary"
          background={scanButton}
          foreground={scanText}
          onPress={enterManually}
        />
      </View>
    );
  } else if (exportReview) {
    body = (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.confirmContent, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        <ImportReview
          accounts={exportReview.accounts}
          unsupported={exportReview.unsupported}
          parts={exportReview.parts}
          addedParts={1}
          scan
          onCancel={() => {
            setExportReview(null);
            handledRef.current = false;
          }}
        />
      </ScrollView>
    );
  } else if (pending) {
    body = (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.confirmContent, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Card style={[styles.confirmCard, { backgroundColor: scanButton }]}>
          <Text style={[styles.confirmTitle, { color: scanText }]}>Add this account?</Text>
          <Text style={[styles.issuer, { color: scanText }]} numberOfLines={2}>
            {pending.issuer || pending.label}
          </Text>
          {pending.issuer ? (
            <Text style={[styles.label, { color: scanMuted }]} numberOfLines={2}>
              {pending.label}
            </Text>
          ) : null}
          <Text style={[styles.details, { color: scanMuted }]}>
            {pending.algorithm} · {pending.digits} digits · {pending.period}s
          </Text>
          {saveError ? (
            <Text style={[styles.error, { color: scanDanger }]}>{saveError}</Text>
          ) : null}
          <Button
            label="Save account"
            busy={saving}
            busyLabel="Saving…"
            background={scanFrame}
            foreground={scanBackground}
            onPress={() => void save()}
          />
          <Button
            label="Scan again"
            variant="secondary"
            background={scanBackground}
            foreground={scanText}
            disabled={saving}
            onPress={scanAgain}
          />
        </Card>
      </ScrollView>
    );
  } else {
    body = (
      <View style={styles.screen}>
        {focused ? (
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleScan}
            onMountError={() => setCameraFailed(true)}
          />
        ) : null}
        <View style={styles.frameWrap} pointerEvents="none">
          <View style={[styles.frame, { borderColor: scanFrame }]} />
        </View>
        {scanError ? (
          <View style={[styles.errorBanner, { backgroundColor: scanButton }]}>
            <Text style={[styles.error, { color: scanDanger }]}>{scanError}</Text>
          </View>
        ) : null}
        <View
          style={[styles.bottom, { bottom: insets.bottom + 16 }]}
          pointerEvents="box-none"
        >
          <View style={[styles.hintWrap, { backgroundColor: scanScrim }]} pointerEvents="none">
            <Text style={styles.hint}>Point the camera at a setup QR code</Text>
          </View>
          <Button
            label="Enter key manually"
            background={scanButton}
            foreground={scanText}
            onPress={enterManually}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: scanBackground }]}>
      <ScreenHeader title="Scan QR code" scan />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: 12, padding: 16 },
  camera: { flex: 1 },
  message: { fontSize: 17, textAlign: "center", color: scanText },
  frameWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  frame: { width: 240, height: 240, borderWidth: 3, borderRadius: 24 },
  errorBanner: {
    position: "absolute",
    top: 8,
    left: 16,
    right: 16,
    borderRadius: 12,
    padding: 12,
  },
  error: { fontSize: 14 },
  bottom: { position: "absolute", left: 16, right: 16, gap: 12 },
  hintWrap: { borderRadius: 12, padding: 12 },
  hint: { color: scanText, fontSize: 15, textAlign: "center" },
  confirmContent: { padding: 16 },
  confirmCard: { gap: 12 },
  confirmTitle: { fontSize: 17, fontWeight: "700" },
  issuer: { fontSize: 20, fontWeight: "700" },
  label: { fontSize: 15 },
  details: { fontSize: 14 },
});