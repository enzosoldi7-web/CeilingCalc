import { CurvedWallsMap, CutCorner, OuterWallSide, Point2D, RoomConfig, WallOpening } from '../types/ceiling';

export interface OuterWallSegmentSpec {
  edgeIndex: number;
  side: OuterWallSide;
  a: Point2D;
  b: Point2D;
  outNx: number;
  outNy: number;
  chordMm: number;
  bulgeMm: number;
  arcLengthMm: number;
  radiusMm: number;
  apex: Point2D;
  maxOutwardMm: number;
  maxInwardMm: number;
}

export interface RoomGeometryInfo {
  polygon: Point2D[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  hasCurvedWall: boolean;
  wallSpecs: OuterWallSegmentSpec[];
  curvedWallSummaries: Array<{
    side: OuterWallSide;
    bulgeMm: number;
    chordMm: number;
    arcLengthMm: number;
    radiusMm: number;
  }>;
}

export function getBaseOuterWallChords(
  shape: RoomConfig['shape'],
  Lx: number,
  Ly: number,
  cutLx: number,
  cutLy: number,
  cutCorner: CutCorner
): Array<{ side?: OuterWallSide; a: Point2D; b: Point2D; maxInwardMm: number }> {
  if (shape === 'rect') {
    const maxInY = Math.max(0, Math.min(Lx * 0.42, (Ly - 600) * 0.45));
    const maxInX = Math.max(0, Math.min(Ly * 0.42, (Lx - 600) * 0.45));
    return [
      { side: 'top', a: { x: 0, y: 0 }, b: { x: Lx, y: 0 }, maxInwardMm: maxInY },
      { side: 'right', a: { x: Lx, y: 0 }, b: { x: Lx, y: Ly }, maxInwardMm: maxInX },
      { side: 'bottom', a: { x: Lx, y: Ly }, b: { x: 0, y: Ly }, maxInwardMm: maxInY },
      { side: 'left', a: { x: 0, y: Ly }, b: { x: 0, y: 0 }, maxInwardMm: maxInX },
    ];
  }

  const cx = Math.min(Math.max(300, cutLx), Lx - 600);
  const cy = Math.min(Math.max(300, cutLy), Ly - 600);
  const maxInY = Math.max(0, Math.min((Ly - cy) * 0.65, (Ly - 600) * 0.42));
  const maxInX = Math.max(0, Math.min((Lx - cx) * 0.65, (Lx - 600) * 0.42));

  switch (cutCorner) {
    case 'top-right':
      return [
        { side: 'top', a: { x: 0, y: 0 }, b: { x: Lx - cx, y: 0 }, maxInwardMm: maxInY },
        { a: { x: Lx - cx, y: 0 }, b: { x: Lx - cx, y: cy }, maxInwardMm: 0 },
        { a: { x: Lx - cx, y: cy }, b: { x: Lx, y: cy }, maxInwardMm: 0 },
        { side: 'right', a: { x: Lx, y: cy }, b: { x: Lx, y: Ly }, maxInwardMm: maxInX },
        { side: 'bottom', a: { x: Lx, y: Ly }, b: { x: 0, y: Ly }, maxInwardMm: maxInY },
        { side: 'left', a: { x: 0, y: Ly }, b: { x: 0, y: 0 }, maxInwardMm: maxInX },
      ];
    case 'top-left':
      return [
        { side: 'top', a: { x: cx, y: 0 }, b: { x: Lx, y: 0 }, maxInwardMm: maxInY },
        { side: 'right', a: { x: Lx, y: 0 }, b: { x: Lx, y: Ly }, maxInwardMm: maxInX },
        { side: 'bottom', a: { x: Lx, y: Ly }, b: { x: 0, y: Ly }, maxInwardMm: maxInY },
        { side: 'left', a: { x: 0, y: Ly }, b: { x: 0, y: cy }, maxInwardMm: maxInX },
        { a: { x: 0, y: cy }, b: { x: cx, y: cy }, maxInwardMm: 0 },
        { a: { x: cx, y: cy }, b: { x: cx, y: 0 }, maxInwardMm: 0 },
      ];
    case 'bottom-right':
      return [
        { side: 'top', a: { x: 0, y: 0 }, b: { x: Lx, y: 0 }, maxInwardMm: maxInY },
        { side: 'right', a: { x: Lx, y: 0 }, b: { x: Lx, y: Ly - cy }, maxInwardMm: maxInX },
        { a: { x: Lx, y: Ly - cy }, b: { x: Lx - cx, y: Ly - cy }, maxInwardMm: 0 },
        { a: { x: Lx - cx, y: Ly - cy }, b: { x: Lx - cx, y: Ly }, maxInwardMm: 0 },
        { side: 'bottom', a: { x: Lx - cx, y: Ly }, b: { x: 0, y: Ly }, maxInwardMm: maxInY },
        { side: 'left', a: { x: 0, y: Ly }, b: { x: 0, y: 0 }, maxInwardMm: maxInX },
      ];
    case 'bottom-left':
    default:
      return [
        { side: 'top', a: { x: 0, y: 0 }, b: { x: Lx, y: 0 }, maxInwardMm: maxInY },
        { side: 'right', a: { x: Lx, y: 0 }, b: { x: Lx, y: Ly }, maxInwardMm: maxInX },
        { side: 'bottom', a: { x: Lx, y: Ly }, b: { x: cx, y: Ly }, maxInwardMm: maxInY },
        { a: { x: cx, y: Ly }, b: { x: cx, y: Ly - cy }, maxInwardMm: 0 },
        { a: { x: cx, y: Ly - cy }, b: { x: 0, y: Ly - cy }, maxInwardMm: 0 },
        { side: 'left', a: { x: 0, y: Ly - cy }, b: { x: 0, y: 0 }, maxInwardMm: maxInX },
      ];
  }
}

export function sampleCircularWallArc(
  a: Point2D,
  b: Point2D,
  outNx: number,
  outNy: number,
  rawBulgeMm: number,
  maxOutwardMm: number,
  maxInwardMm: number,
  segments = 28
): {
  bulgeMm: number;
  arcLengthMm: number;
  radiusMm: number;
  apex: Point2D;
  interiorPoints: Point2D[];
} {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const chordMm = Math.hypot(dx, dy);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;

  const bulgeMm = Math.max(-maxInwardMm, Math.min(maxOutwardMm, rawBulgeMm));
  if (Math.abs(bulgeMm) < 10 || chordMm < 100) {
    return {
      bulgeMm: 0,
      arcLengthMm: chordMm,
      radiusMm: 0,
      apex: { x: mx, y: my },
      interiorPoints: [],
    };
  }

  const c = chordMm / 2;
  const h = Math.min(c * 0.96, Math.abs(bulgeMm));
  const s = bulgeMm > 0 ? 1 : -1;
  const R = (c * c + h * h) / (2 * h);
  const centerDist = R - h;
  const cx = mx - s * centerDist * outNx;
  const cy = my - s * centerDist * outNy;

  const thetaA = Math.atan2(a.y - cy, a.x - cx);
  const thetaB = Math.atan2(b.y - cy, b.x - cx);
  let dTheta = thetaB - thetaA;
  while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
  while (dTheta < -Math.PI) dTheta += 2 * Math.PI;

  const interiorPoints: Point2D[] = [];
  for (let i = 1; i < segments; i++) {
    const theta = thetaA + (i / segments) * dTheta;
    interiorPoints.push({
      x: cx + R * Math.cos(theta),
      y: cy + R * Math.sin(theta),
    });
  }

  return {
    bulgeMm: s * h,
    arcLengthMm: R * Math.abs(dTheta),
    radiusMm: R,
    apex: { x: mx + s * h * outNx, y: my + s * h * outNy },
    interiorPoints,
  };
}

export function inferSideFromOutNormal(nx: number, ny: number): OuterWallSide {
  if (Math.abs(nx) >= Math.abs(ny)) {
    return nx >= 0 ? 'right' : 'left';
  }
  return ny >= 0 ? 'bottom' : 'top';
}

export function ensureClockwiseVertices(verts: Point2D[]): Point2D[] {
  if (verts.length < 3) return verts.map((v) => ({ x: v.x, y: v.y }));
  let signedSum = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    signedSum += a.x * b.y - b.x * a.y;
  }
  const cloned = verts.map((v) => ({ x: Math.round(v.x), y: Math.round(v.y) }));
  return signedSum < 0 ? cloned.reverse() : cloned;
}

