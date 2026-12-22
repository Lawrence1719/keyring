import { useColorScheme } from "react-native";

export type Colors = {
  background: string;
  card: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  danger: string;
};

const light: Colors = {
  background: "#F2F2F7",
  card: "#FFFFFF",
  text: "#000000",
  muted: "#6C6C70",
  accent: "#007AFF",
  border: "#D1D1D6",
  danger: "#FF3B30",
};

const dark: Colors = {
  background: "#000000",
  card: "#1C1C1E",
  text: "#FFFFFF",
  muted: "#98989F",
  accent: "#0A84FF",
  border: "#38383A",
  danger: "#FF453A",
};

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}