export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Drops repeated points and points that lie on a straight line between their neighbours. */
export function simplifyPolyline(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (last && last.x === point.x && last.y === point.y) continue;
    result.push(point);
    while (result.length >= 3) {
      const a = result[result.length - 3]!;
      const b = result[result.length - 2]!;
      const c = result[result.length - 1]!;
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cross) > 1e-9) break;
      result.splice(result.length - 2, 1);
    }
  }
  return result;
}

function towards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length === 0) return from;
  const ratio = distance / length;
  return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
}

/** SVG path through the points with rounded corners (quadratic curves). */
export function roundedPolylinePath(points: readonly Point[], radius: number): string {
  const [first, ...rest] = simplifyPolyline(points);
  if (!first) return '';
  const all = [first, ...rest];
  let path = `M ${round(first.x)} ${round(first.y)}`;
  for (let index = 1; index < all.length; index++) {
    const current = all[index]!;
    const previous = all[index - 1]!;
    const next = all[index + 1];
    if (!next) {
      path += ` L ${round(current.x)} ${round(current.y)}`;
      break;
    }
    const corner = Math.min(
      radius,
      Math.hypot(current.x - previous.x, current.y - previous.y) / 2,
      Math.hypot(next.x - current.x, next.y - current.y) / 2,
    );
    const before = towards(current, previous, corner);
    const after = towards(current, next, corner);
    path +=
      ` L ${round(before.x)} ${round(before.y)}` +
      ` Q ${round(current.x)} ${round(current.y)} ${round(after.x)} ${round(after.y)}`;
  }
  return path;
}

export function unionBounds(rects: readonly Rect[], points: readonly Point[] = []): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rect of rects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
