import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/components/use-colors";

export default function ScanScreen() {
  const colors = useColors();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.placeholder, { color: colors.muted }]}>
        QR scanner (coming in Stage 3)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
  placeholder: { fontSize: 17 },
});