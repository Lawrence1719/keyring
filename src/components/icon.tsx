import { SymbolView } from "expo-symbols";

const ICONS = {
  add: { ios: "plus", android: "add" },
  settings: { ios: "gearshape", android: "settings" },
  back: { ios: "chevron.left", android: "arrow_back" },
  search: { ios: "magnifyingglass", android: "search" },
  copy: { ios: "doc.on.doc", android: "content_copy" },
  edit: { ios: "pencil", android: "edit" },
  moveUp: { ios: "arrow.up", android: "arrow_upward" },
  moveDown: { ios: "arrow.down", android: "arrow_downward" },
  scan: { ios: "qrcode.viewfinder", android: "qr_code_scanner" },
  keyboard: { ios: "keyboard", android: "keyboard" },
  lock: { ios: "lock", android: "lock" },
  backup: { ios: "square.and.arrow.up", android: "upload_file" },
  import: { ios: "square.and.arrow.down", android: "download" },
  chevron: { ios: "chevron.right", android: "chevron_right" },
  delete: { ios: "trash", android: "delete" },
  success: { ios: "checkmark.circle.fill", android: "check_circle" },
  error: { ios: "exclamationmark.circle.fill", android: "error" },
  clear: { ios: "xmark.circle.fill", android: "cancel" },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  color,
  size = 20,
}: {
  name: IconName;
  color: string;
  size?: number;
}) {
  const symbol = ICONS[name];
  return (
    <SymbolView
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android }}
      size={size}
      tintColor={color}
      accessibilityElementsHidden={true}
      importantForAccessibility="no-hide-descendants"
    />
  );
}