import {
  DEFAULT_AKIFIX_CEILING_CATALOG,
  DEFAULT_BASE_PRICES,
  FIXTURE_CATALOG,
  resolveCatalogSelection,
} from './catalog';
import { buildComputoFromStructuralMetrics } from './computoMetrico';
import {
  clipIntervalsAgainstCurvedObstacles,
  estimateCurvedObstaclePerimeterMm,
  getObstacleWorldAabb,
  isCurvedOrRotatedObstacle,
  isPointInsideObstacle,
} from './obstacleGeometry';
import {
  buildRoomGeometry,
  clipAxisLineAgainstPolygon,
  computePolygonAreaMm2,
  computePolygonPerimeterMm,
  intersectIntervalLists,
  isPointInPolygon,
  RoomGeometryInfo,
} from './roomGeometry';
import {
  ArticlesCatalog,
  BomItem,
  CheckStatus,
  CutCorner,
  DropCeilingZone,
  FixturePlacement,
  GridAlignment,
  GridOrientation,
  GridSegment,
  GridTileCell,
  HangerPoint,
  PanelPreset,
  Point2D,
  ProfilePreset,
  RoomConfig,
  RoomObstacle,
  StructuralResult,
  VerificationCheck,
} from '../types/ceiling';

const MODULE_MM = 600;
const STEEL_E_MPA = 210000;
const GRAVITY = 9.81;

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function getRoomRectsAndGeom(room: RoomConfig): {
  geom: RoomGeometryInfo;
  polygon: Point2D[];
  rects: RectBox[];
} {
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const geom = buildRoomGeometry(room, 28);
  const { minX, maxX, minY, maxY } = geom.bounds;

  if (room.shape === 'custom') {
    return {
      geom,
      polygon: geom.polygon,
      rects: [{ x1: minX, y1: minY, x2: maxX, y2: maxY }],
    };
  }

  if (room.shape === 'rect') {
    return {
      geom,
      polygon: geom.polygon,
      rects: [
        geom.hasCurvedWall
          ? { x1: minX, y1: minY, x2: maxX, y2: maxY }
          : { x1: 0, y1: 0, x2: Lx, y2: Ly },
      ],
    };
  }

  const cx = Math.min(Math.max(300, room.cutLengthMm), Lx - 600);
  const cy = Math.min(Math.max(300, room.cutWidthMm), Ly - 600);
  const corner: CutCorner = room.cutCorner || 'top-right';

  if (!geom.hasCurvedWall) {
    let rects: RectBox[] = [];
    switch (corner) {
      case 'top-right':
        rects = [
          { x1: 0, y1: 0, x2: Lx - cx, y2: cy },
          { x1: 0, y1: cy, x2: Lx, y2: Ly },
        ];
        break;
      case 'top-left':
        rects = [
          { x1: cx, y1: 0, x2: Lx, y2: cy },
          { x1: 0, y1: cy, x2: Lx, y2: Ly },
        ];
        break;
      case 'bottom-right':
        rects = [
          { x1: 0, y1: 0, x2: Lx, y2: Ly - cy },
          { x1: 0, y1: Ly - cy, x2: Lx - cx, y2: Ly },
        ];
        break;
      case 'bottom-left':
      default:
        rects = [
          { x1: 0, y1: 0, x2: Lx, y2: Ly - cy },
          { x1: cx, y1: Ly - cy, x2: Lx, y2: Ly },
        ];
        break;
    }
    return {
      geom,
      polygon: geom.polygon,
      rects,
    };
  }

  let cutBox: RectBox;
  switch (corner) {
    case 'top-right':
      cutBox = { x1: Lx - cx, y1: minY, x2: maxX, y2: cy };
      break;
    case 'top-left':
      cutBox = { x1: minX, y1: minY, x2: cx, y2: cy };
      break;
    case 'bottom-right':
      cutBox = { x1: Lx - cx, y1: Ly - cy, x2: maxX, y2: maxY };
      break;
    case 'bottom-left':
    default:
      cutBox = { x1: minX, y1: Ly - cy, x2: cx, y2: maxY };
      break;
  }

  return {
    geom,
    polygon: geom.polygon,
    rects: subtractRectFromBox({ x1: minX, y1: minY, x2: maxX, y2: maxY }, cutBox),
  };
}

function intersectRect(a: RectBox, b: RectBox): RectBox | null {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  if (x2 - x1 <= 0.5 || y2 - y1 <= 0.5) return null;
  return { x1, y1, x2, y2 };
}

function subtractRectFromBox(box: RectBox, cut: RectBox): RectBox[] {
  const inter = intersectRect(box, cut);
  if (!inter) return [box];
  const out: RectBox[] = [];
  if (inter.x1 > box.x1 + 0.5) out.push({ x1: box.x1, y1: box.y1, x2: inter.x1, y2: box.y2 });
  if (inter.x2 < box.x2 - 0.5) out.push({ x1: inter.x2, y1: box.y1, x2: box.x2, y2: box.y2 });
  if (inter.y1 > box.y1 + 0.5) out.push({ x1: inter.x1, y1: box.y1, x2: inter.x2, y2: inter.y1 });
  if (inter.y2 < box.y2 - 0.5) out.push({ x1: inter.x1, y1: inter.y2, x2: inter.x2, y2: box.y2 });
  return out;
}

function subtractBoxes(baseBoxes: RectBox[], cuts: RectBox[]): RectBox[] {
  let current = [...baseBoxes];
  for (const cut of cuts) {
    current = current.flatMap((b) => subtractRectFromBox(b, cut));
    if (current.length === 0) break;
  }
  return current;
}

function intersectBoxLists(aList: RectBox[], bList: RectBox[]): RectBox[] {
  const out: RectBox[] = [];
  for (const a of aList) {
    for (const b of bList) {
      const inter = intersectRect(a, b);
      if (inter) out.push(inter);
    }
  }
  return out;
}

function clampObstacleBox(
  obs: RoomObstacle,
  Lx: number,
  Ly: number,
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): RectBox | null {
  const bMinX = bounds ? Math.min(0, bounds.minX) : 0;
  const bMaxX = bounds ? Math.max(Lx, bounds.maxX) : Lx;
  const bMinY = bounds ? Math.min(0, bounds.minY) : 0;
  const bMaxY = bounds ? Math.max(Ly, bounds.maxY) : Ly;
  const x1 = Math.max(bMinX, Math.min(bMaxX, obs.xMm));
  const y1 = Math.max(bMinY, Math.min(bMaxY, obs.yMm));
  const x2 = Math.min(bMaxX, x1 + Math.max(40, obs.widthMm));
  const y2 = Math.min(bMaxY, y1 + Math.max(40, obs.depthMm));
  if (x2 - x1 < 10 || y2 - y1 < 10) return null;
  return { x1, y1, x2, y2 };
}

interface RawEdgeSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthMm: number;
  outNx: number;
  outNy: number;
}

function measureBoxesRegion(boxes: RectBox[]): {
  areaMm2: number;
  perimeterMm: number;
  edges: RawEdgeSegment[];
} {
  if (boxes.length === 0) return { areaMm2: 0, perimeterMm: 0, edges: [] };

  const xSet = new Set<number>();
  const ySet = new Set<number>();
  for (const b of boxes) {
    xSet.add(Math.round(b.x1));
    xSet.add(Math.round(b.x2));
    ySet.add(Math.round(b.y1));
    ySet.add(Math.round(b.y2));
  }
  const xs = Array.from(xSet).sort((a, b) => a - b);
  const ys = Array.from(ySet).sort((a, b) => a - b);
  if (xs.length < 2 || ys.length < 2) return { areaMm2: 0, perimeterMm: 0, edges: [] };

  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const filled: boolean[][] = Array.from({ length: nx }, () => Array(ny).fill(false));

  let areaMm2 = 0;
  for (let i = 0; i < nx; i++) {
    const mx = (xs[i] + xs[i + 1]) / 2;
    const w = xs[i + 1] - xs[i];
    if (w <= 0.5) continue;
    for (let j = 0; j < ny; j++) {
      const my = (ys[j] + ys[j + 1]) / 2;
      const h = ys[j + 1] - ys[j];
      if (h <= 0.5) continue;
      if (boxes.some((b) => mx >= b.x1 && mx <= b.x2 && my >= b.y1 && my <= b.y2)) {
        filled[i][j] = true;
        areaMm2 += w * h;
      }
    }
  }

  let perimeterMm = 0;
  const edges: RawEdgeSegment[] = [];

  for (let i = 0; i < nx; i++) {
    const xA = xs[i];
    const xB = xs[i + 1];
    const w = xB - xA;
    if (w <= 0.5) continue;
    for (let j = 0; j < ny; j++) {
      if (!filled[i][j]) continue;
      const yA = ys[j];
      const yB = ys[j + 1];
      const h = yB - yA;
      if (h <= 0.5) continue;

      if (j === 0 || !filled[i][j - 1]) {
        perimeterMm += w;
        edges.push({ x1: xA, y1: yA, x2: xB, y2: yA, lengthMm: w, outNx: 0, outNy: -1 });
      }
      if (j === ny - 1 || !filled[i][j + 1]) {
        perimeterMm += w;
        edges.push({ x1: xA, y1: yB, x2: xB, y2: yB, lengthMm: w, outNx: 0, outNy: 1 });
      }
      if (i === 0 || !filled[i - 1][j]) {
        perimeterMm += h;
        edges.push({ x1: xA, y1: yA, x2: xA, y2: yB, lengthMm: h, outNx: -1, outNy: 0 });
      }
      if (i === nx - 1 || !filled[i + 1][j]) {
        perimeterMm += h;
        edges.push({ x1: xB, y1: yA, x2: xB, y2: yB, lengthMm: h, outNx: 1, outNy: 0 });
      }
    }
  }

  return { areaMm2, perimeterMm, edges };
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1];
    const curr = sorted[i];
    if (curr[0] <= prev[1] + 2) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      out.push(curr);
    }
  }
  return out;
}

