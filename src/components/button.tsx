import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { useColors } from "@/components/use-colors";

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  busy = false,
  busyLabel,
  disabled = false,
  background,
  foreground,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  icon?: IconName;
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  background?: string;
  foreground?: string;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const palette =
    variant === "primary"
      ? { background: colors.accent, foreground: colors.onAccent }
      : variant === "secondary"
        ? { background: colors.soft, foreground: colors.text }
        : { background: "transparent", foreground: colors.danger };
  const bg = background ?? palette.background;
  const fg = foreground ?? palette.foreground;
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        variant === "danger" && { borderWidth: 1, borderColor: colors.danger },
        pressed && styles.pressed,
        inactive && styles.disabled,
      ]}
    >
      {busy ? (
        <View style={styles.row}>
          <ActivityIndicator color={fg} />
          <Text style={[styles.label, { color: fg }]}>{busyLabel ?? label}</Text>
        </View>
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} color={fg} /> : null}
          <Text style={[styles.label, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  label: { fontSize: 17, fontWeight: "600", textAlign: "center", flexShrink: 1 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
});