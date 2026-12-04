import { Point2D, RoomObstacle } from '../types/ceiling';

export interface AxisRectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface WorldBounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function getClampedObstacleFrame(
  obs: RoomObstacle,
  Lx: number,
  Ly: number,
  bounds?: WorldBounds2D
) {
  const bMinX = bounds ? Math.min(0, bounds.minX) : 0;
  const bMaxX = bounds ? Math.max(Lx, bounds.maxX) : Lx;
  const bMinY = bounds ? Math.min(0, bounds.minY) : 0;
  const bMaxY = bounds ? Math.max(Ly, bounds.maxY) : Ly;
  const x = Math.max(bMinX, Math.min(bMaxX, obs.xMm));
  const y = Math.max(bMinY, Math.min(bMaxY, obs.yMm));
  const w = Math.min(bMaxX - x, Math.max(40, obs.widthMm));
  const d = Math.min(bMaxY - y, Math.max(40, obs.depthMm));
  const cx = x + w / 2;
  const cy = y + d / 2;
  const rotDeg = obs.type === 'muro' ? obs.rotationDeg || 0 : 0;
  const rotRad = (rotDeg * Math.PI) / 180;
  return { x, y, w, d, cx, cy, rotDeg, rotRad, bMinX, bMaxX, bMinY, bMaxY };
}

export function isCurvedOrRotatedObstacle(obs: RoomObstacle): boolean {
  if ((obs.type === 'colonna' || obs.type === 'scala' || obs.type === 'muro') && obs.shape === 'round') {
    return true;
  }
  if (obs.type === 'muro' && Math.abs(((obs.rotationDeg || 0) % 360)) > 0.5) {
    return true;
  }
  return false;
}

export function getCurvedWallParams(obs: RoomObstacle, w: number, d: number) {
  const tRaw = obs.wallThicknessMm ?? 150;
  const t = Math.min(Math.min(w, d) * 0.48, Math.max(40, tRaw));
  const outerRx = Math.max(20, w / 2);
  const outerRy = Math.max(20, d);
  const innerRx = Math.max(4, outerRx - t);
  const innerRy = Math.max(4, outerRy - t);
  return { t, outerRx, outerRy, innerRx, innerRy };
}

