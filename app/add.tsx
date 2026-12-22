import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type TextInstance,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Icon } from "@/components/icon";
import { ScreenHeader } from "@/components/screen-header";
import { TextField } from "@/components/text-field";
import { useToast } from "@/components/toast";
import { useColors } from "@/components/use-colors";
import { addAccount } from "@/storage";
import { normalizeSecret } from "@/totp";
import type { Account } from "@/types";

const ALGORITHMS: Account["algorithm"][] = ["SHA1", "SHA256", "SHA512"];
const DIGITS: Account["digits"][] = [6, 7, 8];

type Errors = { label?: string; secret?: string; period?: string; form?: string };

export default function AddScreen() {
  const colors = useColors();
  const showToast = useToast();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ manual?: string }>();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const errorAnchors = useRef<
    Partial<Record<keyof Errors, ViewInstance | TextInstance | null>>
  >({});
  const [showManual, setShowManual] = useState(false);
  const manualOpen = showManual || params.manual === "1";
  const [issuer, setIssuer] = useState("");
  const [label, setLabel] = useState("");
  const [secret, setSecret] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [algorithm, setAlgorithm] = useState<Account["algorithm"]>("SHA1");
  const [digits, setDigits] = useState<Account["digits"]>(6);
  const [period, setPeriod] = useState("30");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const next: Errors = {};
    if (!label.trim()) next.label = "Enter a label, e.g. your email address.";
    let normalized = "";
    try {
      normalized = normalizeSecret(secret);
    } catch (error) {
      next.secret = (error as Error).message;
    }
    const periodNum = Number(period);
    if (!Number.isInteger(periodNum) || periodNum <= 0) {
      next.period = "Period must be a whole number of seconds, e.g. 30.";
      setAdvanced(true);
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      scrollToFirstError(next);
      return;
    }

    setSaving(true);
    const trimmedIssuer = issuer.trim();
    const trimmedLabel = label.trim();
    try {
      await addAccount({
        issuer: trimmedIssuer,
        label: trimmedLabel,
        secret: normalized,
        algorithm,
        digits,
        period: periodNum,
      });
      showToast(`${trimmedIssuer || trimmedLabel} added`, "success");
      router.back();
    } catch (error) {
      setErrors({ form: (error as Error).message });
      setSaving(false);
    }
  }

  function scrollToFirstError(next: Errors) {
    const key = (["label", "secret", "period", "form"] as const).find((k) => next[k]);
    if (!key) return;
    requestAnimationFrame(() => {
      const scroll = scrollRef.current;
      const anchor = errorAnchors.current[key];
      const inner = scroll?.getInnerViewRef();
      if (!scroll || !anchor || !inner) return;
      anchor.measureLayout(
        inner,
        (_x, y) => scroll.scrollTo({ y: Math.max(0, y - 16), animated: true }),
        () => scroll.scrollToEnd({ animated: true }),
      );
    });
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
    >
      <ScreenHeader title="Add account" />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan QR code"
          onPress={() => router.push("/scan")}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.choice}>
            <View style={[styles.choiceIcon, { backgroundColor: colors.accent }]}>
              <Icon name="scan" color={colors.onAccent} />
            </View>
            <View style={styles.choiceText}>
              <Text style={[styles.choiceTitle, { color: colors.text }]}>Scan QR code</Text>
              <Text style={[styles.choiceHint, { color: colors.muted }]}>
                Use the camera to read a setup QR code
              </Text>
            </View>
          </Card>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enter key manually"
          onPress={() => setShowManual(true)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.choice}>
            <View style={[styles.choiceIcon, { backgroundColor: colors.soft }]}>
              <Icon name="keyboard" color={colors.text} />
            </View>
            <View style={styles.choiceText}>
              <Text style={[styles.choiceTitle, { color: colors.text }]}>
                Enter key manually
              </Text>
              <Text style={[styles.choiceHint, { color: colors.muted }]}>
                Type the secret from the service&apos;s setup page
              </Text>
            </View>
          </Card>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Import from Google Authenticator"
          onPress={() => router.push("/import-google")}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.choice}>
            <View style={[styles.choiceIcon, { backgroundColor: colors.soft }]}>
              <Icon name="import" color={colors.text} />
            </View>
            <View style={styles.choiceText}>
              <Text style={[styles.choiceTitle, { color: colors.text }]}>
                Import from Google Authenticator
              </Text>
              <Text style={[styles.choiceHint, { color: colors.muted }]}>
                Bring in all your accounts at once
              </Text>
            </View>
          </Card>
        </Pressable>

        {manualOpen ? (
          <Card style={styles.form}>
            <TextField
              label="Issuer"
              value={issuer}
              onChangeText={setIssuer}
              placeholder="e.g. GitHub (optional)"
            />

            <View
              ref={(node) => {
                errorAnchors.current.label = node;
              }}
            >
              <TextField
                label="Label"
                value={label}
                onChangeText={setLabel}
                placeholder="e.g. name@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                error={errors.label}
              />
            </View>

            <View
              ref={(node) => {
                errorAnchors.current.secret = node;
              }}
            >
              <TextField
                label="Secret"
                value={secret}
                onChangeText={setSecret}
                placeholder="Base32 key"
                autoCapitalize="characters"
                autoCorrect={false}
                error={errors.secret}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setAdvanced(!advanced)}
              style={({ pressed }) => [styles.advancedToggle, pressed && styles.pressed]}
            >
              <Text style={[styles.advancedToggleText, { color: colors.accent }]}>
                {advanced ? "Hide advanced options" : "Advanced options"}
              </Text>
            </Pressable>

            {advanced ? (
              <View style={styles.advanced}>
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>Algorithm</Text>
                  <View style={styles.segmentRow}>
                    {ALGORITHMS.map((value) => {
                      const selected = algorithm === value;
                      return (
                        <Pressable
                          key={value}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => setAlgorithm(value)}
                          style={({ pressed }) => [
                            styles.segment,
                            {
                              borderColor: selected ? colors.accent : colors.inputBorder,
                              backgroundColor: selected ? colors.accent : "transparent",
                            },
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              { color: selected ? colors.onAccent : colors.text },
                            ]}
                          >
                            {value}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>Digits</Text>
                  <View style={styles.segmentRow}>
                    {DIGITS.map((value) => {
                      const selected = digits === value;
                      return (
                        <Pressable
                          key={value}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => setDigits(value)}
                          style={({ pressed }) => [
                            styles.segment,
                            {
                              borderColor: selected ? colors.accent : colors.inputBorder,
                              backgroundColor: selected ? colors.accent : "transparent",
                            },
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              { color: selected ? colors.onAccent : colors.text },
                            ]}
                          >
                            {value}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View
                  ref={(node) => {
                    errorAnchors.current.period = node;
                  }}
                >
                  <TextField
                    label="Period (seconds)"
                    value={period}
                    onChangeText={setPeriod}
                    keyboardType="number-pad"
                    placeholder="30"
                    error={errors.period}
                  />
                </View>
              </View>
            ) : null}

            {errors.form ? (
              <Text
                ref={(node) => {
                  errorAnchors.current.form = node;
                }}
                style={[styles.error, { color: colors.danger }]}
              >
                {errors.form}
              </Text>
            ) : null}

            <Button
              label="Save account"
              busy={saving}
              busyLabel="Saving…"
              onPress={() => void save()}
            />
          </Card>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  pressed: { opacity: 0.8 },
  choice: { flexDirection: "row", alignItems: "center", gap: 12 },
  choiceIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceText: { flex: 1, gap: 4 },
  choiceTitle: { fontSize: 17, fontWeight: "600" },
  choiceHint: { fontSize: 14 },
  form: { gap: 12 },
  fieldGroup: { gap: 8 },
  fieldLabel: { fontSize: 14 },
  error: { fontSize: 14 },
  advancedToggle: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  advancedToggleText: { fontSize: 16, fontWeight: "600" },
  advanced: { gap: 12 },
  segmentRow: { flexDirection: "row", gap: 8 },
  segment: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  segmentText: { fontSize: 16 },
});