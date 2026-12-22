import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/components/use-colors";
import { isLocked } from "@/lock";
import { deleteAccount, getAccount, updateAccount } from "@/storage";
import type { Account } from "@/types";

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const [account, setAccount] = useState<Account | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing">("loading");
  const [issuer, setIssuer] = useState("");
  const [label, setLabel] = useState("");
  const [labelError, setLabelError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getAccount(id)
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          setLoadState("missing");
          return;
        }
        setAccount(loaded);
        setIssuer(loaded.issuer);
        setLabel(loaded.label);
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function save() {
    if (!account || saving) return;
    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setLabelError("Enter a label, e.g. your email address.");
      return;
    }
    setLabelError(null);
    setSaving(true);
    try {
      await updateAccount({ ...account, issuer: issuer.trim(), label: trimmedLabel });
      router.dismissTo("/");
    } catch (error) {
      setActionError((error as Error).message);
      setSaving(false);
    }
  }

  async function doDelete() {
    if (!account || isLocked()) return;
    setDeleting(true);
    try {
      await deleteAccount(account.id);
      router.dismissTo("/");
    } catch (error) {
      setActionError((error as Error).message);
      setDeleting(false);
    }
  }

  function confirmDelete() {
    if (!account || deleting) return;
    const name = account.issuer || account.label;
    Alert.alert("Delete this account?", `This can't be undone. Make sure you can still sign in to ${name}.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void doDelete() },
    ]);
  }

  if (loadState === "loading") {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (loadState === "missing" || !account) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.message, { color: colors.text }]}>
          Couldn&apos;t load this account.
        </Text>
      </View>
    );
  }

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.fieldLabel, { color: colors.muted }]}>Issuer</Text>
          <TextInput
            style={inputStyle}
            value={issuer}
            onChangeText={setIssuer}
            placeholder="e.g. GitHub (optional)"
            placeholderTextColor={colors.muted}
          />

          <Text style={[styles.fieldLabel, { color: colors.muted }]}>Label</Text>
          <TextInput
            style={inputStyle}
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. name@example.com"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {labelError ? (
            <Text style={[styles.error, { color: colors.danger }]}>{labelError}</Text>
          ) : null}

          <Text style={[styles.hint, { color: colors.muted }]}>
            The secret key can&apos;t be viewed or changed here.
          </Text>

          {actionError ? (
            <Text style={[styles.error, { color: colors.danger }]}>{actionError}</Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            style={[styles.saveButton, { backgroundColor: colors.accent }]}
            onPress={save}
            disabled={saving || deleting}
          >
            <Text style={styles.saveButtonText}>{saving ? "Saving…" : "Save changes"}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={[styles.deleteButton, { backgroundColor: colors.danger }]}
            onPress={confirmDelete}
            disabled={saving || deleting}
          >
            <Text style={styles.saveButtonText}>
              {deleting ? "Deleting…" : "Delete account"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  message: { fontSize: 17, textAlign: "center" },
  content: { padding: 16, paddingBottom: 32 },
  card: { borderRadius: 12, padding: 16, gap: 6 },
  fieldLabel: { fontSize: 13, marginTop: 8 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  hint: { fontSize: 13, marginTop: 10 },
  error: { fontSize: 13 },
  saveButton: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 14,
  },
  deleteButton: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 10,
  },
  saveButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
});