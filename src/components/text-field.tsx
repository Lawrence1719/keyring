import { StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";

import { useColors } from "@/components/use-colors";

export function TextField({
  label,
  error,
  containerStyle,
  ...inputProps
}: TextInputProps & { label?: string; error?: string | null; containerStyle?: ViewStyle }) {
  const colors = useColors();
  return (
    <View style={[styles.group, containerStyle]}>
      {label ? <Text style={[styles.label, { color: colors.muted }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...inputProps}
        style={[
          styles.input,
          { backgroundColor: colors.card, color: colors.text, borderColor: colors.inputBorder },
          inputProps.style,
        ]}
      />
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  label: { fontSize: 14 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  error: { fontSize: 14 },
});