function clipHorizontalLine(
  y: number,
  xStart: number,
  xEnd: number,
  rects: RectBox[],
  curvedObs: RoomObstacle[] = [],
  Lx = 0,
  Ly = 0,
  roomPolygon?: Point2D[],
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  for (const r of rects) {
    if (y > r.y1 + 1 && y < r.y2 - 1) {
      const a = Math.max(xStart, r.x1);
      const b = Math.min(xEnd, r.x2);
      if (b - a > 1) intervals.push([a, b]);
    }
  }
  let current = mergeIntervals(intervals);
  if (roomPolygon && current.length > 0) {
    const polyIntervals = clipAxisLineAgainstPolygon(roomPolygon, true, y);
    current = intersectIntervalLists(current, polyIntervals);
  }
  if (curvedObs.length === 0 || current.length === 0) return current;
  return clipIntervalsAgainstCurvedObstacles(current, true, y, curvedObs, Lx, Ly, bounds);
}

function clipVerticalLine(
  x: number,
  yStart: number,
  yEnd: number,
  rects: RectBox[],
  curvedObs: RoomObstacle[] = [],
  Lx = 0,
  Ly = 0,
  roomPolygon?: Point2D[],
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  for (const r of rects) {
    if (x > r.x1 + 1 && x < r.x2 - 1) {
      const a = Math.max(yStart, r.y1);
      const b = Math.min(yEnd, r.y2);
      if (b - a > 1) intervals.push([a, b]);
    }
  }
  let current = mergeIntervals(intervals);
  if (roomPolygon && current.length > 0) {
    const polyIntervals = clipAxisLineAgainstPolygon(roomPolygon, false, x);
    current = intersectIntervalLists(current, polyIntervals);
  }
  if (curvedObs.length === 0 || current.length === 0) return current;
  return clipIntervalsAgainstCurvedObstacles(current, false, x, curvedObs, Lx, Ly, bounds);
}

function isPointInsideRects(x: number, y: number, rects: RectBox[], margin = 5): boolean {
  return rects.some((r) => x >= r.x1 + margin && x <= r.x2 - margin && y >= r.y1 + margin && y <= r.y2 - margin);
}

function measureCurvedObstaclesInBoxes(
  curvedObs: RoomObstacle[],
  activeBoxes: RectBox[],
  Lx: number,
  Ly: number,
  roomPolygon?: Point2D[],
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): { areaMm2: number; perimeterMm: number } {
  if (curvedObs.length === 0 || activeBoxes.length === 0) {
    return { areaMm2: 0, perimeterMm: 0 };
  }

  let areaMm2 = 0;
  let perimeterMm = 0;

  const boxMinX = Math.min(...activeBoxes.map((b) => b.x1));
  const boxMaxX = Math.max(...activeBoxes.map((b) => b.x2));
  const boxMinY = Math.min(...activeBoxes.map((b) => b.y1));
  const boxMaxY = Math.max(...activeBoxes.map((b) => b.y2));

  const aabbs = curvedObs.map((o) => getObstacleWorldAabb(o, Lx, Ly, bounds));
  const minX = Math.max(boxMinX, Math.min(...aabbs.map((b) => b.x1)));
  const maxX = Math.min(boxMaxX, Math.max(...aabbs.map((b) => b.x2)));
  const minY = Math.max(boxMinY, Math.min(...aabbs.map((b) => b.y1)));
  const maxY = Math.min(boxMaxY, Math.max(...aabbs.map((b) => b.y2)));

  if (maxX > minX && maxY > minY) {
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const step = Math.max(20, Math.ceil(Math.sqrt((spanX * spanY) / 30000)));
    const cols = Math.max(1, Math.ceil(spanX / step));
    const rows = Math.max(1, Math.ceil(spanY / step));
    const dx = spanX / cols;
    const dy = spanY / rows;
    const cellArea = dx * dy;

    if (cellArea > 0.1) {
      for (let i = 0; i < cols; i++) {
        const px = minX + (i + 0.5) * dx;
        for (let j = 0; j < rows; j++) {
          const py = minY + (j + 0.5) * dy;
          if (!isPointInsideRects(px, py, activeBoxes, 0)) continue;
          if (roomPolygon && !isPointInPolygon(px, py, roomPolygon)) continue;
          if (curvedObs.some((obs) => isPointInsideObstacle(obs, px, py, Lx, Ly, bounds))) {
            areaMm2 += cellArea;
          }
        }
      }
    }
  }

  for (const obs of curvedObs) {
    const aabb = getObstacleWorldAabb(obs, Lx, Ly, bounds);
    const hasOverlap = activeBoxes.some((b) => intersectRect(b, aabb) !== null);
    if (hasOverlap) {
      perimeterMm += estimateCurvedObstaclePerimeterMm(obs, Lx, Ly, bounds);
    }
  }

  return { areaMm2, perimeterMm };
}

function measureBlockedBoxesInsidePolygon(
  blockingBoxes: RectBox[],
  roomPolygon: Point2D[]
): { blockedAreaMm2: number; perimeterDeltaMm: number } {
  if (blockingBoxes.length === 0) return { blockedAreaMm2: 0, perimeterDeltaMm: 0 };

  const minX = Math.min(...blockingBoxes.map((b) => b.x1));
  const maxX = Math.max(...blockingBoxes.map((b) => b.x2));
  const minY = Math.min(...blockingBoxes.map((b) => b.y1));
  const maxY = Math.max(...blockingBoxes.map((b) => b.y2));

  let blockedAreaMm2 = 0;
  if (maxX > minX && maxY > minY) {
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const step = Math.max(20, Math.ceil(Math.sqrt((spanX * spanY) / 30000)));
    const cols = Math.max(1, Math.ceil(spanX / step));
    const rows = Math.max(1, Math.ceil(spanY / step));
    const dx = spanX / cols;
    const dy = spanY / rows;
    const cellArea = dx * dy;

    if (cellArea > 0.1) {
      for (let i = 0; i < cols; i++) {
        const px = minX + (i + 0.5) * dx;
        for (let j = 0; j < rows; j++) {
          const py = minY + (j + 0.5) * dy;
          if (isPointInsideRects(px, py, blockingBoxes, 0) && isPointInPolygon(px, py, roomPolygon)) {
            blockedAreaMm2 += cellArea;
          }
        }
      }
    }
  }

  const boxMetrics = measureBoxesRegion(blockingBoxes);
  let perimeterDeltaMm = 0;
  for (const edge of boxMetrics.edges) {
    const mx = (edge.x1 + edge.x2) / 2;
    const my = (edge.y1 + edge.y2) / 2;
    const outX = mx + edge.outNx * 6;
    const outY = my + edge.outNy * 6;
    if (isPointInPolygon(outX, outY, roomPolygon)) {
      perimeterDeltaMm += edge.lengthMm;
    } else if (isPointInPolygon(mx - edge.outNx * 6, my - edge.outNy * 6, roomPolygon)) {
      // Edge sits flush along an outer room wall: cancels the occluded outer wall-angle span
      perimeterDeltaMm -= edge.lengthMm;
    }
  }

  return { blockedAreaMm2, perimeterDeltaMm };
}

function getCellPolygonVisibilityRatio(
  clipRects: Array<{ x: number; y: number; w: number; h: number }>,
  roomPolygon: Point2D[]
): number {
  if (clipRects.length === 0) return 0;
  let totalArea = 0;
  let insideWeighted = 0;
  const n = 6;

  for (const cr of clipRects) {
    const area = cr.w * cr.h;
    if (area <= 0) continue;
    totalArea += area;

    const c1 = isPointInPolygon(cr.x + 2, cr.y + 2, roomPolygon);
    const c2 = isPointInPolygon(cr.x + cr.w - 2, cr.y + 2, roomPolygon);
    const c3 = isPointInPolygon(cr.x + cr.w - 2, cr.y + cr.h - 2, roomPolygon);
    const c4 = isPointInPolygon(cr.x + 2, cr.y + cr.h - 2, roomPolygon);
    const mid = isPointInPolygon(cr.x + cr.w / 2, cr.y + cr.h / 2, roomPolygon);

    const hasVertexInside = roomPolygon.some(
      (p) => p.x >= cr.x - 2 && p.x <= cr.x + cr.w + 2 && p.y >= cr.y - 2 && p.y <= cr.y + cr.h + 2
    );

    if (c1 && c2 && c3 && c4 && mid && !hasVertexInside) {
      insideWeighted += area;
      continue;
    }

    let inPts = 0;
    for (let ix = 0; ix < n; ix++) {
      const px = cr.x + ((ix + 0.5) / n) * cr.w;
      for (let iy = 0; iy < n; iy++) {
        const py = cr.y + ((iy + 0.5) / n) * cr.h;
        if (isPointInPolygon(px, py, roomPolygon)) {
          inPts++;
        }
      }
    }
    insideWeighted += area * (inPts / (n * n));
  }

  return totalArea > 0 ? insideWeighted / totalArea : 0;
}

