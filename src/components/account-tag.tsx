import { memo, useMemo, useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type ViewInstance } from "react-native";

import { CountdownRing } from "@/components/countdown-ring";
import type { Colors } from "@/components/use-colors";
import { generateCode, secondsRemaining } from "@/totp";
import type { Account } from "@/types";

const HOLD_MS = 400;
// Seconds left when the ring turns yellow, then red.
const WARNING_SECONDS = 10;
const URGENT_SECONDS = 5;

function splitCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

export const AccountTag = memo(function AccountTag({
  account,
  now,
  colors,
  selected,
  dragEnabled,
  canMoveUp,
  canMoveDown,
  searching,
  onCopy,
  onHoldRelease,
  onEdit,
  onMove,
  registerTag,
}: {
  account: Account;
  now: number;
  colors: Colors;
  selected: boolean;
  dragEnabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  searching: boolean;
  onCopy: (account: Account) => void;
  onHoldRelease: (account: Account) => void;
  onEdit: (account: Account) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  registerTag: (id: string, node: ViewInstance | null) => void;
}) {
  const downAtRef = useRef<number | null>(null);
  const period = account.period;
  const bucket = Math.floor(now / (period * 1000));
  // The cryptographic code only changes when its period rolls over.
  const code = useMemo(
    () => generateCode(account, bucket * period * 1000),
    [account, bucket, period],
  );
  const remaining = secondsRemaining(period, now);
  const ringColor =
    remaining <= URGENT_SECONDS
      ? colors.ringUrgent
      : remaining <= WARNING_SECONDS
        ? colors.ringWarning
        : colors.accent;
  const name = account.issuer || account.label;
  const label = account.issuer ? account.label.trim() : "";

  return (
    <Pressable
      ref={(node) => {
        registerTag(account.id, node);
      }}
      accessibilityRole="button"
      accessibilityLabel={
        label ? `Copy code for ${name}, ${label}` : `Copy code for ${name}`
      }
      accessibilityValue={{ text: code }}
      accessibilityActions={[
        { name: "edit", label: "Edit" },
        ...(searching || !canMoveUp ? [] : [{ name: "moveup", label: "Move up" }]),
        ...(searching || !canMoveDown ? [] : [{ name: "movedown", label: "Move down" }]),
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "edit") onEdit(account);
        else if (event.nativeEvent.actionName === "moveup") onMove(account.id, -1);
        else if (event.nativeEvent.actionName === "movedown") onMove(account.id, 1);
      }}
      onPressIn={() => {
        downAtRef.current = Date.now();
      }}
      onPress={() => {
        const downAt = downAtRef.current;
        downAtRef.current = null;
        // A press is a hold only when a press-in was actually recorded. A
        // screen-reader or keyboard click skips onPressIn, so it must copy.
        const held = downAt != null && Date.now() - downAt >= HOLD_MS;
        if (held) {
          // A hold never copies. While dragging is possible the pan gesture
          // owns the release; otherwise the hold opens the menu here.
          if (!dragEnabled) onHoldRelease(account);
          return;
        }
        onCopy(account);
      }}
      style={({ pressed }) => [
        styles.tag,
        {
          backgroundColor: colors.card,
          borderColor: selected ? colors.accent : "transparent",
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.tagText}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
          {name}
        </Text>
        {label ? (
          <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>
            {label}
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
      <CountdownRing
        remaining={remaining}
        period={period}
        track={colors.soft}
        progress={ringColor}
        hole={colors.background}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tag: {
    minHeight: 84,
    borderWidth: 2,
    borderRadius: 16,
    borderTopRightRadius: 44,
    borderBottomRightRadius: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 16,
    paddingRight: 16,
    paddingVertical: 8,
  },
  tagText: { flex: 1 },
  name: { fontSize: 17, fontWeight: "600" },
  label: { fontSize: 14 },
  code: {
    fontSize: 26,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    fontWeight: "600",
  },
  pressed: { opacity: 0.8 },
});