import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ScreenHeader } from "@/components/screen-header";
import { TextField } from "@/components/text-field";
import { useToast } from "@/components/toast";
import { useColors } from "@/components/use-colors";
import { isLocked } from "@/lock";
import { deleteAccount, getAccount, updateAccount } from "@/storage";
import type { Account } from "@/types";

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const showToast = useToast();
  const insets = useSafeAreaInsets();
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
      showToast("Changes saved", "success");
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
      showToast(`${account.issuer || account.label} deleted`, "success");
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

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
    >
      <ScreenHeader title="Account" />
      {loadState === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadState === "missing" || !account ? (
        <View style={styles.center}>
          <Text style={[styles.message, { color: colors.text }]}>
            Couldn&apos;t load this account.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 16 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            <TextField
              label="Issuer"
              value={issuer}
              onChangeText={setIssuer}
              placeholder="e.g. GitHub (optional)"
            />
            <TextField
              label="Label"
              value={label}
              onChangeText={setLabel}
              placeholder="e.g. name@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              error={labelError}
            />
            <Text style={[styles.hint, { color: colors.muted }]}>
              The secret key can&apos;t be viewed or changed here.
            </Text>
            {actionError ? (
              <Text style={[styles.error, { color: colors.danger }]}>{actionError}</Text>
            ) : null}
          </Card>
          <Button
            label="Save changes"
            busy={saving}
            busyLabel="Saving…"
            disabled={deleting}
            onPress={() => void save()}
          />
          <View style={styles.spacer} />
          <Button
            label="Delete account"
            variant="danger"
            icon="delete"
            busy={deleting}
            busyLabel="Deleting…"
            disabled={saving}
            onPress={confirmDelete}
          />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 16 },
  message: { fontSize: 17, textAlign: "center" },
  content: { flexGrow: 1, padding: 16, gap: 12 },
  card: { gap: 12 },
  hint: { fontSize: 14 },
  error: { fontSize: 14 },
  spacer: { flex: 1, minHeight: 32 },
});