function getCellCurveVisibilityRatio(
  clipRects: Array<{ x: number; y: number; w: number; h: number }>,
  curvedObs: RoomObstacle[],
  Lx: number,
  Ly: number,
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): number {
  if (curvedObs.length === 0 || clipRects.length === 0) return 1;
  let totalArea = 0;
  let freeWeighted = 0;
  const n = 6;
  for (const cr of clipRects) {
    const area = cr.w * cr.h;
    if (area <= 0) continue;
    totalArea += area;
    let freePts = 0;
    for (let ix = 0; ix < n; ix++) {
      const px = cr.x + ((ix + 0.5) / n) * cr.w;
      for (let iy = 0; iy < n; iy++) {
        const py = cr.y + ((iy + 0.5) / n) * cr.h;
        if (!curvedObs.some((obs) => isPointInsideObstacle(obs, px, py, Lx, Ly, bounds))) {
          freePts++;
        }
      }
    }
    freeWeighted += area * (freePts / (n * n));
  }
  return totalArea > 0 ? freeWeighted / totalArea : 1;
}

function getGridOrigin(totalSpan: number, alignment: GridAlignment): number {
  if (alignment === 'corner') return 0;
  const nFull = Math.floor(totalSpan / MODULE_MM);
  const rem = totalSpan - nFull * MODULE_MM;
  if (alignment === 'centered') {
    const start = rem / 2;
    return start > 0 ? start - MODULE_MM : 0;
  }
  const base = rem / 2 + MODULE_MM / 2;
  return base > 0 ? base - Math.ceil(base / MODULE_MM) * MODULE_MM : 0;
}

function computeStatus(ratio: number): CheckStatus {
  if (ratio <= 0.85) return 'ok';
  if (ratio <= 1.0) return 'warning';
  return 'fail';
}

function evaluateAlignmentScore(
  room: RoomConfig,
  activeRects: RectBox[],
  curvedBlockingObs: RoomObstacle[],
  roomPolygon: Point2D[] | undefined,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  alignment: GridAlignment
): number {
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const originX = getGridOrigin(Lx, alignment);
  const originY = getGridOrigin(Ly, alignment);
  const colStart = Math.floor((bounds.minX - originX) / MODULE_MM);
  const colEnd = Math.ceil((bounds.maxX - originX) / MODULE_MM);
  const rowStart = Math.floor((bounds.minY - originY) / MODULE_MM);
  const rowEnd = Math.ceil((bounds.maxY - originY) / MODULE_MM);
  const curvedAabbs = curvedBlockingObs.map((o) => getObstacleWorldAabb(o, Lx, Ly, bounds));

  let minDim = MODULE_MM;
  let fullCount = 0;

  for (let row = rowStart; row < rowEnd; row++) {
    for (let col = colStart; col < colEnd; col++) {
      const x = originX + col * MODULE_MM;
      const y = originY + row * MODULE_MM;
      const cellBox: RectBox = { x1: x, y1: y, x2: x + MODULE_MM, y2: y + MODULE_MM };
      const clipRects: Array<{ x: number; y: number; w: number; h: number }> = [];
      let clippedArea = 0;
      let cellMinDim = MODULE_MM;
      for (const r of activeRects) {
        const inter = intersectRect(cellBox, r);
        if (inter) {
          const w = inter.x2 - inter.x1;
          const h = inter.y2 - inter.y1;
          clippedArea += w * h;
          clipRects.push({ x: inter.x1, y: inter.y1, w, h });
          cellMinDim = Math.min(cellMinDim, w, h);
        }
      }
      let ratio = clippedArea / (MODULE_MM * MODULE_MM);
      if (ratio < 0.005) continue;

      if (roomPolygon) {
        const polyVis = getCellPolygonVisibilityRatio(clipRects, roomPolygon);
        ratio *= polyVis;
        if (ratio < 0.015) continue;
        if (polyVis < 0.985) {
          cellMinDim = Math.min(cellMinDim, Math.max(40, polyVis * MODULE_MM));
        }
      }

      if (
        curvedBlockingObs.length > 0 &&
        curvedAabbs.some((ab) => intersectRect(cellBox, ab) !== null)
      ) {
        const curveVis = getCellCurveVisibilityRatio(clipRects, curvedBlockingObs, Lx, Ly, bounds);
        ratio *= curveVis;
        if (ratio < 0.015) continue;
        if (curveVis < 0.985) {
          cellMinDim = Math.min(cellMinDim, Math.max(40, curveVis * MODULE_MM));
        }
      }

      if (ratio > 0.992) {
        fullCount++;
      } else if (cellMinDim < minDim) {
        minDim = cellMinDim;
      }
    }
  }
  return minDim * 10 + fullCount;
}

function getBlockingAndDropObstacles(
  room: RoomConfig,
  effectiveCeilingHeightMm: number,
  bounds?: { minX: number; maxX: number; minY: number; maxY: number }
): {
  blockingBoxes: RectBox[];
  curvedBlockingObs: RoomObstacle[];
  dropSpecs: Array<{ obs: RoomObstacle; box: RectBox; dropCeilH: number }>;
} {
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const blockingBoxes: RectBox[] = [];
  const curvedBlockingObs: RoomObstacle[] = [];
  const dropSpecs: Array<{ obs: RoomObstacle; box: RectBox; dropCeilH: number }> = [];

  for (const obs of room.obstacles || []) {
    const box = clampObstacleBox(obs, Lx, Ly, bounds);
    if (!box) continue;

    if (obs.type === 'abbasso') {
      const dropH = Math.min(
        effectiveCeilingHeightMm - 60,
        Math.max(1800, obs.elevationMm ?? effectiveCeilingHeightMm - 300)
      );
      if (obs.abbassoMode === 'chiuso') {
        blockingBoxes.push(box);
      } else {
        dropSpecs.push({ obs, box, dropCeilH: dropH });
      }
    } else if (isCurvedOrRotatedObstacle(obs)) {
      curvedBlockingObs.push(obs);
    } else {
      // colonna rett., scala dritta, muro dritto, rientranza, soppalco interrompono il controsoffitto principale
      blockingBoxes.push(box);
    }
  }

  return { blockingBoxes, curvedBlockingObs, dropSpecs };
}

function parsePanelEdgeCompatibility(panel: PanelPreset): {
  requiresT24: boolean;
  requiresT15: boolean;
  preferredWallAngleColor: 'nero' | 'argento' | 'bianco';
} {
  const haystack = `${panel.edgeType || ''} ${panel.name || ''} ${panel.notes || ''}`;
  const requiresT24 =
    /\b(24|t24|sl24|lay-in\s*24|per\s*orditura\s*t24|su\s*sl24)\b/i.test(haystack) &&
    !/\b(15|t15|sl15|ut15|microlook)\b/i.test(panel.edgeType || '');
  const requiresT15 =
    !requiresT24 && /\b(15|t15|sl15|ut15|microlook)\b/i.test(`${panel.edgeType || ''} ${panel.notes || ''}`);

  let preferredWallAngleColor: 'nero' | 'argento' | 'bianco' = 'bianco';
  if (/\b(nero|ral\s*9005|black)\b/i.test(haystack)) {
    preferredWallAngleColor = 'nero';
  } else if (/\b(argento|silver|alluminio|inox)\b/i.test(haystack)) {
    preferredWallAngleColor = 'argento';
  }
  return { requiresT24, requiresT15, preferredWallAngleColor };
}

export function getPanelProfileCompatibilityWarning(
  panel: PanelPreset,
  profile: ProfilePreset
): string | null {
  const { requiresT24, requiresT15 } = parsePanelEdgeCompatibility(panel);
  if (requiresT24 && profile.faceWidthMm < 24) {
    return `Il pannello (${panel.edgeType || panel.sku}) richiede orditura base 24 mm (es. SL24), mentre è selezionato ${profile.seriesLabel} (${profile.faceWidthMm} mm).`;
  }
  if (requiresT15 && profile.faceWidthMm > 16) {
    return `Il pannello (${panel.edgeType || panel.sku}) è studiato per orditura stretta 15 mm (es. SL15/UT15), mentre è selezionato ${profile.seriesLabel} (${profile.faceWidthMm} mm).`;
  }
  return null;
}

/**
 * Calcola automaticamente l'orditura ottimale e compatibile in base al pannello selezionato,
 * alle dimensioni della stanza, agli obblighi presenti e alle altezze stanza / controsoffitto.
 */