export function isPointInsideObstacle(
  obs: RoomObstacle,
  px: number,
  py: number,
  Lx: number,
  Ly: number,
  bounds?: WorldBounds2D
): boolean {
  const { x, y, w, d, cx, cy, rotRad } = getClampedObstacleFrame(obs, Lx, Ly, bounds);
  if (w < 10 || d < 10) return false;

  // Transform world point to obstacle local coordinates centered at (cx, cy)
  const dx = px - cx;
  const dy = py - cy;
  const cos = rotRad !== 0 ? Math.cos(-rotRad) : 1;
  const sin = rotRad !== 0 ? Math.sin(-rotRad) : 0;
  const u = dx * cos - dy * sin;
  const v = dx * sin + dy * cos;

  if (
    (obs.type === 'colonna' || obs.type === 'scala') &&
    obs.shape === 'round'
  ) {
    const rx = Math.max(10, w / 2);
    const ry = Math.max(10, d / 2);
    return (u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1.0;
  }

  if (obs.type === 'muro' && obs.shape === 'round') {
    if (v < -d / 2 || v > d / 2) return false;
    const { t, outerRx, outerRy, innerRx, innerRy } = getCurvedWallParams(obs, w, d);
    const dyArc = d / 2 - v; // 0 at bottom chord, d at top apex
    if (dyArc < 0) return false;
    const rOutSq = (u * u) / (outerRx * outerRx) + (dyArc * dyArc) / (outerRy * outerRy);
    if (rOutSq > 1.0) return false;
    if (outerRx <= t + 2 || outerRy <= t + 2) return true;
    const rInSq = (u * u) / (innerRx * innerRx) + (dyArc * dyArc) / (innerRy * innerRy);
    return rInSq >= 1.0;
  }

  if (rotRad === 0) {
    return px >= x && px <= x + w && py >= y && py <= y + d;
  }

  return Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2;
}

/**
 * Returns closed polygon points (in mm world space) for a curved arch wall (`muro` + `shape: 'round'`)
 * or rotated rectangular wall, suitable for SVG path & Three.js Shape extrusion.
 */
export function getCurvedWallOutline(
  obs: RoomObstacle,
  Lx: number,
  Ly: number,
  segments = 32,
  bounds?: WorldBounds2D
): Point2D[] {
  const { w, d, cx, cy, rotRad } = getClampedObstacleFrame(obs, Lx, Ly, bounds);
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const toWorld = (u: number, v: number): Point2D => ({
    x: cx + u * cos - v * sin,
    y: cy + u * sin + v * cos,
  });

  if (obs.shape !== 'round') {
    return [
      toWorld(-w / 2, -d / 2),
      toWorld(w / 2, -d / 2),
      toWorld(w / 2, d / 2),
      toWorld(-w / 2, d / 2),
    ];
  }

  const { outerRx, outerRy, innerRx, innerRy } = getCurvedWallParams(obs, w, d);
  const pts: Point2D[] = [];

  // Outer arc from left foot (phi = PI) to right foot (phi = 0)
  for (let i = 0; i <= segments; i++) {
    const phi = Math.PI * (1 - i / segments);
    const u = outerRx * Math.cos(phi);
    const v = d / 2 - outerRy * Math.sin(phi);
    pts.push(toWorld(u, v));
  }

  // Inner arc from right foot (phi = 0) back to left foot (phi = PI)
  for (let i = 0; i <= segments; i++) {
    const phi = Math.PI * (i / segments);
    const u = innerRx * Math.cos(phi);
    const v = d / 2 - innerRy * Math.sin(phi);
    pts.push(toWorld(u, v));
  }

  return pts;
}

/**
 * Returns bounding box in world coordinates accounting for optional rotation.
 */
export function getObstacleWorldAabb(
  obs: RoomObstacle,
  Lx: number,
  Ly: number,
  bounds?: WorldBounds2D
): AxisRectBox {
  const { x, y, w, d, cx, cy, rotRad, bMinX, bMaxX, bMinY, bMaxY } = getClampedObstacleFrame(
    obs,
    Lx,
    Ly,
    bounds
  );
  if (rotRad === 0) {
    return { x1: x, y1: y, x2: x + w, y2: y + d };
  }
  const cos = Math.abs(Math.cos(rotRad));
  const sin = Math.abs(Math.sin(rotRad));
  const halfW = (w * cos + d * sin) / 2;
  const halfD = (w * sin + d * cos) / 2;
  return {
    x1: Math.max(bMinX, cx - halfW),
    y1: Math.max(bMinY, cy - halfD),
    x2: Math.min(bMaxX, cx + halfW),
    y2: Math.min(bMaxY, cy + halfD),
  };
}

/**
 * Clips a list of [start, end] line intervals along an axis-aligned line against curved/rotated obstacles.
 */
export function clipIntervalsAgainstCurvedObstacles(
  intervals: Array<[number, number]>,
  isHorizontal: boolean,
  fixedCoord: number,
  curvedObs: RoomObstacle[],
  Lx: number,
  Ly: number,
  bounds?: WorldBounds2D
): Array<[number, number]> {
  if (curvedObs.length === 0 || intervals.length === 0) return intervals;

  // Filter curved obstacles whose world AABB overlaps fixedCoord
  const relevant = curvedObs.filter((obs) => {
    const aabb = getObstacleWorldAabb(obs, Lx, Ly, bounds);
    return isHorizontal
      ? fixedCoord >= aabb.y1 - 2 && fixedCoord <= aabb.y2 + 2
      : fixedCoord >= aabb.x1 - 2 && fixedCoord <= aabb.x2 + 2;
  });
  if (relevant.length === 0) return intervals;

  const result: Array<[number, number]> = [];
  const sampleStep = 5;

  for (const [segStart, segEnd] of intervals) {
    if (segEnd - segStart <= 4) continue;
    let inOpen = false;
    let openStart = segStart;

    const steps = Math.max(2, Math.ceil((segEnd - segStart) / sampleStep));
    const dt = (segEnd - segStart) / steps;

    for (let i = 0; i <= steps; i++) {
      const t = i === steps ? segEnd : segStart + i * dt;
      const px = isHorizontal ? t : fixedCoord;
      const py = isHorizontal ? fixedCoord : t;
      const blocked = relevant.some((obs) => isPointInsideObstacle(obs, px, py, Lx, Ly, bounds));

      if (!blocked && !inOpen) {
        openStart = t;
        inOpen = true;
      } else if (blocked && inOpen) {
        if (t - openStart > 8) {
          result.push([openStart, t]);
        }
        inOpen = false;
      }
    }
    if (inOpen && segEnd - openStart > 8) {
      result.push([openStart, segEnd]);
    }
  }

  return result;
}

function ellipseArcLength(rx: number, ry: number): number {
  const h = Math.pow(rx - ry, 2) / Math.pow(rx + ry, 2);
  return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

export function estimateCurvedObstaclePerimeterMm(
  obs: RoomObstacle,
  Lx: number,
  Ly: number,
  bounds?: WorldBounds2D
): number {
  const { w, d } = getClampedObstacleFrame(obs, Lx, Ly, bounds);
  if ((obs.type === 'colonna' || obs.type === 'scala') && obs.shape === 'round') {
    return ellipseArcLength(w / 2, d / 2);
  }
  if (obs.type === 'muro' && obs.shape === 'round') {
    const { t, outerRx, outerRy, innerRx, innerRy } = getCurvedWallParams(obs, w, d);
    return 0.5 * ellipseArcLength(outerRx, outerRy) + 0.5 * ellipseArcLength(innerRx, innerRy) + 2 * t;
  }
  return 2 * (w + d);
}
