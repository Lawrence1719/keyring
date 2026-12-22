import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/components/use-colors";

export default function SettingsScreen() {
  const colors = useColors();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.placeholder, { color: colors.muted }]}>
        App lock & backup (coming in Stages 5–6)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
  placeholder: { fontSize: 17 },
});