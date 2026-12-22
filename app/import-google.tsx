import { scanFromURLAsync, type BarcodeScanningResult } from "expo-camera";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ImportReview } from "@/components/import-review";
import { ScreenHeader } from "@/components/screen-header";
import { useColors } from "@/components/use-colors";
import { parseGoogleExport, type ImportedAccount } from "@/google-import";
import { isLocked } from "@/lock";

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const LOCKED_NOTE = "Keyring locked while choosing images. Unlock Keyring and choose again.";

type Review = {
  accounts: ImportedAccount[];
  unsupported: { name: string; reason: string }[];
  parts: number;
  addedParts: number;
  notes: string[];
};

export default function ImportGoogleScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [introError, setIntroError] = useState<string | null>(null);
  const copiesRef = useRef<File[]>([]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        for (const file of copiesRef.current) {
          try {
            file.delete();
          } catch {
            // already gone
          }
        }
        copiesRef.current = [];
      };
    }, []),
  );

  async function chooseImages() {
    if (busy) return;
    setIntroError(null);
    setBusy(true);
    const copies: File[] = [];
    copiesRef.current = copies;
    try {
      let result;
      try {
        result = await DocumentPicker.getDocumentAsync({
          type: "image/*",
          multiple: true,
          copyToCacheDirectory: true,
        });
      } catch {
        setIntroError("Couldn't open the file picker.");
        return;
      }
      if (result.canceled) return;
      for (const asset of result.assets) copies.push(new File(asset.uri));
      if (isLocked()) {
        setIntroError(LOCKED_NOTE);
        return;
      }

      const accounts: ImportedAccount[] = [];
      const unsupported: { name: string; reason: string }[] = [];
      const notes: string[] = [];
      const seenData = new Set<string>();
      const seenParts = new Set<number>();
      let parts = 1;
      for (let i = 0; i < result.assets.length; i += 1) {
        const n = i + 1;
        if (copies[i].size > MAX_IMAGE_BYTES) {
          notes.push(`Image ${n} is over 20 MB and was skipped.`);
          continue;
        }
        let scanned: BarcodeScanningResult[];
        try {
          scanned = await scanFromURLAsync(result.assets[i].uri, ["qr"]);
        } catch {
          scanned = [];
        }
        const data = scanned.find((entry) => entry.data.trim())?.data.trim();
        if (!data) {
          notes.push(
            `No QR code found in image ${n}. Use the full screenshot, not a cropped or blurry one.`,
          );
          continue;
        }
        if (seenData.has(data)) continue;
        seenData.add(data);
        if (!/^otpauth-migration:\/\//i.test(data)) {
          notes.push(`Image ${n} is not a Google Authenticator export code.`);
          continue;
        }
        let parsed;
        try {
          parsed = parseGoogleExport(data);
        } catch (error) {
          notes.push(`Image ${n}: ${(error as Error).message}`);
          continue;
        }
        accounts.push(...parsed.accounts);
        unsupported.push(...parsed.unsupported);
        parts = Math.max(parts, parsed.parts);
        seenParts.add(parsed.part);
      }

      if (accounts.length === 0 && unsupported.length === 0) {
        setIntroError(notes.length > 0 ? notes.join("\n") : "No accounts found in these images.");
        return;
      }
      if (isLocked()) {
        setIntroError(LOCKED_NOTE);
        return;
      }
      setReview({ accounts, unsupported, parts, addedParts: seenParts.size, notes });
    } finally {
      for (const file of copies) {
        try {
          file.delete();
        } catch {
          // already gone
        }
      }
      copiesRef.current = [];
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Google Authenticator" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        {review ? (
          <ImportReview
            accounts={review.accounts}
            unsupported={review.unsupported}
            parts={review.parts}
            addedParts={review.addedParts}
            notes={review.notes}
            onCancel={() => setReview(null)}
          />
        ) : (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>How to export</Text>
            <View style={styles.steps}>
              {[
                "In Google Authenticator, open the menu and choose Transfer accounts, then Export accounts.",
                "Take a screenshot of the QR code. If there is more than one, take one of each.",
                Platform.OS === "ios"
                  ? "Save the screenshots to the Files app, under On My iPhone."
                  : "Save the screenshots on this phone.",
                "Come back here and choose them.",
              ].map((step, index) => (
                <View key={step} style={styles.step}>
                  <Text style={[styles.stepNumber, { color: colors.accent }]}>{index + 1}.</Text>
                  <Text style={[styles.stepText, { color: colors.text }]}>{step}</Text>
                </View>
              ))}
            </View>
            <Text style={[styles.warning, { color: colors.danger }]}>
              These QR codes contain the keys to all your accounts. Don&apos;t send them to
              anyone, and delete the screenshots when you&apos;re done.
            </Text>
            {introError ? (
              <Text style={[styles.error, { color: colors.danger }]}>{introError}</Text>
            ) : null}
            <Button
              label="Choose screenshots"
              busy={busy}
              busyLabel="Reading images…"
              onPress={() => void chooseImages()}
            />
            <Button
              label="Scan with camera instead"
              variant="secondary"
              disabled={busy}
              onPress={() => router.push("/scan")}
            />
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  card: { gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: "700" },
  steps: { gap: 10 },
  step: { flexDirection: "row", gap: 8 },
  stepNumber: { fontSize: 15, fontWeight: "700" },
  stepText: { fontSize: 15, flex: 1 },
  warning: { fontSize: 14, fontWeight: "600" },
  error: { fontSize: 14 },
});