import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  MAX_BACKUP_BYTES,
  backupFileName,
  mergeImportedAccounts,
  openBackup,
  parseBackupFile,
  sealAccounts,
  type BackupEnvelope,
} from "@/backup";
import { useColors } from "@/components/use-colors";
import { isLocked } from "@/lock";
import { listAccounts } from "@/storage";

type Busy = "encrypt" | "share" | "pick" | "decrypt" | null;

const BUSY_LABEL: Record<Exclude<Busy, null>, string> = {
  encrypt: "Encrypting… this can take about 30 seconds. Keep Keyring open.",
  share: "Sharing…",
  pick: "Opening…",
  decrypt: "Decrypting… this can take about 30 seconds. Keep Keyring open.",
};

function confirmUnreadable(count: number): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Some accounts can't be read",
      `${count} account${count === 1 ? "" : "s"} couldn't be read and won't be in the backup. Export anyway?`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Export", onPress: () => resolve(true) },
      ],
    );
  });
}

export default function BackupScreen() {
  const colors = useColors();
  const [exportPass, setExportPass] = useState("");
  const [exportConfirm, setExportConfirm] = useState("");
  const [importPass, setImportPass] = useState("");
  const [pending, setPending] = useState<BackupEnvelope | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<string | null>(null);
  const pendingFileRef = useRef<File | null>(null);
  const exportCancelledRef = useRef(false);
  const importCancelledRef = useRef(false);

  // A force-quit while the share sheet was open can leave an encrypted temp
  // file behind; sweep leftovers whenever the screen opens.
  useEffect(() => {
    try {
      for (const entry of new Directory(Paths.cache).list()) {
        if (entry instanceof File && entry.name.startsWith("keyring-backup-")) {
          entry.delete();
        }
      }
    } catch {
      // cache unreadable; nothing to sweep
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        // An export/decrypt still running must not share or merge after we left.
        exportCancelledRef.current = true;
        importCancelledRef.current = true;
        setExportPass("");
        setExportConfirm("");
        setImportPass("");
        setPending(null);
        const file = pendingFileRef.current;
        pendingFileRef.current = null;
        if (file) {
          try {
            file.delete();
          } catch {
            // already gone
          }
        }
      };
    }, []),
  );

  async function runExport() {
    if (busy) return;
    Keyboard.dismiss();
    exportCancelledRef.current = false;
    setExportError(null);
    setExportNote(null);
    const pass = exportPass;
    const confirm = exportConfirm;
    if (pass.length < 10) {
      setExportError("Use a passphrase of at least 10 characters.");
      return;
    }
    if (pass !== confirm) {
      setExportError("The passphrases don't match.");
      return;
    }
    setBusy("encrypt");
    let text: string;
    try {
      const { accounts, unreadable } = await listAccounts();
      if (accounts.length === 0) {
        setExportError("There are no accounts to export.");
        setBusy(null);
        return;
      }
      if (unreadable > 0 && !(await confirmUnreadable(unreadable))) {
        setBusy(null);
        return;
      }
      text = await sealAccounts(accounts, pass);
    } catch {
      setExportError("Couldn't prepare the backup. Try again.");
      setBusy(null);
      return;
    }
    setExportPass("");
    setExportConfirm("");
    if (exportCancelledRef.current || isLocked()) {
      if (isLocked()) setExportError("Keyring locked during export. Please export again.");
      setBusy(null);
      return;
    }
    const file = new File(Paths.cache, backupFileName());
    try {
      await file.write(text);
      if (exportCancelledRef.current || isLocked()) {
        try {
          file.delete();
        } catch {
          // already gone
        }
        if (isLocked()) setExportError("Keyring locked during export. Please export again.");
        setBusy(null);
        return;
      }
      setBusy("share");
      await Sharing.shareAsync(
        file.uri,
        Platform.OS === "android"
          ? { mimeType: "application/json", dialogTitle: "Save Keyring backup" }
          : {},
      );
      setExportNote(
        "Share sheet closed. Check that the backup file is where you saved it — Keyring can't confirm it was saved.",
      );
    } catch {
      setExportError("Couldn't share the backup file. Try again.");
    } finally {
      // Android: the receiving app may still be reading the file after the
      // sheet closes; the mount sweep removes it next time this screen opens.
      if (Platform.OS !== "android") {
        try {
          file.delete();
        } catch {
          // already gone
        }
      }
      setBusy(null);
    }
  }

  async function chooseFile() {
    if (busy || pending) return;
    setImportError(null);
    setImportNote(null);
    setBusy("pick");
    let result;
    try {
      result = await DocumentPicker.getDocumentAsync({
        type: Platform.OS === "android" ? "*/*" : "application/json",
        copyToCacheDirectory: true,
      });
    } catch {
      setImportError("Couldn't open the file picker.");
      setBusy(null);
      return;
    }
    if (result.canceled) {
      setBusy(null);
      return;
    }
    const file = new File(result.assets[0].uri);
    try {
      if (file.size > MAX_BACKUP_BYTES) {
        throw new Error("This file is too large to be a Keyring backup.");
      }
      const envelope = parseBackupFile(await file.text());
      pendingFileRef.current = file;
      setPending(envelope);
      setImportNote("Backup file looks valid. Enter its passphrase to import.");
    } catch (error) {
      try {
        file.delete();
      } catch {
        // already gone
      }
      setImportError((error as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function runImport() {
    const envelope = pending;
    const pass = importPass;
    if (busy || !envelope) return;
    if (!pass) {
      setImportError("Enter the passphrase for this backup.");
      return;
    }
    setImportError(null);
    setImportNote(null);
    Keyboard.dismiss();
    importCancelledRef.current = false;
    setBusy("decrypt");
    const file = pendingFileRef.current;
    try {
      const accounts = await openBackup(envelope, pass);
      if (importCancelledRef.current) return;
      const result = await mergeImportedAccounts(accounts);
      const counts = `Imported ${result.imported}, skipped ${result.skipped} duplicates.`;
      if (result.locked) {
        setImportError(
          `${counts} The app locked while importing. Unlock Keyring and import again to finish.`,
        );
      } else if (result.incomplete) {
        setImportError(
          `${counts} Saving failed partway. Import the same file again to finish the rest.`,
        );
      } else {
        setImportNote(counts);
        setPending(null);
      }
    } catch (error) {
      setImportError((error as Error).message);
    } finally {
      if (file) {
        try {
          file.delete();
        } catch {
          // already gone
        }
      }
      pendingFileRef.current = null;
      setImportPass("");
      setBusy(null);
    }
  }

  function cancelImport() {
    const file = pendingFileRef.current;
    pendingFileRef.current = null;
    if (file) {
      try {
        file.delete();
      } catch {
        // already gone
      }
    }
    setPending(null);
    setImportPass("");
    setImportError(null);
    setImportNote(null);
  }

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.background, color: colors.text, borderColor: colors.border },
  ];

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Export backup</Text>
        <Text style={[styles.hint, { color: colors.muted }]}>
          Encrypts your accounts into one file you can save to Files, iCloud Drive or Google
          Drive.
        </Text>
        <Text style={[styles.warning, { color: colors.danger }]}>
          If you forget this passphrase, the backup can&apos;t be recovered. There is no reset.
        </Text>
        <TextInput
          style={inputStyle}
          value={exportPass}
          onChangeText={setExportPass}
          placeholder="Passphrase (at least 10 characters)"
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Backup passphrase"
        />
        <TextInput
          style={inputStyle}
          value={exportConfirm}
          onChangeText={setExportConfirm}
          placeholder="Repeat passphrase"
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Repeat backup passphrase"
        />
        {exportError ? (
          <Text style={[styles.error, { color: colors.danger }]}>{exportError}</Text>
        ) : null}
        {exportNote ? (
          <Text style={[styles.hint, { color: colors.muted }]}>{exportNote}</Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          style={[
            styles.button,
            { backgroundColor: colors.accent },
            busy !== null && styles.buttonDisabled,
          ]}
          onPress={() => void runExport()}
          disabled={busy !== null}
        >
          {busy === "encrypt" || busy === "share" ? (
            <View style={styles.buttonBusyRow}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.buttonBusyText}>{BUSY_LABEL[busy]}</Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>Export backup</Text>
          )}
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Import backup</Text>
        <Text style={[styles.hint, { color: colors.muted }]}>
          Adds accounts from a Keyring backup file. Existing accounts are never changed;
          duplicates are skipped.
        </Text>
        {pending ? (
          <>
            <TextInput
              style={inputStyle}
              value={importPass}
              onChangeText={setImportPass}
              placeholder="Passphrase for this backup"
              placeholderTextColor={colors.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Import passphrase"
            />
            <Pressable
              accessibilityRole="button"
              style={[
                styles.button,
                { backgroundColor: colors.accent },
                busy !== null && styles.buttonDisabled,
              ]}
              onPress={() => void runImport()}
              disabled={busy !== null}
            >
              {busy === "decrypt" ? (
                <View style={styles.buttonBusyRow}>
                  <ActivityIndicator color="#FFFFFF" />
                  <Text style={styles.buttonBusyText}>{BUSY_LABEL[busy]}</Text>
                </View>
              ) : (
                <Text style={styles.buttonText}>Import accounts</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.cancelButton, busy !== null && styles.buttonDisabled]}
              onPress={cancelImport}
              disabled={busy !== null}
            >
              <Text style={[styles.cancelText, { color: colors.accent }]}>Cancel</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            style={[
              styles.button,
              { backgroundColor: colors.accent },
              busy !== null && styles.buttonDisabled,
            ]}
            onPress={() => void chooseFile()}
            disabled={busy !== null}
          >
            {busy === "pick" ? (
              <View style={styles.buttonBusyRow}>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.buttonBusyText}>{BUSY_LABEL[busy]}</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>Choose backup file…</Text>
            )}
          </Pressable>
        )}
        {importError ? (
          <Text style={[styles.error, { color: colors.danger }]}>{importError}</Text>
        ) : null}
        {importNote ? (
          <Text style={[styles.hint, { color: colors.muted }]}>{importNote}</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { borderRadius: 12, padding: 16, gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: "700" },
  hint: { fontSize: 13 },
  warning: { fontSize: 13, fontWeight: "600" },
  error: { fontSize: 13 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 6,
  },
  buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  buttonDisabled: { opacity: 0.5 },
  buttonBusyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  buttonBusyText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    flexShrink: 1,
  },
  cancelButton: { alignItems: "center", paddingVertical: 8 },
  cancelText: { fontSize: 15, fontWeight: "600" },
});