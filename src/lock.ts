import * as SecureStore from "expo-secure-store";

export const LOCK_SETTING_KEY = "setting_lock";
export const BACKGROUND_LOCK_MS = 30_000;

export type LockSetting = "on" | "off";

// A null setting means the stored value could not be read; fail safe and lock.
export function shouldLock(options: {
  setting: LockSetting | null;
  coldStart: boolean;
  backgroundedAt: number | null;
  nowMs: number;
}): boolean {
  if (options.setting === "off") return false;
  if (options.coldStart) return true;
  if (options.backgroundedAt === null) return false;
  return options.nowMs - options.backgroundedAt > BACKGROUND_LOCK_MS;
}

// Shared current lock state, read at action time (e.g. a stale delete alert).
// Starts locked so nothing can act before the layout has decided.
let lockedState = true;

export function isLocked(): boolean {
  return lockedState;
}

export function setLockedState(locked: boolean): void {
  lockedState = locked;
}

export async function readLockSetting(): Promise<LockSetting | null> {
  try {
    const raw = await SecureStore.getItemAsync(LOCK_SETTING_KEY);
    if (raw === null) return "off";
    if (raw === "on" || raw === "off") return raw;
    return null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

export function onLockSettingChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function writeLockSetting(value: LockSetting): Promise<void> {
  await SecureStore.setItemAsync(LOCK_SETTING_KEY, value);
  for (const listener of listeners) listener();
}