export function getDefaultCustomVerticesForRoom(
  room: Pick<
    RoomConfig,
    'shape' | 'lengthMm' | 'widthMm' | 'cutLengthMm' | 'cutWidthMm' | 'cutCorner' | 'customVertices'
  >
): Point2D[] {
  if (room.shape === 'custom' && room.customVertices && room.customVertices.length >= 3) {
    return room.customVertices.map((v) => ({ x: Math.round(v.x), y: Math.round(v.y) }));
  }
  const chords = getBaseOuterWallChords(
    room.shape === 'L' ? 'L' : 'rect',
    Math.max(600, room.lengthMm),
    Math.max(600, room.widthMm),
    room.cutLengthMm,
    room.cutWidthMm,
    room.cutCorner || 'top-right'
  );
  return chords.map((ch) => ({ x: Math.round(ch.a.x), y: Math.round(ch.a.y) }));
}

export function getDefaultCustomBulgesForRoom(
  room: Pick<
    RoomConfig,
    'shape' | 'lengthMm' | 'widthMm' | 'cutLengthMm' | 'cutWidthMm' | 'cutCorner' | 'curvedWalls' | 'customVertices' | 'customWallBulges'
  >
): number[] {
  if (room.shape === 'custom' && room.customVertices && room.customVertices.length >= 3) {
    return room.customVertices.map((_, i) => Math.round(room.customWallBulges?.[i] || 0));
  }
  const chords = getBaseOuterWallChords(
    room.shape === 'L' ? 'L' : 'rect',
    Math.max(600, room.lengthMm),
    Math.max(600, room.widthMm),
    room.cutLengthMm,
    room.cutWidthMm,
    room.cutCorner || 'top-right'
  );
  return chords.map((ch) => (ch.side ? Math.round(room.curvedWalls?.[ch.side] || 0) : 0));
}

