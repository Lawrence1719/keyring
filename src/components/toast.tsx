import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { useColors } from "@/components/use-colors";

type ToastKind = "success" | "error";

const ToastContext = createContext<(message: string, kind: ToastKind) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({
  hidden,
  locked,
  children,
}: {
  hidden: boolean;
  locked: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; kind: ToastKind } | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [opacity] = useState(() => new Animated.Value(0));
  const [slide] = useState(() => new Animated.Value(12));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduceMotionRef = useRef(false);
  const hiddenRef = useRef(hidden);
  const pendingRef = useRef<{ message: string; kind: ToastKind } | null>(null);

  const dismiss = useCallback(() => {
    opacity.stopAnimation();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setToast(null);
    });
  }, [opacity]);

  const present = useCallback(
    (message: string, kind: ToastKind) => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      setToast({ message, kind });
      AccessibilityInfo.announceForAccessibility(message);
      const reduceMotion = reduceMotionRef.current;
      opacity.stopAnimation();
      slide.stopAnimation();
      opacity.setValue(0);
      slide.setValue(reduceMotion ? 0 : 12);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      Animated.timing(slide, {
        toValue: 0,
        duration: reduceMotion ? 0 : 200,
        useNativeDriver: true,
      }).start();
      timerRef.current = setTimeout(dismiss, kind === "success" ? 2000 : 5000);
    },
    [dismiss, opacity, slide],
  );

  useEffect(() => {
    hiddenRef.current = hidden;
    if (hidden) {
      // A toast queued while the Face ID prompt or backgrounding hid the app is
      // dropped once the app locks: it must never appear over the lock cover.
      if (locked) pendingRef.current = null;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      opacity.stopAnimation();
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setToast(null);
      });
      return;
    }
    const pending = pendingRef.current;
    if (pending) {
      pendingRef.current = null;
      present(pending.message, pending.kind);
    }
  }, [hidden, locked, opacity, present]);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (!cancelled) reduceMotionRef.current = value;
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      reduceMotionRef.current = value;
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const showToast = useCallback(
    (message: string, kind: ToastKind) => {
      if (hiddenRef.current) {
        pendingRef.current = { message, kind };
        return;
      }
      present(message, kind);
    },
    [present],
  );

  const bottom = keyboardHeight > 0 ? keyboardHeight + 12 : insets.bottom + 16;

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && !hidden ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden={true}
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.toast,
            {
              backgroundColor: colors.toastBackground,
              bottom,
              opacity: opacity,
              transform: [{ translateY: slide }],
            },
          ]}
        >
          <Icon
            name={toast.kind === "success" ? "success" : "error"}
            color={toast.kind === "success" ? colors.toastSuccess : colors.toastError}
          />
          <Text style={[styles.message, { color: colors.toastText }]} numberOfLines={3}>
            {toast.message}
          </Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    minHeight: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  message: { flex: 1, fontSize: 15, fontWeight: "600" },
});