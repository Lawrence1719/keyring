import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { mergeImportedAccounts } from "@/backup";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { useToast } from "@/components/toast";
import {
  scanBackground,
  scanButton,
  scanDanger,
  scanFrame,
  scanMuted,
  scanText,
  useColors,
} from "@/components/use-colors";
import type { ImportedAccount } from "@/google-import";
import { importSummary } from "@/messages";

export function ImportReview({
  accounts,
  unsupported,
  parts,
  addedParts,
  notes = [],
  scan = false,
  onCancel,
}: {
  accounts: ImportedAccount[];
  unsupported: { name: string; reason: string }[];
  parts: number;
  addedParts: number;
  notes?: string[];
  scan?: boolean;
  onCancel: () => void;
}) {
  const colors = useColors();
  const showToast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = scan ? scanText : colors.text;
  const muted = scan ? scanMuted : colors.muted;
  const danger = scan ? scanDanger : colors.danger;
  const complete = addedParts >= parts && unsupported.length === 0;

  async function save() {
    if (saving || accounts.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const result = await mergeImportedAccounts(accounts);
      const counts = `Imported ${result.imported}, skipped ${result.skipped} duplicates.`;
      if (result.locked) {
        setError(
          `${counts} The app locked while importing. Unlock Keyring and import again to finish.`,
        );
        return;
      }
      if (result.incomplete) {
        setError(`${counts} Saving failed partway. Import again to finish the rest.`);
        return;
      }
      showToast(importSummary(result.imported, result.skipped), "success");
      router.dismissTo("/");
      if (complete) {
        // UIKit drops an alert presented mid-pop; wait for the navigation to settle.
        setTimeout(() => {
          Alert.alert(
            "Check before you delete anything",
            "Compare the codes with Google Authenticator. Then delete the screenshots from Files, Photos and Recently Deleted.",
            [{ text: "OK" }],
          );
        }, 600);
      }
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={[styles.card, scan && { backgroundColor: scanButton }]}>
      {accounts.length > 0 ? (
        <Text style={[styles.title, { color: text }]}>
          Import {accounts.length} {accounts.length === 1 ? "account" : "accounts"}?
        </Text>
      ) : null}

      {notes.map((note) => (
        <Text key={note} style={[styles.note, { color: danger }]}>
          {note}
        </Text>
      ))}

      {addedParts < parts ? (
        <Text style={[styles.hint, { color: muted }]}>
          This export has {parts} QR codes and you&apos;ve added {addedParts}. You can import
          these now and add the rest after.
        </Text>
      ) : null}

      {accounts.length > 0 ? (
        <View style={styles.list}>
          {accounts.map((account, index) => (
            <View key={`${account.issuer}|${account.label}|${index}`} style={styles.row}>
              <Text style={[styles.name, { color: text }]} numberOfLines={2}>
                {account.issuer || account.label}
              </Text>
              {account.issuer ? (
                <Text style={[styles.label, { color: muted }]} numberOfLines={2}>
                  {account.label}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {unsupported.length > 0 ? (
        <View style={styles.unsupported}>
          <Text style={[styles.unsupportedTitle, { color: text }]}>
            These can&apos;t be imported:
          </Text>
          {unsupported.map((entry, index) => (
            <View key={`${entry.name}|${index}`} style={styles.row}>
              <Text style={[styles.name, { color: text }]} numberOfLines={2}>
                {entry.name}
              </Text>
              <Text style={[styles.label, { color: muted }]}>{entry.reason}</Text>
            </View>
          ))}
          <Text style={[styles.hint, { color: muted }]}>Keep them in Google Authenticator.</Text>
        </View>
      ) : null}

      {error ? <Text style={[styles.note, { color: danger }]}>{error}</Text> : null}

      {accounts.length > 0 ? (
        <Button
          label="Import accounts"
          busy={saving}
          busyLabel="Importing…"
          background={scan ? scanFrame : undefined}
          foreground={scan ? scanBackground : undefined}
          onPress={() => void save()}
        />
      ) : null}
      <Button
        label="Cancel"
        variant="secondary"
        disabled={saving}
        background={scan ? scanBackground : undefined}
        foreground={scan ? scanText : undefined}
        onPress={onCancel}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { fontSize: 17, fontWeight: "700" },
  hint: { fontSize: 14 },
  note: { fontSize: 14 },
  list: { gap: 10 },
  row: { gap: 2 },
  name: { fontSize: 16, fontWeight: "600" },
  label: { fontSize: 14 },
  unsupported: { gap: 10 },
  unsupportedTitle: { fontSize: 15, fontWeight: "600" },
});