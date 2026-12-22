import { router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type TextInstance,
  type ViewInstance,
} from "react-native";

import { useColors } from "@/components/use-colors";
import { addAccount } from "@/storage";
import { normalizeSecret } from "@/totp";
import type { Account } from "@/types";

const ALGORITHMS: Account["algorithm"][] = ["SHA1", "SHA256", "SHA512"];
const DIGITS: Account["digits"][] = [6, 7, 8];

type Errors = { label?: string; secret?: string; period?: string; form?: string };

export default function AddScreen() {
  const colors = useColors();
  const headerHeight = useHeaderHeight();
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
    try {
      await addAccount({
        issuer: issuer.trim(),
        label: label.trim(),
        secret: normalized,
        algorithm,
        digits,
        period: periodNum,
      });
      router.back();
    } catch (error) {
      setErrors({ form: (error as Error).message });
      setSaving(false);
    }
  }

  function scrollToFirstError(next: Errors) {
    const key = (["label", "secret", "period", "form"] as const).find((k) => next[k]);
    if (!key) return;
    const inset = Platform.OS === "ios" ? headerHeight + 16 : 16;
    const minOffset = Platform.OS === "ios" ? -headerHeight : 0;
    requestAnimationFrame(() => {
      const scroll = scrollRef.current;
      const anchor = errorAnchors.current[key];
      const inner = scroll?.getInnerViewRef();
      if (!scroll || !anchor || !inner) return;
      anchor.measureLayout(
        inner,
        (_x, y) => scroll.scrollTo({ y: Math.max(minOffset, y - inset), animated: true }),
        () => scroll.scrollToEnd({ animated: true }),
      );
    });
  }

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.card,
      color: colors.text,
      borderColor: colors.border,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        <Pressable
          style={[styles.choice, { backgroundColor: colors.card }]}
          onPress={() => router.push("/scan")}
        >
          <Text style={[styles.choiceTitle, { color: colors.text }]}>Scan QR code</Text>
          <Text style={[styles.choiceHint, { color: colors.muted }]}>
            Use the camera to read a setup QR code
          </Text>
        </Pressable>

        <Pressable
          style={[styles.choice, { backgroundColor: colors.card }]}
          onPress={() => setShowManual(true)}
        >
          <Text style={[styles.choiceTitle, { color: colors.text }]}>
            Enter key manually
          </Text>
          <Text style={[styles.choiceHint, { color: colors.muted }]}>
            Type the secret from the service&apos;s setup page
          </Text>
        </Pressable>

        {manualOpen ? (
          <View style={[styles.form, { backgroundColor: colors.card }]}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>Issuer</Text>
            <TextInput
              style={inputStyle}
              value={issuer}
              onChangeText={setIssuer}
              placeholder="e.g. GitHub (optional)"
              placeholderTextColor={colors.muted}
            />

            <View
              ref={(node) => {
                errorAnchors.current.label = node;
              }}
              style={styles.fieldGroup}
            >
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Label</Text>
              <TextInput
                style={inputStyle}
                value={label}
                onChangeText={setLabel}
                placeholder="e.g. name@example.com"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {errors.label ? (
                <Text style={[styles.error, { color: colors.danger }]}>{errors.label}</Text>
              ) : null}
            </View>

            <View
              ref={(node) => {
                errorAnchors.current.secret = node;
              }}
              style={styles.fieldGroup}
            >
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>Secret</Text>
              <TextInput
                style={inputStyle}
                value={secret}
                onChangeText={setSecret}
                placeholder="Base32 key"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {errors.secret ? (
                <Text style={[styles.error, { color: colors.danger }]}>{errors.secret}</Text>
              ) : null}
            </View>

            <Pressable onPress={() => setAdvanced(!advanced)}>
              <Text style={[styles.advancedToggle, { color: colors.accent }]}>
                {advanced ? "Hide advanced options" : "Advanced options"}
              </Text>
            </Pressable>

            {advanced ? (
              <View style={styles.advanced}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Algorithm</Text>
                <View style={styles.segmentRow}>
                  {ALGORITHMS.map((value) => (
                    <Pressable
                      key={value}
                      onPress={() => setAlgorithm(value)}
                      style={[
                        styles.segment,
                        {
                          borderColor: colors.border,
                          backgroundColor:
                            algorithm === value ? colors.accent : colors.background,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: algorithm === value ? "#FFFFFF" : colors.text,
                          fontSize: 14,
                        }}
                      >
                        {value}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Digits</Text>
                <View style={styles.segmentRow}>
                  {DIGITS.map((value) => (
                    <Pressable
                      key={value}
                      onPress={() => setDigits(value)}
                      style={[
                        styles.segment,
                        {
                          borderColor: colors.border,
                          backgroundColor:
                            digits === value ? colors.accent : colors.background,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: digits === value ? "#FFFFFF" : colors.text,
                          fontSize: 14,
                        }}
                      >
                        {value}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View
                  ref={(node) => {
                    errorAnchors.current.period = node;
                  }}
                  style={styles.fieldGroup}
                >
                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                    Period (seconds)
                  </Text>
                  <TextInput
                    style={inputStyle}
                    value={period}
                    onChangeText={setPeriod}
                    keyboardType="number-pad"
                    placeholder="30"
                    placeholderTextColor={colors.muted}
                  />
                  {errors.period ? (
                    <Text style={[styles.error, { color: colors.danger }]}>
                      {errors.period}
                    </Text>
                  ) : null}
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

            <Pressable
              style={[styles.saveButton, { backgroundColor: colors.accent }]}
              onPress={save}
              disabled={saving}
            >
              <Text style={styles.saveButtonText}>
                {saving ? "Saving…" : "Save account"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  choice: { borderRadius: 12, padding: 16, gap: 4 },
  choiceTitle: { fontSize: 17, fontWeight: "600" },
  choiceHint: { fontSize: 14 },
  form: { borderRadius: 12, padding: 16, gap: 6 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, marginTop: 8 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  error: { fontSize: 13 },
  advancedToggle: { fontSize: 15, marginTop: 10 },
  advanced: { gap: 6 },
  segmentRow: { flexDirection: "row", gap: 8 },
  segment: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  saveButton: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 14,
  },
  saveButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
});