export function buildRoomGeometryFromParams(
  shape: RoomConfig['shape'],
  lengthMm: number,
  widthMm: number,
  cutLengthMm: number,
  cutWidthMm: number,
  cutCorner: CutCorner,
  curvedWalls?: CurvedWallsMap,
  segmentsPerCurve = 28,
  customVertices?: Point2D[],
  customWallBulges?: number[]
): RoomGeometryInfo {
  const Lx = Math.max(600, lengthMm);
  const Ly = Math.max(600, widthMm);

  const polygon: Point2D[] = [];
  const wallSpecs: OuterWallSegmentSpec[] = [];
  const curvedWallSummaries: RoomGeometryInfo['curvedWallSummaries'] = [];
  let hasCurvedWall = false;

  if (shape === 'custom' && customVertices && customVertices.length >= 3) {
    const verts = ensureClockwiseVertices(customVertices);
    const n = verts.length;

    for (let i = 0; i < n; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % n];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const chordMm = Math.hypot(dx, dy);
      const outNx = chordMm > 0 ? dy / chordMm : 0;
      const outNy = chordMm > 0 ? -dx / chordMm : 0;
      const side = inferSideFromOutNormal(outNx, outNy);

      polygon.push(a);

      const maxOutwardMm = Math.min(3000, Math.floor(chordMm * 0.48));
      const maxInwardMm = Math.min(1800, Math.floor(chordMm * 0.4));
      const rawBulge = customWallBulges?.[i] || 0;
      const arc = sampleCircularWallArc(
        a,
        b,
        outNx,
        outNy,
        rawBulge,
        maxOutwardMm,
        maxInwardMm,
        segmentsPerCurve
      );

      if (arc.interiorPoints.length > 0) {
        hasCurvedWall = true;
        polygon.push(...arc.interiorPoints);
        curvedWallSummaries.push({
          side,
          bulgeMm: Math.round(arc.bulgeMm),
          chordMm: Math.round(chordMm),
          arcLengthMm: Math.round(arc.arcLengthMm),
          radiusMm: Math.round(arc.radiusMm),
        });
      }

      wallSpecs.push({
        edgeIndex: i,
        side,
        a,
        b,
        outNx,
        outNy,
        chordMm,
        bulgeMm: arc.bulgeMm,
        arcLengthMm: arc.arcLengthMm,
        radiusMm: arc.radiusMm,
        apex: arc.apex,
        maxOutwardMm,
        maxInwardMm,
      });
    }
  } else {
    const chords = getBaseOuterWallChords(
      shape === 'L' ? 'L' : 'rect',
      Lx,
      Ly,
      cutLengthMm,
      cutWidthMm,
      cutCorner
    );

    chords.forEach((ch, idx) => {
      const dx = ch.b.x - ch.a.x;
      const dy = ch.b.y - ch.a.y;
      const chordMm = Math.hypot(dx, dy);
      const outNx = chordMm > 0 ? dy / chordMm : 0;
      const outNy = chordMm > 0 ? -dx / chordMm : 0;

      polygon.push(ch.a);

      if (ch.side) {
        const maxOutwardMm = Math.min(3000, Math.floor(chordMm * 0.48));
        const maxInwardMm = Math.min(ch.maxInwardMm, Math.floor(chordMm * 0.45));
        const rawBulge = curvedWalls?.[ch.side] || 0;
        const arc = sampleCircularWallArc(
          ch.a,
          ch.b,
          outNx,
          outNy,
          rawBulge,
          maxOutwardMm,
          maxInwardMm,
          segmentsPerCurve
        );

        if (arc.interiorPoints.length > 0) {
          hasCurvedWall = true;
          polygon.push(...arc.interiorPoints);
          curvedWallSummaries.push({
            side: ch.side,
            bulgeMm: Math.round(arc.bulgeMm),
            chordMm: Math.round(chordMm),
            arcLengthMm: Math.round(arc.arcLengthMm),
            radiusMm: Math.round(arc.radiusMm),
          });
        }

        wallSpecs.push({
          edgeIndex: idx,
          side: ch.side,
          a: ch.a,
          b: ch.b,
          outNx,
          outNy,
          chordMm,
          bulgeMm: arc.bulgeMm,
          arcLengthMm: arc.arcLengthMm,
          radiusMm: arc.radiusMm,
          apex: arc.apex,
          maxOutwardMm,
          maxInwardMm,
        });
      }
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  return {
    polygon,
    bounds: {
      minX: Number.isFinite(minX) ? minX : 0,
      maxX: Number.isFinite(maxX) ? maxX : Lx,
      minY: Number.isFinite(minY) ? minY : 0,
      maxY: Number.isFinite(maxY) ? maxY : Ly,
    },
    hasCurvedWall,
    wallSpecs,
    curvedWallSummaries,
  };
}

export function buildRoomGeometry(room: RoomConfig, segmentsPerCurve = 28): RoomGeometryInfo {
  return buildRoomGeometryFromParams(
    room.shape,
    room.lengthMm,
    room.widthMm,
    room.cutLengthMm,
    room.cutWidthMm,
    room.cutCorner || 'top-right',
    room.curvedWalls,
    segmentsPerCurve,
    room.customVertices,
    room.customWallBulges
  );
}

export function isPointInPolygon(px: number, py: number, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonAreaMm2(polygon: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function computePolygonPerimeterMm(polygon: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

export function clipAxisLineAgainstPolygon(
  polygon: Point2D[],
  isHorizontal: boolean,
  fixedCoord: number
): Array<[number, number]> {
  const crossings: number[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % polygon.length];
    const c1 = isHorizontal ? p1.y : p1.x;
    const c2 = isHorizontal ? p2.y : p2.x;
    const v1 = isHorizontal ? p1.x : p1.y;
    const v2 = isHorizontal ? p2.x : p2.y;

    if ((c1 <= fixedCoord && c2 > fixedCoord) || (c2 <= fixedCoord && c1 > fixedCoord)) {
      const t = (fixedCoord - c1) / (c2 - c1);
      crossings.push(v1 + t * (v2 - v1));
    }
  }
  crossings.sort((a, b) => a - b);
  const intervals: Array<[number, number]> = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    if (crossings[i + 1] - crossings[i] > 2) {
      intervals.push([crossings[i], crossings[i + 1]]);
    }
  }
  return intervals;
}

export function intersectIntervalLists(
  aList: Array<[number, number]>,
  bList: Array<[number, number]>
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a1, a2] of aList) {
    for (const [b1, b2] of bList) {
      const s = Math.max(a1, b1);
      const e = Math.min(a2, b2);
      if (e - s > 2) out.push([s, e]);
    }
  }
  return out;
}

export interface WallOpeningPlacement {
  wallMaxSpanMm: number;
  clampedOffsetMm: number;
  clampedWidthMm: number;
  start: Point2D;
  end: Point2D;
  center: Point2D;
  /** Unit tangent from start to end */
  tx: number;
  ty: number;
  /** Outward unit normal pointing outside the room */
  outNx: number;
  outNy: number;
  /** Angle in radians in 2D SVG plane */
  angleRad: number;
  /** Actual chord distance between start and end (mm) */
  spanDistMm: number;
}

function evalPointAlongArc(
  spec: OuterWallSegmentSpec,
  arcDistMm: number
): { pt: Point2D; tx: number; ty: number; outNx: number; outNy: number } {
  const dx = spec.b.x - spec.a.x;
  const dy = spec.b.y - spec.a.y;
  const chord = Math.max(1, spec.chordMm);
  const baseTx = dx / chord;
  const baseTy = dy / chord;

  if (Math.abs(spec.bulgeMm) < 10) {
    const t = Math.max(0, Math.min(chord, arcDistMm));
    return {
      pt: { x: spec.a.x + baseTx * t, y: spec.a.y + baseTy * t },
      tx: baseTx,
      ty: baseTy,
      outNx: spec.outNx,
      outNy: spec.outNy,
    };
  }

  const c = chord / 2;
  const h = Math.min(c * 0.96, Math.abs(spec.bulgeMm));
  const s = spec.bulgeMm > 0 ? 1 : -1;
  const R = (c * c + h * h) / (2 * h);
  const centerDist = R - h;
  const mx = (spec.a.x + spec.b.x) / 2;
  const my = (spec.a.y + spec.b.y) / 2;
  const cx = mx - s * centerDist * spec.outNx;
  const cy = my - s * centerDist * spec.outNy;

  const thetaA = Math.atan2(spec.a.y - cy, spec.a.x - cx);
  const thetaB = Math.atan2(spec.b.y - cy, spec.b.x - cx);
  let dTheta = thetaB - thetaA;
  while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
  while (dTheta < -Math.PI) dTheta += 2 * Math.PI;

  const totalArc = Math.max(1, R * Math.abs(dTheta));
  const u = Math.max(0, Math.min(1, arcDistMm / totalArc));
  const theta = thetaA + u * dTheta;
  const pt = { x: cx + R * Math.cos(theta), y: cy + R * Math.sin(theta) };

  const signDir = dTheta >= 0 ? 1 : -1;
  const tx = -Math.sin(theta) * signDir;
  const ty = Math.cos(theta) * signDir;
  // Outward normal relative to tangent (rotate tangent -90 deg in SVG CW room coords -> (ty, -tx))
  const outNx = ty;
  const outNy = -tx;
  return { pt, tx, ty, outNx, outNy };
}

export function evaluateWallOpeningPlacement(
  geom: RoomGeometryInfo,
  opening: WallOpening
): WallOpeningPlacement | null {
  const spec =
    (opening.edgeIndex !== undefined
      ? geom.wallSpecs.find((w) => w.edgeIndex === opening.edgeIndex)
      : undefined) ||
    geom.wallSpecs.find((w) => w.side === opening.side) ||
    geom.wallSpecs[0];
  if (!spec) return null;

  const wallMaxSpanMm = Math.max(
    400,
    Math.round(Math.abs(spec.bulgeMm) >= 10 ? spec.arcLengthMm : spec.chordMm)
  );
  const clampedWidthMm = Math.max(400, Math.min(wallMaxSpanMm - 100, opening.widthMm));
  const maxOffset = Math.max(0, wallMaxSpanMm - clampedWidthMm);
  const clampedOffsetMm = Math.max(0, Math.min(maxOffset, opening.offsetMm));

  const sInfo = evalPointAlongArc(spec, clampedOffsetMm);
  const eInfo = evalPointAlongArc(spec, clampedOffsetMm + clampedWidthMm);
  const cInfo = evalPointAlongArc(spec, clampedOffsetMm + clampedWidthMm / 2);

  const dx = eInfo.pt.x - sInfo.pt.x;
  const dy = eInfo.pt.y - sInfo.pt.y;
  const spanDistMm = Math.max(100, Math.hypot(dx, dy));
  const tx = dx / spanDistMm;
  const ty = dy / spanDistMm;
  const outNx = ty;
  const outNy = -tx;

  return {
    wallMaxSpanMm,
    clampedOffsetMm,
    clampedWidthMm,
    start: sInfo.pt,
    end: eInfo.pt,
    center: cInfo.pt,
    tx,
    ty,
    outNx,
    outNy,
    angleRad: Math.atan2(ty, tx),
    spanDistMm,
  };
}

export interface WallProjectionResult {
  edgeIndex: number;
  side: OuterWallSide;
  wallMaxSpanMm: number;
  clampedWidthMm: number;
  centerArcMm: number;
  distMm: number;
}

/**
 * Projects a 2D point onto the nearest perimeter wall segment (including curved walls)
 * so doors, windows, and garage shutters can be dragged freely across walls.
 */
export function projectOpeningOntoWalls(
  geom: RoomGeometryInfo,
  pt: Point2D,
  requestedWidthMm: number,
  preferredSide?: OuterWallSide,
  preferredEdgeIndex?: number
): WallProjectionResult | null {
  if (geom.wallSpecs.length === 0) return null;

  let best: WallProjectionResult | null = null;
  let bestScore = Infinity;

  for (const spec of geom.wallSpecs) {
    const isCurved = Math.abs(spec.bulgeMm) >= 10;
    const wallMaxSpanMm = Math.max(
      400,
      Math.round(isCurved ? spec.arcLengthMm : spec.chordMm)
    );
    const clampedWidthMm = Math.max(400, Math.min(wallMaxSpanMm - 100, requestedWidthMm));

    let centerArcMm = 0;
    let distMm = Infinity;

    if (!isCurved) {
      const chord = Math.max(1, spec.chordMm);
      const baseTx = (spec.b.x - spec.a.x) / chord;
      const baseTy = (spec.b.y - spec.a.y) / chord;
      const proj = (pt.x - spec.a.x) * baseTx + (pt.y - spec.a.y) * baseTy;
      centerArcMm = Math.max(0, Math.min(chord, proj));
      const cx = spec.a.x + baseTx * centerArcMm;
      const cy = spec.a.y + baseTy * centerArcMm;
      distMm = Math.hypot(pt.x - cx, pt.y - cy);
    } else {
      const samples = 28;
      let bestU = 0.5;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const samplePt = evalPointAlongArc(spec, u * wallMaxSpanMm).pt;
        const d = Math.hypot(pt.x - samplePt.x, pt.y - samplePt.y);
        if (d < distMm) {
          distMm = d;
          bestU = u;
        }
      }
      centerArcMm = bestU * wallMaxSpanMm;
    }

    const isPreferred =
      preferredEdgeIndex !== undefined
        ? spec.edgeIndex === preferredEdgeIndex
        : spec.side === preferredSide;
    // Small hysteresis so sliding along the active wall stays steady near corners
    const score = distMm - (isPreferred ? 45 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = {
        edgeIndex: spec.edgeIndex,
        side: spec.side,
        wallMaxSpanMm,
        clampedWidthMm,
        centerArcMm,
        distMm,
      };
    }
  }

  return best;
}

