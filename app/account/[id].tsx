import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/components/use-colors";

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.placeholder, { color: colors.muted }]}>
        Edit / delete account (coming in Stage 4)
      </Text>
      <Text style={[styles.id, { color: colors.muted }]}>{id}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  placeholder: { fontSize: 17 },
  id: { fontSize: 13 },
});