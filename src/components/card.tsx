import { StyleSheet, View, type ViewProps } from "react-native";

import { useColors } from "@/components/use-colors";

export function Card({ style, ...rest }: ViewProps) {
  const colors = useColors();
  return <View style={[styles.card, { backgroundColor: colors.card }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16 },
});