export function computeAutoFramingPatch(
  room: RoomConfig,
  catalog: ArticlesCatalog = DEFAULT_AKIFIX_CEILING_CATALOG
): Partial<RoomConfig> {
  const effectiveRoomH = Math.max(2000, room.roomHeightMm || 3200);
  const effectiveCeilingH = Math.min(effectiveRoomH - 80, Math.max(1800, room.ceilingHeightMm || 2700));
  const plenum = Math.max(80, effectiveRoomH - effectiveCeilingH);

  const { geom, rects: baseRects } = getRoomRectsAndGeom(room);
  const { blockingBoxes, curvedBlockingObs, dropSpecs } = getBlockingAndDropObstacles(
    room,
    effectiveCeilingH,
    geom.bounds
  );
  const activeRects = subtractBoxes(baseRects, blockingBoxes);
  const evalRects = activeRects.length > 0 ? activeRects : baseRects;

  const maxDropPlenum = dropSpecs.reduce(
    (maxP, d) => Math.max(maxP, effectiveRoomH - d.dropCeilH),
    plenum
  );

  // 1. Optimal orientation: run main runners parallel to the longer effective span (including curved walls)
  const spanX = geom.bounds.maxX - geom.bounds.minX;
  const spanY = geom.bounds.maxY - geom.bounds.minY;
  const orientation: GridOrientation = spanX >= spanY ? 0 : 90;

  // 2. Optimal grid alignment avoiding narrow perimeter slivers (< 150 mm), accounting for curved walls & curved obstacles
  const polyForEval = geom.hasCurvedWall ? geom.polygon : undefined;
  const scoreCentered = evaluateAlignmentScore(room, evalRects, curvedBlockingObs, polyForEval, geom.bounds, 'centered');
  const scoreOffset = evaluateAlignmentScore(room, evalRects, curvedBlockingObs, polyForEval, geom.bounds, 'centered-offset');
  const alignment: GridAlignment = scoreOffset > scoreCentered ? 'centered-offset' : 'centered';

  // 3. Compatible framing system (Profile, Hanger Spacing, Hanger, Anchor, Wall Angle) for the active panel
  const {
    panel: panelPreset,
    profile: fallbackProfile,
    hanger: fallbackHanger,
    anchor: fallbackAnchor,
    wallAngle: fallbackWallAngle,
  } = resolveCatalogSelection(room, catalog);

  const panelWeight = panelPreset.weightKgM2;
  const extraKgM2 = Math.max(0, room.additionalLoadKgM2 || 0);
  const safety = Math.max(1.0, room.safetyFactor || 1.5);
  const mainBay = room.mainRunnerSpacingMm || 1200;

  const evalAreaM2 = Math.max(
    1,
    evalRects.reduce((s, r) => s + Math.max(0, (r.x2 - r.x1) * (r.y2 - r.y1)) / 1_000_000, 0)
  );
  let fixturesOnGridKg = 0;
  let maxSingleFixtureKg = 0;
  for (const fx of room.fixtures || []) {
    if (fx.independentSuspension) continue;
    const wKg = FIXTURE_CATALOG[fx.type]?.weightKg || 0;
    fixturesOnGridKg += wKg;
    if (wKg > maxSingleFixtureKg) maxSingleFixtureKg = wKg;
  }
  const fixtureAvgKgM2 = fixturesOnGridKg / evalAreaM2;

  const { requiresT24, requiresT15, preferredWallAngleColor } = parsePanelEdgeCompatibility(panelPreset);

  // Filter profiles compatible with panel edge geometry; fall back to full list if catalog lacks that width
  const widthMatchedProfiles = catalog.profiles.filter((pr) => {
    if (requiresT24) return pr.faceWidthMm >= 24;
    if (requiresT15) return pr.faceWidthMm <= 16;
    return true;
  });
  const candidateProfiles =
    widthMatchedProfiles.length > 0
      ? widthMatchedProfiles
      : catalog.profiles.length > 0
      ? catalog.profiles
      : [fallbackProfile];

  // Prefer standard 24mm/15mm baseline first, then high-capacity profiles (sort ascending capacity so light panels stay on SL24/SL15, heavy upgrade automatically)
  const orderedProfiles = [...candidateProfiles].sort((a, b) => {
    // Prefer 24mm for Lay-on universal panels unless edge specifies 15mm
    if (!requiresT15 && a.faceWidthMm !== b.faceWidthMm) {
      if (a.faceWidthMm === 24) return -1;
      if (b.faceWidthMm === 24) return 1;
    }
    return a.maxLoadKgM2At1200 - b.maxLoadKgM2At1200;
  });

  const candidateSpacings =
    maxDropPlenum > 1000 ? [900, 600] : maxDropPlenum > 700 ? [1000, 900, 600] : [1200, 1000, 900, 600];

  let chosenProfile = orderedProfiles[0];
  let chosenSpacing = candidateSpacings[0];
  let foundSafePair = false;

  // Try standard spacing (1200/1000) across compatible profiles first, then tighten spacing if needed
  for (const sp of candidateSpacings) {
    for (const pr of orderedProfiles) {
      const totalLoad = panelWeight + pr.selfWeightKgM2 + fixtureAvgKgM2 + extraKgM2;
      const designLoad = totalLoad * safety;
      const spanScale = Math.min(2.2, Math.pow(1200 / sp, 1.45));
      const maxLoad = pr.maxLoadKgM2At1200 * spanScale;

      const qLineNmm = ((totalLoad * (mainBay / 1000)) * GRAVITY) / 1000;
      const pointN = maxSingleFixtureKg * GRAVITY * 0.5;
      const deflectionMm =
        (qLineNmm * Math.pow(sp, 4)) / (185 * STEEL_E_MPA * pr.ixMainMm4) +
        (pointN * Math.pow(sp, 3)) / (96 * STEEL_E_MPA * pr.ixMainMm4);
      const deflectionLimitMm = Math.min(3.0, sp / 400);

      if (designLoad <= maxLoad * 0.83 && deflectionMm <= deflectionLimitMm * 0.83) {
        chosenProfile = pr;
        chosenSpacing = sp;
        foundSafePair = true;
        break;
      }
    }
    if (foundSafePair) break;
  }

  if (!foundSafePair) {
    // Pick the strongest compatible profile and tightest spacing
    chosenProfile = [...candidateProfiles].sort((a, b) => b.maxLoadKgM2At1200 - a.maxLoadKgM2At1200)[0];
    chosenSpacing = 600;
  }

  const finalTotalLoad = panelWeight + chosenProfile.selfWeightKgM2 + fixtureAvgKgM2 + extraKgM2;
  const tribAreaHangerM2 = (mainBay / 1000) * (chosenSpacing / 1000);
  const estMaxHangerLoadKg = (finalTotalLoad * tribAreaHangerM2 + maxSingleFixtureKg * 0.5) * safety;
  const requiredSupportCapacityKg = estMaxHangerLoadKg / 0.80;

  let hangerTypeId: RoomConfig['hangerTypeId'] = fallbackHanger.id;
  if (catalog.hangers.length > 0) {
    const capableHangers = catalog.hangers.filter((h) => h.capacityKg >= requiredSupportCapacityKg);
    const pool =
      capableHangers.length > 0
        ? capableHangers
        : [...catalog.hangers].sort((a, b) => b.capacityKg - a.capacityKg);

    const rigidHanger = pool.find((h) => h.id === 'namcsu-11001ns' || /nonius/i.test(h.name));
    const heavyHanger =
      pool.find((h) => h.id === 'namcsu-11005' || /anti-basculamento|rinforz/i.test(h.name)) ||
      [...pool].sort((a, b) => b.capacityKg - a.capacityKg)[0];
    const standardHanger =
      pool.find((h) => h.id === 'namcsu-14020' || /doppio pendino|molla/i.test(h.name)) || pool[0];

    if (maxDropPlenum > 450 && rigidHanger) {
      hangerTypeId = rigidHanger.id;
    } else if (finalTotalLoad > 8.0 || maxDropPlenum > 900) {
      hangerTypeId = heavyHanger.id;
    } else {
      hangerTypeId = standardHanger.id;
    }
  }

  let anchorTypeId: RoomConfig['anchorTypeId'] = fallbackAnchor.id;
  if (catalog.anchors.length > 0) {
    const capableAnchors = catalog.anchors.filter((a) => a.capacityKg >= requiredSupportCapacityKg);
    const anchorPool =
      capableAnchors.length > 0
        ? capableAnchors
        : [...catalog.anchors].sort((a, b) => b.capacityKg - a.capacityKg);
    const heavyAnchor =
      anchorPool.find((a) => a.id === 'nf-21001' || /espansione|8×45/i.test(`${a.name} ${a.dimensionsLabel || ''}`)) ||
      [...anchorPool].sort((a, b) => b.capacityKg - a.capacityKg)[0];
    const standardAnchor =
      anchorPool.find((a) => a.id === 'nf-10003' || /devil|percussione/i.test(a.name)) || anchorPool[0];

    if (finalTotalLoad > 7.5 || maxDropPlenum > 450 || estMaxHangerLoadKg > 22) {
      anchorTypeId = heavyAnchor.id;
    } else {
      anchorTypeId = standardAnchor.id;
    }
  }

  let wallAngleId = fallbackWallAngle.id;
  let wallAngleWidthMm = fallbackWallAngle.faceWidthMm;
  if (catalog.wallAngles.length > 0) {
    const colorMatched = catalog.wallAngles.filter((w) =>
      new RegExp(preferredWallAngleColor, 'i').test(`${w.colorName} ${w.name}`)
    );
    const waPool = colorMatched.length > 0 ? colorMatched : catalog.wallAngles;
    const widthMatched = waPool.filter((w) =>
      requiresT24 ? w.faceWidthMm >= 24 : requiresT15 ? w.faceWidthMm <= 24 : true
    );
    const chosenWallAngle = (widthMatched.length > 0 ? widthMatched : waPool)[0];
    wallAngleId = chosenWallAngle.id;
    wallAngleWidthMm = chosenWallAngle.faceWidthMm;
  }

  const stabilityBracingEnabled = maxDropPlenum >= 700;

  return {
    roomHeightMm: effectiveRoomH,
    ceilingHeightMm: effectiveCeilingH,
    plenumHeightMm: plenum,
    orientation,
    alignment,
    profileSystemId: chosenProfile.id,
    hangerSpacingMm: chosenSpacing,
    hangerTypeId,
    anchorTypeId,
    wallAngleId,
    wallAngleWidthMm,
    stabilityBracingEnabled,
  };
}

