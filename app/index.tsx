import * as Clipboard from "expo-clipboard";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  Keyboard,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { CountdownRing } from "@/components/countdown-ring";
import { Icon } from "@/components/icon";
import { ScreenHeader } from "@/components/screen-header";
import { useToast } from "@/components/toast";
import { scrim, useColors } from "@/components/use-colors";
import { isLocked } from "@/lock";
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

type Menu = { id: string; index: number; top: number; left: number; width: number };

const MENU_ROW = 48;

export default function AccountListScreen() {
  const colors = useColors();
  const showToast = useToast();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const windowRef = useRef(window);
  const insetsRef = useRef(insets);
  useEffect(() => {
    windowRef.current = window;
    insetsRef.current = insets;
  }, [window, insets]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<Menu | null>(null);
  const orderRef = useRef<string[]>([]);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const moveGenerationRef = useRef(0);
  const tagRefs = useRef<Record<string, ViewInstance | null>>({});
  const keyboardOpenRef = useRef(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => {
      keyboardOpenRef.current = true;
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      keyboardOpenRef.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(null);
      return true;
    });
    return () => subscription.remove();
  }, [menu]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") setMenu(null);
    });
    return () => subscription.remove();
  }, []);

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
    const name = account.issuer || account.label;
    try {
      await Clipboard.setStringAsync(generateCode(account, nowMs));
      showToast(`${name} code copied`, "success");
    } catch {
      showToast("Couldn't copy the code. Try again.", "error");
    }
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
        () => {
          pendingSavesRef.current -= 1;
          showToast("Couldn't save the new order. Try again.", "error");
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

  function openMenu(account: Account, index: number) {
    const keyboardWasOpen = keyboardOpenRef.current;
    Keyboard.dismiss();
    const node = tagRefs.current[account.id];
    if (!node) return;
    // Wait for the keyboard to finish dismissing before measuring, but only
    // when it was actually open.
    setTimeout(
      () => {
        if (AppState.currentState !== "active" || isLocked()) return;
        node.measureInWindow((x, y, width, height) => {
          const rows = searching ? 2 : 4;
          const rowHeight = Math.max(
            MENU_ROW,
            Math.ceil(16 * PixelRatio.getFontScale() * 1.25),
          );
          const menuHeight = rows * rowHeight + (rows - 1);
          const safe = insetsRef.current;
          const win = windowRef.current;
          const bottomLimit = win.height - safe.bottom - 8;
          const topLimit = safe.top + 8;
          let top = y + height + 8;
          if (top + menuHeight > bottomLimit) top = y - 8 - menuHeight;
          top = Math.min(Math.max(top, topLimit), Math.max(topLimit, bottomLimit - menuHeight));
          setMenu({ id: account.id, index, top, left: x, width });
        });
      },
      keyboardWasOpen ? 300 : 0,
    );
  }

  const menuAccount = menu ? accounts.find((account) => account.id === menu.id) : undefined;
  const menuRows: {
    key: "copy" | "edit" | "up" | "down";
    label: string;
    icon: "copy" | "edit" | "moveUp" | "moveDown";
  }[] = [
    { key: "copy", label: "Copy code", icon: "copy" },
    { key: "edit", label: "Edit", icon: "edit" },
    ...(searching
      ? []
      : [
          { key: "up" as const, label: "Move up", icon: "moveUp" as const },
          { key: "down" as const, label: "Move down", icon: "moveDown" as const },
        ]),
  ];

  function runMenuRow(key: "edit" | "up" | "down", account: Account) {
    if (key === "edit") router.push(`/account/${account.id}`);
    else if (key === "up") moveAccount(account.id, -1);
    else moveAccount(account.id, 1);
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View
        style={styles.screen}
        accessibilityElementsHidden={menu !== null}
        importantForAccessibility={menu !== null ? "no-hide-descendants" : "auto"}
      >
        <ScreenHeader title="Keyring" home />
        {loadState === "loading" ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : loadState === "error" ? (
          <View style={styles.center}>
            <Text style={[styles.emptyText, { color: colors.text }]}>
              Couldn&apos;t read your accounts.
            </Text>
            <View style={styles.stateButton}>
              <Button
                label="Retry"
                onPress={() => {
                  setLoadState("loading");
                  load();
                }}
              />
            </View>
          </View>
        ) : accounts.length === 0 ? (
          <View style={styles.center}>
            {unreadable > 0 ? (
              <Text style={[styles.warning, { color: colors.danger }]}>
                {unreadableMessage(unreadable)}
              </Text>
            ) : (
              <Text style={[styles.emptyText, { color: colors.muted }]}>No accounts yet</Text>
            )}
            <View style={styles.stateButton}>
              <Button label="Add account" icon="add" onPress={() => router.push("/add")} />
            </View>
          </View>
        ) : (
          <FlatList
            data={visible}
            keyExtractor={(account) => account.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.list,
              { paddingBottom: insets.bottom + 16 },
            ]}
            ListHeaderComponent={
              <View style={styles.listHeader}>
                <View style={[styles.search, { backgroundColor: colors.card }]}>
                  <Icon name="search" color={colors.muted} />
                  <TextInput
                    style={[styles.searchInput, { color: colors.text }]}
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search accounts"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Search accounts"
                  />
                  {query ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                      style={styles.clearButton}
                      onPress={() => setQuery("")}
                    >
                      <Icon name="clear" color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>
                {unreadable > 0 ? (
                  <Text style={[styles.warning, { color: colors.danger }]}>
                    {unreadableMessage(unreadable)}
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
            ListFooterComponent={
              searching || accounts.length === 0 ? undefined : (
                <Text style={[styles.hint, { color: colors.muted }]}>
                  Press and hold an account to edit or move it.
                </Text>
              )
            }
            renderItem={({ item, index }) => {
              const remaining = secondsRemaining(item.period, now);
              const name = item.issuer || item.label;
              const code = generateCode(item, now);
              const selected = menu?.id === item.id;
              return (
                <Pressable
                  ref={(node) => {
                    tagRefs.current[item.id] = node;
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.issuer
                      ? `Copy code for ${item.issuer}, ${item.label}`
                      : `Copy code for ${item.label}`
                  }
                  accessibilityValue={{ text: code }}
                  accessibilityActions={[
                    { name: "edit", label: "Edit" },
                    ...(searching || index === 0
                      ? []
                      : [{ name: "moveup", label: "Move up" }]),
                    ...(searching || index === accounts.length - 1
                      ? []
                      : [{ name: "movedown", label: "Move down" }]),
                  ]}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === "edit") {
                      router.push(`/account/${item.id}`);
                    } else if (event.nativeEvent.actionName === "moveup") {
                      moveAccount(item.id, -1);
                    } else if (event.nativeEvent.actionName === "movedown") {
                      moveAccount(item.id, 1);
                    }
                  }}
                  onPress={() => void copyCode(item, Date.now())}
                  onLongPress={() => openMenu(item, index)}
                  delayLongPress={400}
                  style={({ pressed }) => [
                    styles.tag,
                    {
                      backgroundColor: colors.card,
                      borderColor: selected ? colors.accent : "transparent",
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <CountdownRing
                    remaining={remaining}
                    period={item.period}
                    track={colors.soft}
                    progress={colors.accent}
                    hole={colors.background}
                  />
                  <View style={styles.tagText}>
                    <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                      {name}
                    </Text>
                    {item.issuer ? (
                      <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
                        {item.label}
                      </Text>
                    ) : null}
                    <Text
                      style={[styles.code, { color: colors.text }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {splitCode(code)}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>
      {menu && menuAccount ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            style={[styles.backdrop, { backgroundColor: scrim }]}
            onPress={() => setMenu(null)}
          />
          <Card
            style={[styles.menu, { top: menu.top, left: menu.left, width: menu.width }]}
            accessibilityViewIsModal={true}
          >
            {menuRows.map((row, rowIndex) => {
              const disabled =
                row.key === "up"
                  ? menu.index === 0
                  : row.key === "down"
                    ? menu.index === accounts.length - 1
                    : false;
              return (
                <View key={row.key}>
                  {rowIndex > 0 ? (
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={row.label}
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    onPress={() => {
                      setMenu(null);
                      if (row.key === "copy") void copyCode(menuAccount, Date.now());
                      else runMenuRow(row.key, menuAccount);
                    }}
                    style={({ pressed }) => [
                      styles.menuRow,
                      pressed && styles.pressed,
                      disabled && styles.disabledRow,
                    ]}
                  >
                    <Text style={[styles.menuLabel, { color: colors.text }]}>{row.label}</Text>
                    <Icon name={row.icon} color={colors.muted} />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 16 },
  stateButton: { alignSelf: "stretch" },
  emptyText: { fontSize: 17, textAlign: "center" },
  warning: { fontSize: 14 },
  list: { paddingHorizontal: 16, gap: 12 },
  listHeader: { gap: 12 },
  search: {
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  searchInput: { flex: 1, minHeight: 48, fontSize: 16, paddingVertical: 0 },
  clearButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  noMatch: { paddingVertical: 48, alignItems: "center" },
  noMatchText: { fontSize: 15 },
  hint: { fontSize: 14, textAlign: "center" },
  tag: {
    minHeight: 96,
    borderWidth: 2,
    borderRadius: 16,
    borderTopLeftRadius: 48,
    borderBottomLeftRadius: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 16,
    paddingRight: 16,
    paddingVertical: 12,
  },
  tagText: { flex: 1, gap: 2 },
  name: { fontSize: 17, fontWeight: "600" },
  label: { fontSize: 14 },
  code: {
    fontSize: 30,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    fontWeight: "600",
  },
  pressed: { opacity: 0.8 },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  menu: { position: "absolute", padding: 0, overflow: "hidden" },
  menuRow: {
    minHeight: MENU_ROW,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    gap: 12,
  },
  menuLabel: { fontSize: 16 },
  divider: { height: 1 },
  disabledRow: { opacity: 0.4 },
});