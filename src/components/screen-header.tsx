import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "@/components/icon-button";
import { scanBackground, scanButton, scanText, useColors } from "@/components/use-colors";

export function ScreenHeader({
  title,
  home = false,
  scan = false,
}: {
  title: string;
  home?: boolean;
  scan?: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const background = scan ? scanBackground : colors.background;
  const titleColor = scan ? scanText : colors.text;
  return (
    <View style={{ paddingTop: insets.top, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: background }}>
      <View style={styles.row}>
        {home ? (
          <>
            <Text
              accessibilityRole="header"
              style={[styles.homeTitle, { color: titleColor }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.5}
            >
              {title}
            </Text>
            <View style={styles.actions}>
              <IconButton
                name="settings"
                label="Settings"
                variant="soft"
                background={scan ? scanButton : undefined}
                foreground={scan ? scanText : undefined}
                onPress={() => router.push("/settings")}
              />
              <IconButton
                name="add"
                label="Add account"
                variant="primary"
                onPress={() => router.push("/add")}
              />
            </View>
          </>
        ) : (
          <>
            <IconButton
              name="back"
              label="Back"
              background={scan ? scanButton : undefined}
              foreground={scan ? scanText : undefined}
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace("/");
              }}
            />
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: titleColor }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.5}
            >
              {title}
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  homeTitle: { fontSize: 22, fontWeight: "700", flex: 1 },
  title: { fontSize: 20, fontWeight: "600", flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
});