export function calculateRoomStructural(
  room: RoomConfig,
  catalog: ArticlesCatalog = DEFAULT_AKIFIX_CEILING_CATALOG
): StructuralResult {
  const effectiveRoomHeightMm = Math.max(2000, room.roomHeightMm || 3200);
  const effectiveCeilingHeightMm = Math.min(
    effectiveRoomHeightMm - 80,
    Math.max(1800, room.ceilingHeightMm || 2700)
  );
  const effectivePlenumMm = Math.max(80, effectiveRoomHeightMm - effectiveCeilingHeightMm);
  const {
    panel: panelPreset,
    profile,
    hanger: hangerPreset,
    anchor: anchorPreset,
    wallAngle: wallAnglePreset,
  } = resolveCatalogSelection(room, catalog);
  const hangerCutLengthMm = Math.max(40, effectivePlenumMm - profile.mainHeightMm);

  const { geom, polygon, rects: baseRects } = getRoomRectsAndGeom(room);
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const { minX, maxX, minY, maxY } = geom.bounds;
  const usePolyClip = geom.hasCurvedWall || room.shape === 'custom';
  const polyForClip = usePolyClip ? polygon : undefined;

  const { blockingBoxes, curvedBlockingObs, dropSpecs } = getBlockingAndDropObstacles(
    room,
    effectiveCeilingHeightMm,
    geom.bounds
  );

  const roomActiveBoxes = subtractBoxes(baseRects, blockingBoxes);
  const allDropBoxes = dropSpecs.map((d) => d.box);
  const mainLevelBoxes = subtractBoxes(roomActiveBoxes, allDropBoxes);

  // Build non-overlapping elevation drop zones
  const dropZones: DropCeilingZone[] = [];
  let remainingForDrops = [...roomActiveBoxes];
  let droppedAreaMm2 = 0;
  let extraDropPerimeterMm = 0;

  for (const spec of dropSpecs) {
    const clipped = intersectBoxLists(remainingForDrops, [spec.box]);
    remainingForDrops = subtractBoxes(remainingForDrops, [spec.box]);
    if (clipped.length === 0) continue;

    const metrics = measureBoxesRegion(clipped);
    const curvedInDrop = measureCurvedObstaclesInBoxes(
      curvedBlockingObs,
      clipped,
      Lx,
      Ly,
      polyForClip,
      geom.bounds
    );
    let dropZoneAreaMm2 = metrics.areaMm2;
    if (usePolyClip) {
      const clippedGross = measureBlockedBoxesInsidePolygon(clipped, polygon);
      dropZoneAreaMm2 = clippedGross.blockedAreaMm2;
    }
    droppedAreaMm2 += Math.max(0, dropZoneAreaMm2 - curvedInDrop.areaMm2);

    const riserEdges: DropCeilingZone['riserEdges'] = [];
    for (const edge of metrics.edges) {
      const mx = (edge.x1 + edge.x2) / 2 + edge.outNx * 6;
      const my = (edge.y1 + edge.y2) / 2 + edge.outNy * 6;
      if (isPointInsideRects(mx, my, roomActiveBoxes, 0) && (!polyForClip || isPointInPolygon(mx, my, polyForClip))) {
        riserEdges.push({
          x1: edge.x1,
          y1: edge.y1,
          x2: edge.x2,
          y2: edge.y2,
          lengthMm: edge.lengthMm,
        });
        extraDropPerimeterMm += edge.lengthMm;
      }
    }

    dropZones.push({
      obstacleId: spec.obs.id,
      label: spec.obs.label,
      ceilingHeightMm: spec.dropCeilH,
      plenumMm: Math.max(80, effectiveRoomHeightMm - spec.dropCeilH),
      dropFromMainMm: Math.max(0, effectiveCeilingHeightMm - spec.dropCeilH),
      rects: clipped,
      riserEdges,
    });
  }

  let areaGrossMm2 = 0;
  let activeAreaMm2 = 0;
  let activePerimMm = 0;

  if (!usePolyClip) {
    const grossMetrics = measureBoxesRegion(baseRects);
    const activeMetrics = measureBoxesRegion(roomActiveBoxes);
    areaGrossMm2 = grossMetrics.areaMm2;
    activeAreaMm2 = activeMetrics.areaMm2;
    activePerimMm = activeMetrics.perimeterMm;
  } else {
    areaGrossMm2 = computePolygonAreaMm2(polygon);
    const outerPerimMm = computePolygonPerimeterMm(polygon);
    const blockedPoly = measureBlockedBoxesInsidePolygon(blockingBoxes, polygon);
    activeAreaMm2 = Math.max(0, areaGrossMm2 - blockedPoly.blockedAreaMm2);
    activePerimMm = Math.max(0, outerPerimMm + blockedPoly.perimeterDeltaMm);
  }

  const curvedMetrics = measureCurvedObstaclesInBoxes(
    curvedBlockingObs,
    roomActiveBoxes,
    Lx,
    Ly,
    polyForClip,
    geom.bounds
  );

  const areaGrossM2 = areaGrossMm2 / 1_000_000;
  const areaNetM2 = Math.max(0, activeAreaMm2 - curvedMetrics.areaMm2) / 1_000_000;
  const areaExcludedM2 = Math.max(0, areaGrossM2 - areaNetM2);
  const droppedAreaM2 = droppedAreaMm2 / 1_000_000;
  const perimeterM = (activePerimMm + curvedMetrics.perimeterMm) / 1000;
  const extraDropPerimeterM = extraDropPerimeterMm / 1000;

  const gridSpanX = room.shape === 'custom' ? Math.max(600, maxX - minX) : Lx;
  const gridSpanY = room.shape === 'custom' ? Math.max(600, maxY - minY) : Ly;
  const originX = (room.shape === 'custom' ? minX : 0) + getGridOrigin(gridSpanX, room.alignment);
  const originY = (room.shape === 'custom' ? minY : 0) + getGridOrigin(gridSpanY, room.alignment);

  const fixtureMap = new Map<string, FixturePlacement>();
  for (const f of room.fixtures) {
    fixtureMap.set(`${f.row}:${f.col}`, f);
  }

  const colStart = Math.floor((minX - originX) / MODULE_MM);
  const colEnd = Math.ceil((maxX - originX) / MODULE_MM);
  const rowStart = Math.floor((minY - originY) / MODULE_MM);
  const rowEnd = Math.ceil((maxY - originY) / MODULE_MM);

  const cells: GridTileCell[] = [];
  let fullTileCount = 0;
  let cutTileCount = 0;
  let criticalCutCount = 0;
  let minCutDimMm = MODULE_MM;
  let fixturesTotalKg = 0;
  let maxSingleFixtureKg = 0;
  let independentFixtureCount = 0;
  let independentLoadKg = 0;

  const mainRunners: GridSegment[] = [];
  const crossTees1200: GridSegment[] = [];
  const crossTees600: GridSegment[] = [];
  const hangers: HangerPoint[] = [];

  const mainBay = room.mainRunnerSpacingMm || 1200;
  const hangerStep = Math.max(400, Math.min(1500, room.hangerSpacingMm || 1200));

  const elevationZones: Array<{
    key: string;
    rects: RectBox[];
    ceilingHeightMm: number;
    isDroppedZone: boolean;
  }> = [
    {
      key: 'main',
      rects: mainLevelBoxes,
      ceilingHeightMm: effectiveCeilingHeightMm,
      isDroppedZone: false,
    },
    ...dropZones.map((dz, idx) => ({
      key: `drop-${idx}`,
      rects: dz.rects,
      ceilingHeightMm: dz.ceilingHeightMm,
      isDroppedZone: true,
    })),
  ];

  const curvedAabbs = curvedBlockingObs.map((o) => getObstacleWorldAabb(o, Lx, Ly, geom.bounds));

  for (const zone of elevationZones) {
    if (zone.rects.length === 0) continue;
    const zoneCutLen = Math.max(40, effectiveRoomHeightMm - zone.ceilingHeightMm - profile.mainHeightMm);

    // 1. Tiles clipped to this elevation zone (and curved/rotated obstacles)
    for (let row = rowStart; row < rowEnd; row++) {
      for (let col = colStart; col < colEnd; col++) {
        const x = originX + col * MODULE_MM;
        const y = originY + row * MODULE_MM;
        const cellBox: RectBox = { x1: x, y1: y, x2: x + MODULE_MM, y2: y + MODULE_MM };
        const clipRects: Array<{ x: number; y: number; w: number; h: number }> = [];
        let clippedArea = 0;
        let cellMinDim = MODULE_MM;

        for (const r of zone.rects) {
          const inter = intersectRect(cellBox, r);
          if (inter) {
            const w = inter.x2 - inter.x1;
            const h = inter.y2 - inter.y1;
            clippedArea += w * h;
            clipRects.push({ x: inter.x1, y: inter.y1, w, h });
            cellMinDim = Math.min(cellMinDim, w, h);
          }
        }

        let ratio = clippedArea / (MODULE_MM * MODULE_MM);
        if (ratio < 0.005) continue;

        if (polyForClip) {
          const polyVis = getCellPolygonVisibilityRatio(clipRects, polyForClip);
          ratio *= polyVis;
          if (ratio < 0.015) continue;
          if (polyVis < 0.985) {
            cellMinDim = Math.min(cellMinDim, Math.max(40, polyVis * MODULE_MM));
          }
        }

        if (
          curvedBlockingObs.length > 0 &&
          curvedAabbs.some((ab) => intersectRect(cellBox, ab) !== null)
        ) {
          const curveVis = getCellCurveVisibilityRatio(clipRects, curvedBlockingObs, Lx, Ly, geom.bounds);
          ratio *= curveVis;
          if (ratio < 0.015) continue;
          if (curveVis < 0.985) {
            cellMinDim = Math.min(cellMinDim, Math.max(40, curveVis * MODULE_MM));
          }
        }

        const isFull = ratio > 0.992;
        const status: GridTileCell['status'] = isFull ? 'full' : 'cut';
        const placement = isFull ? fixtureMap.get(`${row}:${col}`) : undefined;
        const placedFixture = placement?.type;
        const isIndependent = Boolean(placement?.independentSuspension);

        if (isFull) {
          fullTileCount++;
        } else {
          cutTileCount++;
          if (cellMinDim < minCutDimMm) minCutDimMm = cellMinDim;
          if (cellMinDim < 150) criticalCutCount++;
        }

        if (placedFixture) {
          const fw = FIXTURE_CATALOG[placedFixture].weightKg;
          if (isIndependent) {
            independentFixtureCount++;
            independentLoadKg += fw;
          } else {
            fixturesTotalKg += fw;
            if (fw > maxSingleFixtureKg) maxSingleFixtureKg = fw;
          }
        }

        cells.push({
          id: `${row}:${col}:${zone.key}`,
          row,
          col,
          xMm: x,
          yMm: y,
          wMm: MODULE_MM,
          hMm: MODULE_MM,
          ceilingHeightMm: zone.ceilingHeightMm,
          isDroppedZone: zone.isDroppedZone,
          status,
          visibleAreaRatio: ratio,
          minCutDimMm: cellMinDim,
          clipRects,
          fixture: placedFixture,
          independentSuspension: isIndependent,
        });
      }
    }

    // 2. Framing runners & hangers clipped to this elevation zone, curved external walls, and curved/rotated obstacles
    if (room.orientation === 0) {
      const yLines: number[] = [];
      const kStart = Math.floor((minY - originY) / mainBay) + 1;
      const kEnd = Math.ceil((maxY - originY) / mainBay);
      for (let k = kStart; k < kEnd; k++) {
        const y = originY + k * mainBay;
        if (y > minY + 20 && y < maxY - 20) yLines.push(y);
      }

      for (const y of yLines) {
        const segs = clipHorizontalLine(y, minX, maxX, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
        for (const [x1, x2] of segs) {
          mainRunners.push({
            x1,
            y1: y,
            x2,
            y2: y,
            lengthMm: x2 - x1,
            ceilingHeightMm: zone.ceilingHeightMm,
          });
          const segLen = x2 - x1;
          if (segLen >= 80 && segLen <= 160) {
            hangers.push({ x: (x1 + x2) / 2, y, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
          } else if (segLen > 160) {
            const edgeOffset = Math.min(350, segLen * 0.2);
            let curX = x1 + edgeOffset;
            const endX = x2 - edgeOffset;
            hangers.push({ x: curX, y, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            while (curX + hangerStep < endX - 150) {
              curX += hangerStep;
              hangers.push({ x: curX, y, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            }
            if (endX - curX > 140) {
              hangers.push({ x: endX, y, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            }
          }
        }
      }

      const mStart = Math.floor((minX - originX) / MODULE_MM) + 1;
      const mEnd = Math.ceil((maxX - originX) / MODULE_MM);
      const yBoundaries = [minY, ...yLines, maxY];
      for (let m = mStart; m < mEnd; m++) {
        const x = originX + m * MODULE_MM;
        if (x <= minX + 20 || x >= maxX - 20) continue;
        for (let i = 0; i < yBoundaries.length - 1; i++) {
          const ya = yBoundaries[i];
          const yb = yBoundaries[i + 1];
          const segs = clipVerticalLine(x, ya, yb, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
          for (const [s1, s2] of segs) {
            crossTees1200.push({
              x1: x,
              y1: s1,
              x2: x,
              y2: s2,
              lengthMm: s2 - s1,
              ceilingHeightMm: zone.ceilingHeightMm,
            });
          }
        }
      }

      for (let k = kStart - 1; k < kEnd; k++) {
        const yMid = originY + k * mainBay + MODULE_MM;
        if (yMid <= minY + 20 || yMid >= maxY - 20) continue;
        for (let m = mStart - 1; m < mEnd; m++) {
          const xa = Math.max(minX, originX + m * MODULE_MM);
          const xb = Math.min(maxX, originX + (m + 1) * MODULE_MM);
          if (xb - xa <= 20) continue;
          const segs = clipHorizontalLine(yMid, xa, xb, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
          for (const [s1, s2] of segs) {
            crossTees600.push({
              x1: s1,
              y1: yMid,
              x2: s2,
              y2: yMid,
              lengthMm: s2 - s1,
              ceilingHeightMm: zone.ceilingHeightMm,
            });
          }
        }
      }
    } else {
      const xLines: number[] = [];
      const kStart = Math.floor((minX - originX) / mainBay) + 1;
      const kEnd = Math.ceil((maxX - originX) / mainBay);
      for (let k = kStart; k < kEnd; k++) {
        const x = originX + k * mainBay;
        if (x > minX + 20 && x < maxX - 20) xLines.push(x);
      }

      for (const x of xLines) {
        const segs = clipVerticalLine(x, minY, maxY, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
        for (const [y1, y2] of segs) {
          mainRunners.push({
            x1: x,
            y1,
            x2: x,
            y2,
            lengthMm: y2 - y1,
            ceilingHeightMm: zone.ceilingHeightMm,
          });
          const segLen = y2 - y1;
          if (segLen >= 80 && segLen <= 160) {
            hangers.push({ x, y: (y1 + y2) / 2, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
          } else if (segLen > 160) {
            const edgeOffset = Math.min(350, segLen * 0.2);
            let curY = y1 + edgeOffset;
            const endY = y2 - edgeOffset;
            hangers.push({ x, y: curY, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            while (curY + hangerStep < endY - 150) {
              curY += hangerStep;
              hangers.push({ x, y: curY, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            }
            if (endY - curY > 140) {
              hangers.push({ x, y: endY, ceilingHeightMm: zone.ceilingHeightMm, cutLengthMm: zoneCutLen });
            }
          }
        }
      }

      const mStart = Math.floor((minY - originY) / MODULE_MM) + 1;
      const mEnd = Math.ceil((maxY - originY) / MODULE_MM);
      const xBoundaries = [minX, ...xLines, maxX];
      for (let m = mStart; m < mEnd; m++) {
        const y = originY + m * MODULE_MM;
        if (y <= minY + 20 || y >= maxY - 20) continue;
        for (let i = 0; i < xBoundaries.length - 1; i++) {
          const xa = xBoundaries[i];
          const xb = xBoundaries[i + 1];
          const segs = clipHorizontalLine(y, xa, xb, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
          for (const [s1, s2] of segs) {
            crossTees1200.push({
              x1: s1,
              y1: y,
              x2: s2,
              y2: y,
              lengthMm: s2 - s1,
              ceilingHeightMm: zone.ceilingHeightMm,
            });
          }
        }
      }

      for (let k = kStart - 1; k < kEnd; k++) {
        const xMid = originX + k * mainBay + MODULE_MM;
        if (xMid <= minX + 20 || xMid >= maxX - 20) continue;
        for (let m = mStart - 1; m < mEnd; m++) {
          const ya = Math.max(minY, originY + m * MODULE_MM);
          const yb = Math.min(maxY, originY + (m + 1) * MODULE_MM);
          if (yb - ya <= 20) continue;
          const segs = clipVerticalLine(xMid, ya, yb, zone.rects, curvedBlockingObs, Lx, Ly, polyForClip, geom.bounds);
          for (const [s1, s2] of segs) {
            crossTees600.push({
              x1: xMid,
              y1: s1,
              x2: xMid,
              y2: s2,
              lengthMm: s2 - s1,
              ceilingHeightMm: zone.ceilingHeightMm,
            });
          }
        }
      }
    }
  }

  const stabilityBraces: Point2D[] = [];
  if (room.stabilityBracingEnabled && areaNetM2 > 4) {
    const stepGrid = 3600;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const nx = Math.max(1, Math.ceil(spanX / stepGrid));
    const ny = Math.max(1, Math.ceil(spanY / stepGrid));
    const stepX = spanX / (nx + 0.4);
    const stepY = spanY / (ny + 0.4);
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        const bx = Math.round(minX + (ix + 0.7) * stepX);
        const by = Math.round(minY + (iy + 0.7) * stepY);
        if (
          isPointInsideRects(bx, by, roomActiveBoxes, 200) &&
          (!polyForClip || isPointInPolygon(bx, by, polyForClip)) &&
          !curvedBlockingObs.some((obs) => isPointInsideObstacle(obs, bx, by, Lx, Ly, geom.bounds))
        ) {
          stabilityBraces.push({ x: bx, y: by });
        }
      }
    }
  }

  const panelWeightKgM2 = panelPreset.weightKgM2;

  const gridWeightKgM2 = profile.selfWeightKgM2;
  const fixtureAvgKgM2 = areaNetM2 > 0 ? fixturesTotalKg / areaNetM2 : 0;
  const extraKgM2 = Math.max(0, room.additionalLoadKgM2);

  const totalLoadKgM2 = panelWeightKgM2 + gridWeightKgM2 + fixtureAvgKgM2 + extraKgM2;
  const totalCeilingWeightKg = totalLoadKgM2 * areaNetM2;
  const safety = Math.max(1.0, room.safetyFactor || 1.5);
  const designLoadKgM2 = totalLoadKgM2 * safety;

  const spanScale = Math.min(2.2, Math.pow(1200 / hangerStep, 1.45));
  const profileMaxLoadKgM2 = profile.maxLoadKgM2At1200 * spanScale;

  const qLineNmm = ((totalLoadKgM2 * (mainBay / 1000)) * GRAVITY) / 1000;
  const pointN = maxSingleFixtureKg * GRAVITY * 0.5;
  const estimatedDeflectionMm =
    (qLineNmm * Math.pow(hangerStep, 4)) / (185 * STEEL_E_MPA * profile.ixMainMm4) +
    (pointN * Math.pow(hangerStep, 3)) / (96 * STEEL_E_MPA * profile.ixMainMm4);
  const deflectionLimitMm = Math.min(3.0, hangerStep / 400);

  const crossTeeLoadKg = (totalLoadKgM2 * 0.72 + maxSingleFixtureKg * 0.5) * safety;

  const hangerCount = Math.max(1, hangers.length);
  const avgHangerLoadKg = totalCeilingWeightKg / hangerCount;
  const tribAreaHangerM2 = (mainBay / 1000) * (hangerStep / 1000);
  const maxHangerLoadKg = (totalLoadKgM2 * tribAreaHangerM2 + maxSingleFixtureKg * 0.5) * safety;
  const hangerCapacityKg = Math.min(hangerPreset.capacityKg, anchorPreset.capacityKg);

  const maxZonePlenumMm = dropZones.reduce((m, z) => Math.max(m, z.plenumMm), effectivePlenumMm);

  const missingPanel = panelPreset.id === 'missing-panel';
  const missingProfile = profile.id === 'missing-profile';
  const missingHanger = hangerPreset.id === 'missing-hanger';
  const missingAnchor = anchorPreset.id === 'missing-anchor';

  const loadProfileRatio = designLoadKgM2 / profileMaxLoadKgM2;
  const loadCrossRatio = crossTeeLoadKg / profile.maxCrossLoadKg;
  const deflectionRatio = estimatedDeflectionMm / deflectionLimitMm;
  const hangerLoadRatio = maxHangerLoadKg / hangerCapacityKg;

  const profileOrPanelMissing = missingProfile || missingPanel;
  const hangerSystemMissing = missingHanger || missingAnchor || missingPanel || missingProfile;

  const missingWarningPrefix = (items: string[]) =>
    `Articolo mancante nel catalogo (${items.join(', ')}): `;

  const checks: VerificationCheck[] = [
    {
      id: 'load-profile',
      category: 'Struttura',
      title: `Portata orditura principale (${profile.seriesLabel} · ${profile.mainSku})`,
      demandLabel: 'Carico di calcolo',
      demandValue: designLoadKgM2,
      capacityLabel: 'Portata max profilo',
      capacityValue: profileMaxLoadKgM2,
      unit: 'kg/m²',
      utilizationRatio: loadProfileRatio,
      status: profileOrPanelMissing ? 'fail' : computeStatus(loadProfileRatio),
      note: `${
        profileOrPanelMissing
          ? missingWarningPrefix(
              [missingPanel ? 'pannello' : '', missingProfile ? 'profilo' : ''].filter(Boolean)
            )
          : ''
      }Carico reale ${totalLoadKgM2.toFixed(1)} kg/m² × coeff. sicurezza ${safety.toFixed(1)} · Barre da ${profile.mainLengthMm} mm · Passo pendini ${hangerStep} mm`,
    },
    {
      id: 'load-cross',
      category: 'Traversini',
      title: `Tenuta traversino 1200 mm (${profile.cross1200Sku})`,
      demandLabel: 'Peso stimato',
      demandValue: crossTeeLoadKg,
      capacityLabel: 'Portata max',
      capacityValue: profile.maxCrossLoadKg,
      unit: 'kg',
      utilizationRatio: loadCrossRatio,
      status: profileOrPanelMissing ? 'fail' : computeStatus(loadCrossRatio),
      note: profileOrPanelMissing
        ? `${missingWarningPrefix(
            [missingPanel ? 'pannello' : '', missingProfile ? 'profilo' : ''].filter(Boolean)
          )}selezionare un pannello e un profilo validi dal catalogo`
        : maxSingleFixtureKg >= 6
        ? `Corpo su orditura da ${maxSingleFixtureKg.toFixed(1)} kg: attiva la sospensione indipendente per scaricare il traversino`
        : independentFixtureCount > 0
        ? `${independentFixtureCount} ${independentFixtureCount === 1 ? 'corpo sospeso' : 'corpi sospesi'} direttamente a solaio (${independentLoadKg.toFixed(1)} kg scaricati dall'orditura)`
        : maxSingleFixtureKg > 0
        ? `Considera il corpo più pesante su orditura (${maxSingleFixtureKg.toFixed(1)} kg)`
        : 'Carico ripartito standard su modulo 60×120 cm',
    },
    {
      id: 'deflection',
      category: 'Planarità',
      title: 'Abbassamento stimato tra pendini',
      demandLabel: 'Freccia stimata',
      demandValue: estimatedDeflectionMm,
      capacityLabel: 'Limite planarità',
      capacityValue: deflectionLimitMm,
      unit: 'mm',
      utilizationRatio: deflectionRatio,
      status: profileOrPanelMissing ? 'fail' : computeStatus(deflectionRatio),
      note: `${
        profileOrPanelMissing
          ? missingWarningPrefix(
              [missingPanel ? 'pannello' : '', missingProfile ? 'profilo' : ''].filter(Boolean)
            )
          : ''
      }Luce tra pendini ${hangerStep} mm · Plenum max ${maxZonePlenumMm} mm`,
    },
    {
      id: 'hanger-load',
      category: 'Fissaggi',
      title: 'Tenuta singolo pendino e tassello a solaio',
      demandLabel: 'Carico max punto',
      demandValue: maxHangerLoadKg,
      capacityLabel: 'Tenuta min',
      capacityValue: hangerCapacityKg,
      unit: 'kg',
      utilizationRatio: hangerLoadRatio,
      status: hangerSystemMissing ? 'fail' : computeStatus(hangerLoadRatio),
      note: `${
        hangerSystemMissing
          ? missingWarningPrefix(
              [
                missingPanel ? 'pannello' : '',
                missingProfile ? 'profilo' : '',
                missingHanger ? 'sospensione' : '',
                missingAnchor ? 'fissaggio' : '',
              ].filter(Boolean)
            )
          : ''
      }${hangerPreset.name} (taglio base L ≈ ${hangerCutLengthMm} mm) + ${anchorPreset.name}`,
    },
  ];

  const overallStatus: CheckStatus = checks.some((c) => c.status === 'fail')
    ? 'fail'
    : checks.some((c) => c.status === 'warning')
    ? 'warning'
    : 'ok';

  // Bill of Materials (Computo) — Catalogo Akifix Ceiling
  const waste = Math.max(0, room.wastePercent ?? 5);
  const wasteMult = 1 + waste / 100;

  const fixtureCount = cells.filter((c) => c.fixture !== undefined).length;
  const netPanelTiles = Math.max(0, fullTileCount - fixtureCount) + cutTileCount;
  const grossPanelTiles = Math.ceil(netPanelTiles * wasteMult);
  const netPanelM2 = netPanelTiles * 0.36;
  const grossPanelM2 = netPanelM2 * wasteMult;
  const panelPacks = Math.ceil(grossPanelTiles / Math.max(1, panelPreset.packTiles));
  const panelUnitPrice = room.priceOverrides[panelPreset.sku] ?? panelPreset.unitPriceM2;

  const mainBarLengthM = Math.max(1, profile.mainLengthMm / 1000);
  const mainRunnerNetM = mainRunners.reduce((acc, s) => acc + s.lengthMm / 1000, 0);
  const mainRunnerGrossBars = Math.ceil((mainRunnerNetM * wasteMult) / mainBarLengthM);
  const mainRunnerPrice =
    room.priceOverrides[profile.mainSku] ??
    profile.mainUnitPrice ??
    DEFAULT_BASE_PRICES[profile.mainSku] ??
    7.6;

  const cross1200NetPcs = crossTees1200.length;
  const cross1200GrossPcs = Math.ceil(cross1200NetPcs * wasteMult);
  const cross1200Price =
    room.priceOverrides[profile.cross1200Sku] ??
    profile.cross1200UnitPrice ??
    DEFAULT_BASE_PRICES[profile.cross1200Sku] ??
    2.55;

  const cross600NetPcs = crossTees600.length;
  const cross600GrossPcs = Math.ceil(cross600NetPcs * wasteMult);
  const cross600Price =
    room.priceOverrides[profile.cross600Sku] ??
    profile.cross600UnitPrice ??
    DEFAULT_BASE_PRICES[profile.cross600Sku] ??
    1.4;

  // Include perimeter around obstacles + step transitions on lowered abbassi
  const wallAngleBarLengthM = Math.max(1, wallAnglePreset.lengthMm / 1000);
  const wallAngleNetM = perimeterM + extraDropPerimeterM;
  const wallAngleGrossBars = Math.ceil((wallAngleNetM * wasteMult) / wallAngleBarLengthM);
  const wallAnglePrice =
    room.priceOverrides[wallAnglePreset.sku] ??
    wallAnglePreset.unitPrice ??
    DEFAULT_BASE_PRICES[wallAnglePreset.sku] ??
    4.85;

  const hangerNetPcs = hangers.length;
  const hangerGrossPcs = Math.ceil(hangerNetPcs * wasteMult);
  const hangerPrice = room.priceOverrides[hangerPreset.sku] ?? hangerPreset.unitPrice;
  const anchorPrice = room.priceOverrides[anchorPreset.sku] ?? anchorPreset.unitPrice;

  const braceNetPcs = stabilityBraces.length;
  const bracePrice =
    room.priceOverrides['NAMCSU12010'] ??
    room.priceOverrides['AK-RINF-45'] ??
    DEFAULT_BASE_PRICES['NAMCSU12010'] ??
    24.0;

  const anchorNetPcs = hangerNetPcs + braceNetPcs * 4;
  const anchorGrossPcs = Math.ceil(anchorNetPcs * wasteMult);

  const bom: BomItem[] = [
    {
      sku: panelPreset.sku || 'PANN-60',
      category: 'Pannelli',
      description: `Pannelli 600×600×${panelPreset.thicknessMm} mm — ${panelPreset.name}`,
      unit: 'm²',
      netQty: netPanelM2,
      wastePercent: waste,
      grossQty: grossPanelM2,
      netPieces: netPanelTiles,
      grossPieces: grossPanelTiles,
      packSize: panelPreset.packTiles,
      packsRequired: panelPacks,
      unitPrice: panelUnitPrice,
      totalPrice: grossPanelM2 * panelUnitPrice,
    },
    {
      sku: profile.mainSku,
      category: 'Orditura',
      description: `Profilo Portante ${profile.seriesLabel} (${profile.faceWidthMm}×${profile.mainHeightMm} mm · L = ${profile.mainLengthMm} mm)`,
      unit: 'pz',
      netQty: Math.ceil(mainRunnerNetM / mainBarLengthM),
      wastePercent: waste,
      grossQty: mainRunnerGrossBars,
      packSize: profile.mainPackSize,
      packsRequired: Math.ceil(mainRunnerGrossBars / Math.max(1, profile.mainPackSize)),
      unitPrice: mainRunnerPrice,
      totalPrice: mainRunnerGrossBars * mainRunnerPrice,
    },
    {
      sku: profile.cross1200Sku,
      category: 'Orditura',
      description: `Traversino Intermedio ${profile.seriesLabel} (${profile.faceWidthMm}×${profile.mainHeightMm} mm · L = 1200 mm)`,
      unit: 'pz',
      netQty: cross1200NetPcs,
      wastePercent: waste,
      grossQty: cross1200GrossPcs,
      packSize: profile.cross1200PackSize,
      packsRequired: Math.ceil(cross1200GrossPcs / Math.max(1, profile.cross1200PackSize)),
      unitPrice: cross1200Price,
      totalPrice: cross1200GrossPcs * cross1200Price,
    },
    {
      sku: profile.cross600Sku,
      category: 'Orditura',
      description: `Traversino Corto ${profile.seriesLabel} (${profile.faceWidthMm}×${profile.mainHeightMm} mm · L = 600 mm)`,
      unit: 'pz',
      netQty: cross600NetPcs,
      wastePercent: waste,
      grossQty: cross600GrossPcs,
      packSize: profile.cross600PackSize,
      packsRequired: Math.ceil(cross600GrossPcs / Math.max(1, profile.cross600PackSize)),
      unitPrice: cross600Price,
      totalPrice: cross600GrossPcs * cross600Price,
    },
    {
      sku: wallAnglePreset.sku,
      category: 'Orditura',
      description: `${wallAnglePreset.name} (L = ${wallAnglePreset.lengthMm} mm · incl. contorni obblighi/abbassi)`,
      unit: 'pz',
      netQty: Math.ceil(wallAngleNetM / wallAngleBarLengthM),
      wastePercent: waste,
      grossQty: wallAngleGrossBars,
      packSize: wallAnglePreset.packSize,
      packsRequired: Math.ceil(wallAngleGrossBars / Math.max(1, wallAnglePreset.packSize)),
      unitPrice: wallAnglePrice,
      totalPrice: wallAngleGrossBars * wallAnglePrice,
    },
    {
      sku: hangerPreset.sku,
      category: 'Sospensioni',
      description: `${hangerPreset.name} (Plenum ${effectivePlenumMm}${maxZonePlenumMm > effectivePlenumMm ? `–${maxZonePlenumMm}` : ''} mm)`,
      unit: 'pz',
      netQty: hangerNetPcs,
      wastePercent: waste,
      grossQty: hangerGrossPcs,
      packSize: hangerPreset.packSize,
      packsRequired: Math.ceil(hangerGrossPcs / Math.max(1, hangerPreset.packSize)),
      unitPrice: hangerPrice,
      totalPrice: hangerGrossPcs * hangerPrice,
    },
    {
      sku: anchorPreset.sku,
      category: 'Sospensioni',
      description: anchorPreset.name,
      unit: 'pz',
      netQty: anchorNetPcs,
      wastePercent: waste,
      grossQty: anchorGrossPcs,
      packSize: anchorPreset.packSize,
      packsRequired: Math.ceil(anchorGrossPcs / Math.max(1, anchorPreset.packSize)),
      unitPrice: anchorPrice,
      totalPrice: anchorGrossPcs * anchorPrice,
    },
  ];

  if (extraDropPerimeterM > 0.05) {
    const velettaGross = extraDropPerimeterM * wasteMult;
    const velettaPrice =
      room.priceOverrides['AS-VELETTA'] ??
      room.priceOverrides['AK-VELETTA'] ??
      DEFAULT_BASE_PRICES['AS-VELETTA'] ??
      16.5;
    bom.push({
      sku: 'AS-VELETTA',
      category: 'Accessori',
      description: 'Fascia / Veletta verticale di chiusura salto quota abbassi (profili + lastra)',
      unit: 'ml',
      netQty: extraDropPerimeterM,
      wastePercent: waste,
      grossQty: velettaGross,
      packSize: 3,
      packsRequired: Math.ceil(velettaGross / 3),
      unitPrice: velettaPrice,
      totalPrice: velettaGross * velettaPrice,
    });
  }

  if (room.stabilityBracingEnabled && braceNetPcs > 0) {
    bom.push({
      sku: 'NAMCSU12010',
      category: 'Accessori',
      description: `Kit Controventatura Rigida Nonius a 45° Akifix (Plenum max ${maxZonePlenumMm} mm)`,
      unit: 'kit',
      netQty: braceNetPcs,
      wastePercent: 0,
      grossQty: braceNetPcs,
      packSize: 1,
      packsRequired: braceNetPcs,
      unitPrice: bracePrice,
      totalPrice: braceNetPcs * bracePrice,
    });
  }

  if (independentFixtureCount > 0) {
    const indGrossPcs = Math.ceil(independentFixtureCount * wasteMult);
    const indPrice =
      room.priceOverrides['NAMCSU38001XSPK'] ??
      room.priceOverrides['AK-SOSP-IND'] ??
      DEFAULT_BASE_PRICES['NAMCSU38001XSPK'] ??
      5.8;
    bom.push({
      sku: 'NAMCSU38001XSPK',
      category: 'Sospensioni',
      description: 'Kit Sospensione Indipendente a Solaio Akifix con molla Deltatone + pendino + tassello',
      unit: 'kit',
      netQty: independentFixtureCount,
      wastePercent: waste,
      grossQty: indGrossPcs,
      packSize: 10,
      packsRequired: Math.ceil(indGrossPcs / 10),
      unitPrice: indPrice,
      totalPrice: indGrossPcs * indPrice,
    });
  }

  const totalMaterialCost = bom.reduce((sum, item) => sum + item.totalPrice, 0);
  const costPerM2 = areaNetM2 > 0 ? totalMaterialCost / areaNetM2 : 0;

  const computoMetrico = buildComputoFromStructuralMetrics({
    lunghezzaMm: Lx,
    larghezzaMm: Ly,
    areaNetM2,
    perimeterM,
    extraDropPerimeterM,
    plenumMm: effectivePlenumMm,
    taglioPendinoMm: hangerCutLengthMm,
    fullTileCount,
    cutTileCount,
    fixtureCount,
    mainRunners,
    crossTees1200,
    crossTees600,
    hangersCount: hangers.length,
    passoPendiniMm: hangerStep,
    lunghezzaBarraPrimariaMm: profile.mainLengthMm,
    lunghezzaBarraAngolareMm: wallAnglePreset.lengthMm,
    scartoPercent: waste,
  });

  return {
    polygon,
    curvedWallSummaries: geom.curvedWallSummaries,
    areaGrossM2,
    areaExcludedM2,
    areaNetM2,
    droppedAreaM2,
    perimeterM,
    extraDropPerimeterM,
    effectiveRoomHeightMm,
    effectiveCeilingHeightMm,
    effectivePlenumMm,
    hangerCutLengthMm,
    dropZones,
    cells,
    fullTileCount,
    cutTileCount,
    criticalCutCount,
    minCutDimMm,
    mainRunners,
    crossTees1200,
    crossTees600,
    hangers,
    stabilityBraces,
    panelWeightKgM2,
    gridWeightKgM2,
    fixturesTotalKg,
    independentFixtureCount,
    independentLoadKg,
    totalLoadKgM2,
    totalCeilingWeightKg,
    designLoadKgM2,
    profileMaxLoadKgM2,
    estimatedDeflectionMm,
    deflectionLimitMm,
    avgHangerLoadKg,
    maxHangerLoadKg,
    hangerCapacityKg,
    resolvedPanel: panelPreset,
    resolvedProfile: profile,
    resolvedHanger: hangerPreset,
    resolvedAnchor: anchorPreset,
    resolvedWallAngle: wallAnglePreset,
    checks,
    overallStatus,
    bom,
    computoMetrico,
    totalMaterialCost,
    costPerM2,
  };
}
