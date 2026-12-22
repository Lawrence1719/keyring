import * as SecureStore from "expo-secure-store";

import {
  BACKGROUND_LOCK_MS,
  LOCK_SETTING_KEY,
  onLockSettingChanged,
  readLockSetting,
  shouldLock,
  writeLockSetting,
} from "../src/lock";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __clear: () => store.clear(),
  };
});

const mockStore = SecureStore as unknown as { __clear: () => void };

beforeEach(() => {
  mockStore.__clear();
  jest.mocked(SecureStore.getItemAsync).mockClear();
});

describe("shouldLock", () => {
  const backgroundedAt = 1_000_000;

  test("cold start locks when the setting is on", () => {
    expect(
      shouldLock({ setting: "on", coldStart: true, backgroundedAt: null, nowMs: 0 }),
    ).toBe(true);
  });

  test("cold start does not lock when the setting is off", () => {
    expect(
      shouldLock({ setting: "off", coldStart: true, backgroundedAt: null, nowMs: 0 }),
    ).toBe(false);
  });

  test("cold start locks when the setting read failed", () => {
    expect(
      shouldLock({ setting: null, coldStart: true, backgroundedAt: null, nowMs: 0 }),
    ).toBe(true);
  });

  test("exactly 30 seconds in background does not lock", () => {
    expect(
      shouldLock({
        setting: "on",
        coldStart: false,
        backgroundedAt,
        nowMs: backgroundedAt + BACKGROUND_LOCK_MS,
      }),
    ).toBe(false);
  });

  test("more than 30 seconds in background locks", () => {
    expect(
      shouldLock({
        setting: "on",
        coldStart: false,
        backgroundedAt,
        nowMs: backgroundedAt + BACKGROUND_LOCK_MS + 1,
      }),
    ).toBe(true);
  });

  test("less than 30 seconds in background does not lock", () => {
    expect(
      shouldLock({
        setting: "on",
        coldStart: false,
        backgroundedAt,
        nowMs: backgroundedAt + BACKGROUND_LOCK_MS - 1,
      }),
    ).toBe(false);
  });

  test("lock off never locks on return from background", () => {
    expect(
      shouldLock({
        setting: "off",
        coldStart: false,
        backgroundedAt,
        nowMs: backgroundedAt + BACKGROUND_LOCK_MS * 10,
      }),
    ).toBe(false);
  });

  test("failed setting read locks after more than 30 seconds in background", () => {
    expect(
      shouldLock({
        setting: null,
        coldStart: false,
        backgroundedAt,
        nowMs: backgroundedAt + BACKGROUND_LOCK_MS + 1,
      }),
    ).toBe(true);
  });

  test("no recorded background time does not lock on resume", () => {
    expect(
      shouldLock({ setting: "on", coldStart: false, backgroundedAt: null, nowMs: 5 }),
    ).toBe(false);
  });
});

describe("lock setting storage", () => {
  test("unset setting reads as off", async () => {
    expect(await readLockSetting()).toBe("off");
  });

  test("on and off round-trip", async () => {
    await writeLockSetting("on");
    expect(await readLockSetting()).toBe("on");
    expect(await SecureStore.getItemAsync(LOCK_SETTING_KEY)).toBe("on");
    await writeLockSetting("off");
    expect(await readLockSetting()).toBe("off");
  });

  test("an unexpected stored value reads as a failed read", async () => {
    await SecureStore.setItemAsync(LOCK_SETTING_KEY, "yes");
    expect(await readLockSetting()).toBeNull();
  });

  test("a throwing store reads as a failed read", async () => {
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("boom"));
    expect(await readLockSetting()).toBeNull();
  });

  test("writing notifies subscribers until they unsubscribe", async () => {
    const listener = jest.fn();
    const unsubscribe = onLockSettingChanged(listener);
    await writeLockSetting("on");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await writeLockSetting("off");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});