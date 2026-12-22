export const DRAG_GAP = 12;

export function moveId(order: string[], id: string, to: number): string[] {
  const from = order.indexOf(id);
  if (from === -1 || order.length === 0) return order;
  const target = Math.min(Math.max(to, 0), order.length - 1);
  if (target === from) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(target, 0, id);
  return next;
}

function tops(heights: number[], gap: number): number[] {
  "worklet";
  const result: number[] = [];
  let top = 0;
  for (const height of heights) {
    result.push(top);
    top += height + gap;
  }
  return result;
}

export function targetPosition(
  heights: number[],
  gap: number,
  from: number,
  distance: number,
): number {
  "worklet";
  const count = heights.length;
  if (count === 0 || from < 0 || from >= count) return 0;
  const origins = tops(heights, gap);
  const centers = origins.map((top, i) => top + heights[i] / 2);
  const top = origins[from] + distance;
  const bottom = top + heights[from];
  let target = from;
  if (distance > 0) {
    for (let i = from + 1; i < count; i += 1) {
      if (bottom <= centers[i]) break;
      target = i;
    }
  } else if (distance < 0) {
    for (let i = from - 1; i >= 0; i -= 1) {
      if (top >= centers[i]) break;
      target = i;
    }
  }
  return target;
}

export function dragLimits(
  heights: number[],
  gap: number,
  from: number,
): { min: number; max: number } {
  "worklet";
  const count = heights.length;
  if (count === 0 || from < 0 || from >= count) return { min: 0, max: 0 };
  const origins = tops(heights, gap);
  const content = origins[count - 1] + heights[count - 1];
  return { min: origins[from] === 0 ? 0 : -origins[from], max: content - heights[from] - origins[from] };
}

export function settleDistance(
  heights: number[],
  gap: number,
  from: number,
  to: number,
): number {
  "worklet";
  const count = heights.length;
  if (count === 0 || from < 0 || from >= count || to < 0 || to >= count) return 0;
  const origins = tops(heights, gap);
  const finalTop = to > from ? origins[to] - heights[from] + heights[to] : origins[to];
  return finalTop - origins[from];
}