import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

export default function AddScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.placeholder}>Add account (coming in Stage 2)</Text>
      <Link href="/scan" style={styles.link}>
        Scan QR code
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  placeholder: { fontSize: 17, opacity: 0.6 },
  link: { fontSize: 17, color: "#208AEF" },
});