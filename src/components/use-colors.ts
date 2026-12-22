import { useColorScheme } from "react-native";

export type Colors = {
  background: string;
  card: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  soft: string;
  border: string;
  inputBorder: string;
  danger: string;
  ringWarning: string;
  ringUrgent: string;
  shadow: string;
  toastBackground: string;
  toastText: string;
  toastSuccess: string;
  toastError: string;
};

const light: Colors = {
  background: "#E3ECFF",
  card: "#FFFFFF",
  text: "#0A1F4D",
  muted: "#4A5F8F",
  accent: "#1D56E0",
  onAccent: "#FFFFFF",
  soft: "#D0DFFF",
  border: "#CBDAFA",
  inputBorder: "#6B82B8",
  danger: "#B3261E",
  ringWarning: "#E89A00",
  ringUrgent: "#D92D20",
  shadow: "#0A1F4D",
  toastBackground: "#0A1F4D",
  toastText: "#FFFFFF",
  toastSuccess: "#8DB4FF",
  toastError: "#FFB4AB",
};

const dark: Colors = {
  background: "#081433",
  card: "#15285A",
  text: "#F1F5FF",
  muted: "#AABDE8",
  accent: "#8DB4FF",
  onAccent: "#081433",
  soft: "#1D3470",
  border: "#2A4080",
  inputBorder: "#6F8BCB",
  danger: "#FFB4AB",
  ringWarning: "#FFD54A",
  ringUrgent: "#FF6B5E",
  shadow: "#000000",
  toastBackground: "#F1F5FF",
  toastText: "#0A1F4D",
  toastSuccess: "#1D56E0",
  toastError: "#B3261E",
};

// Fixed in light and dark: the lock cover and the scan screen.
export const lockBackground = "#1D56E0";
export const lockText = "#FFFFFF";
export const lockButton = "#FFFFFF";
export const lockButtonText = "#123A9C";
export const scanBackground = "#050B1C";
export const scanText = "#FFFFFF";
export const scanButton = "#1D3470";
export const scanFrame = "#8DB4FF";
export const scanMuted = "#AABDE8";
export const scanDanger = "#FFB4AB";
export const scanScrim = "rgba(5, 11, 28, 0.72)";
export const scrim = "rgba(0, 0, 0, 0.4)";

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}