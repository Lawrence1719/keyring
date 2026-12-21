import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Stack } from "expo-router";
import { useColorScheme } from "react-native";

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="index" options={{ title: "Keyring" }} />
        <Stack.Screen name="add" options={{ title: "Add account" }} />
        <Stack.Screen name="scan" options={{ title: "Scan QR code" }} />
        <Stack.Screen name="account/[id]" options={{ title: "Account" }} />
        <Stack.Screen name="settings" options={{ title: "Settings" }} />
      </Stack>
    </ThemeProvider>
  );
}