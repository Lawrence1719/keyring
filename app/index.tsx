import * as Clipboard from "expo-clipboard";
import { Link, router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/components/use-colors";
import { listAccounts, reorder } from "@/storage";
import { generateCode, secondsRemaining } from "@/totp";
import type { Account } from "@/types";

function splitCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

function unreadableMessage(count: number): string {
  return count === 1
    ? "1 account couldn't be read."
    : `${count} accounts couldn't be read.`;
}

export default function AccountListScreen() {
  const colors = useColors();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const orderRef = useRef<string[]>([]);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const moveGenerationRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  const load = useCallback(() => {
    listAccounts()
      .then((result) => {
        setAccounts(result.accounts);
        orderRef.current = result.accounts.map((account) => account.id);
        setUnreadable(result.unreadable);
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function copyCode(account: Account, nowMs: number) {
    await Clipboard.setStringAsync(generateCode(account, nowMs));
    setCopied(true);
  }

  function persistOrder(order: string[]) {
    // Serialize writes so a slow earlier save can never overwrite a newer one.
    pendingSavesRef.current += 1;
    saveChainRef.current = saveChainRef.current
      .catch(() => {})
      .then(() => reorder(order))
      .then(
        () => {
          pendingSavesRef.current -= 1;
        },
        (error: unknown) => {
          pendingSavesRef.current -= 1;
          setActionError((error as Error).message);
          if (pendingSavesRef.current > 0) return;
          const generation = moveGenerationRef.current;
          listAccounts()
            .then((result) => {
              if (
                moveGenerationRef.current !== generation ||
                pendingSavesRef.current > 0
              ) {
                return;
              }
              orderRef.current = result.accounts.map((account) => account.id);
              setAccounts(result.accounts);
              setUnreadable(result.unreadable);
            })
            .catch(() => {});
        },
      );
  }

  function moveAccount(id: string, direction: -1 | 1) {
    const order = orderRef.current;
    const index = order.indexOf(id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= order.length) return;
    moveGenerationRef.current += 1;
    setActionError(null);
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    orderRef.current = next;
    setAccounts((current) =>
      next
        .map((accountId) => current.find((account) => account.id === accountId))
        .filter((account): account is Account => account != null),
    );
    persistOrder(next);
  }

  const trimmedQuery = query.trim().toLowerCase();
  const searching = trimmedQuery.length > 0;
  const visible = searching
    ? accounts.filter(
        (account) =>
          account.issuer.toLowerCase().includes(trimmedQuery) ||
          account.label.toLowerCase().includes(trimmedQuery),
      )
    : accounts;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={styles.headerButtons}>
              <Link href="/add" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add account"
                  style={styles.headerButton}
                >
                  <Text style={{ color: colors.accent, fontSize: 24 }}>+</Text>
                </Pressable>
              </Link>
              <Link href="/settings" asChild>
                <Pressable accessibilityRole="button" style={styles.headerButton}>
                  <Text style={{ color: colors.accent, fontSize: 17 }}>Settings</Text>
                </Pressable>
              </Link>
            </View>
          ),
        }}
      />
      {loadState === "loading" ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadState === "error" ? (
        <View style={styles.center}>
          <Text style={[styles.emptyText, { color: colors.text }]}>
            Couldn&apos;t read your accounts.
          </Text>
          <Pressable
            style={[styles.addButton, { backgroundColor: colors.accent }]}
            onPress={() => {
              setLoadState("loading");
              load();
            }}
          >
            <Text style={styles.addButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : accounts.length === 0 ? (
        <View style={styles.center}>
          {unreadable > 0 ? (
            <Text style={[styles.warning, { color: colors.danger }]}>
              {unreadableMessage(unreadable)}
            </Text>
          ) : (
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No accounts yet
            </Text>
          )}
          <Link href="/add" asChild>
            <Pressable
              style={StyleSheet.flatten([
                styles.addButton,
                { backgroundColor: colors.accent },
              ])}
            >
              <Text style={styles.addButtonText}>Add account</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(account) => account.id}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <TextInput
                style={[
                  styles.search,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                value={query}
                onChangeText={setQuery}
                placeholder="Search by issuer or label"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
                accessibilityLabel="Search accounts"
              />
              {unreadable > 0 ? (
                <Text style={[styles.warning, { color: colors.danger }]}>
                  {unreadableMessage(unreadable)}
                </Text>
              ) : null}
              {actionError ? (
                <Text style={[styles.warning, { color: colors.danger }]}>
                  {actionError}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.noMatch}>
              <Text style={[styles.noMatchText, { color: colors.muted }]}>
                No matching accounts
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const remaining = secondsRemaining(item.period, now);
            const name = item.issuer || item.label;
            const code = generateCode(item, now);
            return (
              <View style={[styles.row, { backgroundColor: colors.card }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.issuer
                      ? `Copy code for ${item.issuer}, ${item.label}`
                      : `Copy code for ${item.label}`
                  }
                  accessibilityValue={{ text: code }}
                  onPress={() => copyCode(item, Date.now())}
                  style={styles.copyArea}
                >
                  <View style={styles.rowTop}>
                    <View style={styles.rowLabels}>
                      <Text style={[styles.issuer, { color: colors.text }]} numberOfLines={1}>
                        {name}
                      </Text>
                      {item.issuer ? (
                        <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
                          {item.label}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.code, { color: colors.accent }]}>
                      {splitCode(code)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          backgroundColor: colors.accent,
                          width: `${(remaining / item.period) * 100}%`,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
                <View style={styles.rowControls}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${name}`}
                    style={styles.controlButton}
                    onPress={() => router.push(`/account/${item.id}`)}
                  >
                    <Text style={[styles.controlText, { color: colors.accent }]}>Edit</Text>
                  </Pressable>
                  {searching ? null : (
                    <View style={styles.reorderButtons}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${name} up`}
                        accessibilityState={{ disabled: index === 0 }}
                        style={styles.controlButton}
                        disabled={index === 0}
                        onPress={() => moveAccount(item.id, -1)}
                      >
                        <Text
                          style={[
                            styles.arrow,
                            { color: index === 0 ? colors.border : colors.accent },
                          ]}
                        >
                          ↑
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${name} down`}
                        accessibilityState={{ disabled: index === accounts.length - 1 }}
                        style={styles.controlButton}
                        disabled={index === accounts.length - 1}
                        onPress={() => moveAccount(item.id, 1)}
                      >
                        <Text
                          style={[
                            styles.arrow,
                            {
                              color:
                                index === accounts.length - 1
                                  ? colors.border
                                  : colors.accent,
                            },
                          ]}
                        >
                          ↓
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
      {copied ? (
        <View style={[styles.toast, { backgroundColor: colors.text }]}>
          <Text style={{ color: colors.background, fontSize: 15 }}>Copied</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  list: { padding: 16, gap: 12 },
  listHeader: { gap: 12 },
  search: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  emptyText: { fontSize: 17 },
  warning: { fontSize: 14 },
  noMatch: { paddingVertical: 48, alignItems: "center" },
  noMatchText: { fontSize: 15 },
  addButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  row: { borderRadius: 12, padding: 14, gap: 10 },
  copyArea: { gap: 10 },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowLabels: { flexShrink: 1, gap: 2 },
  issuer: { fontSize: 17, fontWeight: "700" },
  label: { fontSize: 14 },
  code: {
    fontSize: 28,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    fontWeight: "600",
  },
  barTrack: { height: 4, borderRadius: 2, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2 },
  rowControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reorderButtons: { flexDirection: "row", gap: 8 },
  controlButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  controlText: { fontSize: 15, fontWeight: "600" },
  arrow: { fontSize: 20, fontWeight: "600" },
  toast: {
    position: "absolute",
    bottom: 40,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
});