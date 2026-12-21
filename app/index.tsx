import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

export default function AccountListScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.empty}>No accounts yet</Text>
      <Link href="/add" style={styles.link}>
        Add account
      </Link>
      <Link href="/settings" style={styles.link}>
        Settings
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  empty: { fontSize: 17, opacity: 0.6 },
  link: { fontSize: 17, color: "#208AEF" },
});