import { Pressable, StyleSheet } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { useColors } from "@/components/use-colors";

export function IconButton({
  name,
  label,
  onPress,
  variant = "soft",
  disabled = false,
  background,
  foreground,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  variant?: "soft" | "primary";
  disabled?: boolean;
  background?: string;
  foreground?: string;
}) {
  const colors = useColors();
  const bg = background ?? (variant === "primary" ? colors.accent : colors.soft);
  const fg = foreground ?? (variant === "primary" ? colors.onAccent : colors.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Icon name={name} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
});