import * as Clipboard from "expo-clipboard";
import { Link, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/components/use-colors";
import { listAccounts } from "@/storage";
import { generateCode, secondsRemaining } from "@/totp";
import type { Account } from "@/types";

function splitCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

export default function AccountListScreen() {
  const colors = useColors();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  useFocusEffect(
    useCallback(() => {
      listAccounts().then(setAccounts);
    }, []),
  );

  async function copyCode(account: Account) {
    await Clipboard.setStringAsync(generateCode(account, now));
    setCopied(true);
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href="/settings" style={{ color: colors.accent, fontSize: 17 }}>
              Settings
            </Link>
          ),
        }}
      />
      {accounts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            No accounts yet
          </Text>
          <Link href="/add" asChild>
            <Pressable style={[styles.addButton, { backgroundColor: colors.accent }]}>
              <Text style={styles.addButtonText}>Add account</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <FlatList
          data={accounts}
          keyExtractor={(account) => account.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const remaining = secondsRemaining(item.period, now);
            return (
              <Pressable
                onPress={() => copyCode(item)}
                style={[styles.row, { backgroundColor: colors.card }]}
              >
                <View style={styles.rowTop}>
                  <View style={styles.rowLabels}>
                    <Text style={[styles.issuer, { color: colors.text }]} numberOfLines={1}>
                      {item.issuer || item.label}
                    </Text>
                    {item.issuer ? (
                      <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
                        {item.label}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.code, { color: colors.accent }]}>
                    {splitCode(generateCode(item, now))}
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
  list: { padding: 16, gap: 12 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  emptyText: { fontSize: 17 },
  addButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  row: { borderRadius: 12, padding: 14, gap: 10 },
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
  toast: {
    position: "absolute",
    bottom: 40,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
});