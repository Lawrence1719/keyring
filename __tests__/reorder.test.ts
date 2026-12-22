import { dragLimits, moveId, settleDistance, targetPosition } from "@/reorder";

const ORDER = ["a", "b", "c", "d", "e"];

describe("moveId", () => {
  it("moves the first account to the last position", () => {
    expect(moveId(ORDER, "a", 4)).toEqual(["b", "c", "d", "e", "a"]);
  });

  it("moves the last account to the first position", () => {
    expect(moveId(ORDER, "e", 0)).toEqual(["e", "a", "b", "c", "d"]);
  });

  it("moves one step down and one step up", () => {
    expect(moveId(ORDER, "b", 2)).toEqual(["a", "c", "b", "d", "e"]);
    expect(moveId(ORDER, "d", 2)).toEqual(["a", "b", "d", "c", "e"]);
  });

  it("returns the same order when the position does not change", () => {
    expect(moveId(ORDER, "c", 2)).toBe(ORDER);
  });

  it("clamps targets outside the list", () => {
    expect(moveId(ORDER, "a", 99)).toEqual(["b", "c", "d", "e", "a"]);
    expect(moveId(ORDER, "e", -5)).toEqual(["e", "a", "b", "c", "d"]);
  });

  it("changes nothing for an unknown id", () => {
    expect(moveId(ORDER, "zzz", 0)).toEqual(ORDER);
  });

  it("handles one account and an empty list", () => {
    expect(moveId(["a"], "a", 0)).toEqual(["a"]);
    expect(moveId([], "a", 0)).toEqual([]);
  });

  it("always keeps exactly the same ids", () => {
    for (const id of [...ORDER, "zzz"]) {
      for (const to of [-3, 0, 1, 3, 4, 9]) {
        const next = moveId(ORDER, id, to);
        expect([...next].sort()).toEqual([...ORDER].sort());
      }
    }
  });
});

describe("targetPosition", () => {
  const heights = [100, 60, 120];
  const gap = 12;

  it("stays put without movement", () => {
    expect(targetPosition(heights, gap, 1, 0)).toBe(1);
  });

  it("steps down when the dragged bottom edge passes the next center", () => {
    expect(targetPosition(heights, gap, 0, 40)).toBe(0);
    expect(targetPosition(heights, gap, 0, 50)).toBe(1);
    expect(targetPosition(heights, gap, 0, 150)).toBe(2);
  });

  it("steps up when the dragged top edge passes the previous center", () => {
    expect(targetPosition(heights, gap, 2, -40)).toBe(2);
    expect(targetPosition(heights, gap, 2, -50)).toBe(1);
    expect(targetPosition(heights, gap, 2, -150)).toBe(0);
  });

  it("works with equal heights too", () => {
    expect(targetPosition([96, 96, 96], 12, 0, 120)).toBe(1);
    expect(targetPosition([96, 96, 96], 12, 2, -220)).toBe(0);
  });

  it("reaches first place at the min limit and last place at the max limit", () => {
    const sets = [
      [96, 96, 96],
      [96, 96, 96, 96],
      [100, 60, 120],
      [80, 140, 70, 110],
    ];
    for (const list of sets) {
      const last = list.length - 1;
      for (let from = 0; from <= last; from += 1) {
        const limits = dragLimits(list, 12, from);
        expect(targetPosition(list, 12, from, limits.min)).toBe(0);
        expect(targetPosition(list, 12, from, limits.max)).toBe(last);
      }
    }
  });

  it("stays inside the list far past both ends", () => {
    expect(targetPosition(heights, gap, 0, 100000)).toBe(2);
    expect(targetPosition(heights, gap, 2, -100000)).toBe(0);
    expect(targetPosition(heights, gap, 1, 100000)).toBe(2);
    expect(targetPosition(heights, gap, 1, -100000)).toBe(0);
  });

  it("handles one account and an empty list", () => {
    expect(targetPosition([96], 12, 0, 500)).toBe(0);
    expect(targetPosition([96], 12, 0, -500)).toBe(0);
    expect(targetPosition([], 12, 0, 500)).toBe(0);
  });
});

describe("dragLimits", () => {
  const heights = [100, 60, 120];

  it("allows the first card to reach the bottom and the last to reach the top", () => {
    expect(dragLimits(heights, 12, 0)).toEqual({ min: 0, max: 204 });
    expect(dragLimits(heights, 12, 2)).toEqual({ min: -184, max: 0 });
  });

  it("bounds a middle card on both sides", () => {
    expect(dragLimits(heights, 12, 1)).toEqual({ min: -112, max: 132 });
  });

  it("handles one account and an empty list", () => {
    expect(dragLimits([96], 12, 0)).toEqual({ min: 0, max: 0 });
    expect(dragLimits([], 12, 0)).toEqual({ min: 0, max: 0 });
  });
});

describe("settleDistance", () => {
  const heights = [100, 60, 120];

  it("lands on the slot top after the gap closes", () => {
    expect(settleDistance(heights, 12, 0, 2)).toBe(204);
    expect(settleDistance(heights, 12, 2, 0)).toBe(-184);
    expect(settleDistance(heights, 12, 1, 1)).toBe(0);
  });

  it("matches the moved order's layout", () => {
    const order = ["a", "b", "c"];
    const byId: Record<string, number> = { a: 100, b: 60, c: 120 };
    for (const from of [0, 1, 2]) {
      for (const to of [0, 1, 2]) {
        const next = moveId(order, order[from], to);
        let top = 0;
        for (let i = 0; i < next.indexOf(order[from]); i += 1) top += byId[next[i]] + 12;
        let origin = 0;
        for (let i = 0; i < from; i += 1) origin += heights[i] + 12;
        expect(settleDistance(heights, 12, from, to)).toBe(top - origin);
      }
    }
  });
});